// Runs inside the user's own logged-in GoHighLevel tab, through the Chrome
// extension's javascript tool. Two steps, each pasted as one expression:
//
//   1. this whole file            -> defines window.__sfGhl and sets the hook
//   2. await window.__sfGhl.run({ locationId, fileName })
//                                 -> fetches every document and its PDF,
//                                    lets the browser download ONE JSON file,
//                                    wipes the session key, returns counts
//
// Between 1 and 2 the user (or the skill) clicks a tab in the documents list,
// so the page makes one request and the hook sees the session key.
//
// THE SESSION KEY NEVER LEAVES THE PAGE. It is kept in a closure, never on
// `window`, never returned, never logged, never written into the file, and
// it is dropped when `run` ends, also when it fails. What `run` returns is
// counts and refusals, nothing else.
//
// Read only: GET for the documents, and the one POST GoHighLevel's own builder
// makes to have a PDF rendered for download. Nothing is changed or sent there.
(() => {
  const BASE = 'https://services.leadconnectorhq.com/proposals';
  let sessionKey = null;

  // The hook is set once per page; what it hands the key to is replaced on
  // every paste, so a second paste does not leave the key in a closure the
  // newest `run` cannot see. Only a function is on `window`, never the key.
  window.__sfGhlTake = (value) => {
    sessionKey = value;
  };

  if (!window.__sfGhlHooked) {
    const original = XMLHttpRequest.prototype.setRequestHeader;
    XMLHttpRequest.prototype.setRequestHeader = function (name, value) {
      if (String(name).toLowerCase() === 'token-id' && value)
        window.__sfGhlTake(value);
      return original.apply(this, arguments);
    };
    window.__sfGhlHooked = true;
  }

  const headers = (json) => ({
    'token-id': sessionKey,
    Accept: 'application/json',
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    Version: '2021-07-28',
    channel: 'APP',
    source: 'WEB_USER',
  });

  /** What a record needs of a document; nothing of GoHighLevel's own bookkeeping. */
  function keep(document) {
    const strip = (node) => {
      if (!node || typeof node !== 'object') return node;
      const { responsiveStyles: _layout, styles: _styles, ...rest } = node;
      if (Array.isArray(rest.children))
        rest.children = rest.children.map(strip);
      return rest;
    };
    const cv = document.customVariables || null;

    return {
      _id: document._id,
      name: document.name,
      status: document.status,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
      sentOn: document.sentOn ?? null,
      declined: document.declined ?? false,
      declinedReason: document.declinedReason ?? null,
      recipients: (document.recipients || []).map(
        ({ shareLink: _link, initialsImgUrl: _initials, ...recipient }) =>
          recipient,
      ),
      grandTotal: document.grandTotal ?? null,
      pricingTables: document.pricingTables || [],
      invoices: document.invoices || [],
      fillableFields: document.fillableFields || [],
      variables: document.variables || [],
      customVariables: cv
        ? {
            contact: cv.contact,
            location: cv.location,
            opportunity: cv.opportunity,
            rightNow: cv.rightNow,
            customObjects: cv.customObjects,
          }
        : null,
      pages: Array.isArray(document.pages) ? document.pages.map(strip) : null,
    };
  }

  async function pdfOf(document) {
    const asked = await fetch(`${BASE}/document/download`, {
      method: 'POST',
      headers: headers(true),
      body: JSON.stringify({
        documentId: document._id,
        altId: document.locationId,
        altType: 'location',
      }),
    });
    if (!asked.ok) return { error: `download ${asked.status}` };
    const { url } = await asked.json();
    // A signed address of a quarter of an hour, opened at once and without
    // the session: the bytes, never the address, go into the file.
    const file = await fetch(url, { credentials: 'omit' });
    if (!file.ok) return { error: `file ${file.status}` };
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (String.fromCharCode(...bytes.slice(0, 5)) !== '%PDF-')
      return { error: 'not a pdf' };
    let binary = '';
    for (let at = 0; at < bytes.length; at += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
    }
    return { base64: btoa(binary), size: bytes.length };
  }

  async function run({ locationId, fileName }) {
    try {
      if (!sessionKey) {
        return {
          ok: false,
          reason: 'no-session: click a tab in the documents list first',
        };
      }

      const list = [];
      for (let skip = 0; skip < 10_000; skip += 20) {
        const answer = await fetch(
          `${BASE}/document?locationId=${encodeURIComponent(locationId)}&limit=20&skip=${skip}`,
          { headers: headers(false) },
        );
        if (!answer.ok) return { ok: false, reason: `list ${answer.status}` };
        const page = (await answer.json()).documents || [];
        list.push(...page);
        if (page.length < 20) break;
      }

      const documents = [];
      const refused = [];

      for (const item of list) {
        const id = item._id || item.documentId;
        const answer = await fetch(
          `${BASE}/document/${id}?locationId=${encodeURIComponent(locationId)}`,
          { headers: headers(false) },
        );
        if (!answer.ok) {
          refused.push({ id, reason: `document ${answer.status}` });
          continue;
        }
        const body = await answer.json();
        // GoHighLevel changed the shape: stop rather than bring half over.
        if (
          !body ||
          typeof body.document !== 'object' ||
          typeof body.document._id !== 'string'
        ) {
          return { ok: false, reason: `unexpected-shape at ${id}` };
        }
        const kept = keep(body.document);
        kept.pdf = kept.pages
          ? await pdfOf(body.document)
          : { error: 'no pages' };
        documents.push(kept);
      }

      const file = JSON.stringify({
        exportedAt: new Date().toISOString(),
        locationId,
        listed: list.length,
        documents,
      });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(
        new Blob([file], { type: 'application/json' }),
      );
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);

      return {
        ok: true,
        listed: list.length,
        exported: documents.length,
        withPdf: documents.filter((entry) => entry.pdf && entry.pdf.base64)
          .length,
        refused,
        bytes: file.length,
      };
    } finally {
      sessionKey = null;
    }
  }

  window.__sfGhl = { run, hasSession: () => sessionKey !== null };

  return 'hook set';
})();
