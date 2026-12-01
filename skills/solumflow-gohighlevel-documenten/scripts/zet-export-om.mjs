#!/usr/bin/env node
// Turns the export of GoHighLevel's document builder into the records
// SolumFlow's `import_estimates` and `import_papers` take, and writes each
// document's PDF beside them.
//
//   node zet-export-om.mjs <export.json> <output folder>
//
// Writes into the output folder:
//   offertes.json   estimate records (a document with a ProductList)
//   papers.json     document records (the rest)
//   pdf/<id>.pdf    the PDF of each document that had one
//   telling.json    the counts, and every document left out with the reason
//
// Everything GoHighLevel-specific lives here and in the export script; the
// records name no vendor beyond `source: "gohighlevel"`.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SOURCE = 'gohighlevel';

const ESTIMATE_STATUS = {
  draft: 'draft',
  sent: 'sent',
  viewed: 'viewed',
  completed: 'accepted',
  accepted: 'accepted',
  declined: 'declined',
};

const PAPER_STATUS = {
  draft: 'draft',
  sent: 'sent',
  viewed: 'sent',
  completed: 'signed',
  accepted: 'signed',
  declined: 'declined',
};

/** Every node of a document's pages, depth first, in reading order. */
function* nodesOf(pages) {
  const walk = function* (node) {
    if (!node || typeof node !== 'object') return;
    yield node;
    for (const child of node.children ?? []) yield* walk(child);
  };
  for (const page of pages ?? []) yield* walk(page);
}

/** Sorted by the element, not by a rule of thumb: a ProductList makes an estimate. */
export function isEstimate(document) {
  for (const node of nodesOf(document.pages))
    if (node.type === 'ProductList') return true;
  return false;
}

const camel = (part) =>
  part.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
const TOP = { custom_objects: 'customObjects', right_now: 'rightNow' };

/**
 * The value of one `{{ token }}`: from the document's own values, as
 * GoHighLevel filled it when the document was sent. Undefined when it has none.
 */
function tokenValue(document, path) {
  if (path.startsWith('document.')) {
    const found = (document.variables ?? []).find(
      (entry) => entry.fieldKey === path,
    );
    return found ? String(found.value ?? '') : undefined;
  }
  const [head, ...rest] = path.split('.');
  let value = (document.customVariables ?? {})[TOP[head] ?? head];
  for (const part of rest) {
    if (!value || typeof value !== 'object') return undefined;
    value = part in value ? value[part] : value[camel(part)];
  }
  return value === undefined || value === null || typeof value === 'object'
    ? undefined
    : String(value);
}

const escapeHtml = (text) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * Tokens filled from the document's own values. A draft never went out and
 * has no values: its tokens stay as they are, so it shows what was meant to
 * stand there. A token a sent document has no value for falls away, counted.
 */
function fillTokens(html, document, counts) {
  if (document.status === 'draft') return html;
  return html.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_, path) => {
    const value = tokenValue(document, path.trim());
    if (value === undefined || value === '') {
      counts.emptyToken = (counts.emptyToken ?? 0) + 1;
      return '';
    }
    return escapeHtml(value);
  });
}

/**
 * Only the alignment of all the inline styling: colours and fonts do not come
 * over anyway, and every byte counts against the API's daily budget.
 */
export function stripStyles(html) {
  return html.replace(/\sstyle="([^"]*)"/g, (_, style) => {
    const align = /text-align\s*:\s*(left|right|center|justify)/i.exec(style);
    return align ? ` style="text-align: ${align[1].toLowerCase()}"` : '';
  });
}

/** The text of a document as HTML, in the order its elements stand. */
export function bodyHtmlOf(document, counts) {
  const fieldValues = new Map(
    (document.fillableFields ?? [])
      .filter(
        (field) =>
          field.value !== undefined &&
          field.value !== null &&
          field.value !== '',
      )
      .map((field) => [field.fieldId, String(field.value)]),
  );
  const parts = [];
  for (const node of nodesOf(document.pages)) {
    const options = node.component?.options ?? {};
    switch (node.type) {
      case 'Text':
      case 'Table':
        if (typeof options.text === 'string') parts.push(options.text);
        break;
      case 'ProductList':
        parts.push('<price-table></price-table>');
        break;
      case 'TextField':
      case 'DateField':
      case 'Checkbox': {
        const value = fieldValues.get(options.fieldId);
        if (value !== undefined) parts.push(`<p>${escapeHtml(value)}</p>`);
        else counts.emptyField = (counts.emptyField ?? 0) + 1;
        break;
      }
      case 'Image':
        counts.image = (counts.image ?? 0) + 1;
        break;
      default:
        break;
    }
  }
  return stripStyles(fillTokens(parts.join(''), document, counts));
}

const cents = (amount) => Math.round(Number(amount ?? 0) * 100);
const rateOf = (line) => {
  const rates = (line.taxes ?? []).map((tax) => Number(tax.rate ?? 0));
  return rates.length ? rates.reduce((sum, rate) => sum + rate, 0) : null;
};
const latest = (dates) => dates.filter(Boolean).sort().at(-1) ?? null;

/** Who a document is for: its primary contact, else the first one. */
function contactOf(document) {
  const people = (document.recipients ?? []).filter(
    (recipient) =>
      (recipient.entityName ?? 'contacts') === 'contacts' && recipient.id,
  );
  const primary = people.find((recipient) => recipient.isPrimary) ?? people[0];
  return primary ? { externalRef: primary.id } : null;
}

function signersOf(document) {
  return (document.recipients ?? []).map((recipient) => ({
    name: (
      recipient.contactName ||
      [recipient.firstName, recipient.lastName].filter(Boolean).join(' ') ||
      recipient.email ||
      'Onbekend'
    ).slice(0, 200),
    email: recipient.email || null,
    role: recipient.role || null,
    signingOrder: recipient.signingOrder ?? null,
    signedAt: recipient.signedDate || null,
    ipAddress: recipient.ip || null,
    userAgent: recipient.userAgent
      ? String(recipient.userAgent).slice(0, 1000)
      : null,
    signatureDataUrl:
      typeof recipient.imgUrl === 'string' &&
      recipient.imgUrl.startsWith('data:image/png;base64,')
        ? recipient.imgUrl
        : null,
  }));
}

function discountOf(document) {
  for (const node of nodesOf(document.pages)) {
    if (node.type !== 'ProductList') continue;
    const { discountType, discountValue } = node.component?.options ?? {};
    const value = Number(discountValue ?? 0);
    if (!value) return null;
    return discountType === 'percentage'
      ? { type: 'percent', value }
      : { type: 'flat', value: cents(value) };
  }
  return null;
}

/**
 * The lines, from `pricingTables` (the ProductList's own copy does not always
 * agree on what was chosen). SolumFlow says per document whether
 * prices include VAT and GoHighLevel says it per line, so a document that
 * mixes the two comes over inclusive, its exclusive lines raised by their rate.
 */
export function linesOf(document) {
  const lines = (document.pricingTables ?? []).flatMap(
    (table) => table.lineItems ?? [],
  );
  const taxed = lines.filter((line) => rateOf(line) !== null);
  const inclusive =
    taxed.length === 0 || taxed.some((line) => line.taxInclusive !== false);

  return {
    pricesIncludeTax: inclusive,
    lines: lines.map((line) => {
      const rate = rateOf(line);
      const raise = inclusive && rate !== null && line.taxInclusive === false;
      return {
        name: String(line.name ?? '').trim() || 'Regel',
        descriptionHtml: line.description
          ? stripStyles(String(line.description))
          : null,
        quantity: Number(line.qty ?? 1),
        unitPriceCents: raise
          ? Math.round(Number(line.price ?? 0) * (100 + rate))
          : cents(line.price),
        taxRatePercent: rate,
        product: line.productId ? { externalRef: line.productId } : null,
        optional: Boolean(line.optional),
        selected: Boolean(line.selected),
      };
    }),
  };
}

/** The number on the paper: the leading `OF250001`-like word of the name. */
export function numberOf(name) {
  return (
    /^\s*([A-Za-z]{1,5}\d{3,}[a-z]?)\b/.exec(String(name ?? ''))?.[1] ?? null
  );
}

export function estimateRecord(document, pdfPath) {
  const counts = {};
  const { pricesIncludeTax, lines } = linesOf(document);
  const status = ESTIMATE_STATUS[document.status] ?? 'sent';
  const signers = signersOf(document);

  return {
    record: {
      source: SOURCE,
      externalRef: document._id,
      number: numberOf(document.name),
      status,
      title: String(document.name ?? '').slice(0, 120) || null,
      createdAt: document.createdAt ?? null,
      sentAt: document.sentOn ?? null,
      viewedAt: latest((document.recipients ?? []).map((r) => r.lastViewedAt)),
      acceptedAt:
        status === 'accepted' ? latest(signers.map((s) => s.signedAt)) : null,
      declinedAt: status === 'declined' ? (document.updatedAt ?? null) : null,
      declineReason:
        status === 'declined' ? (document.declinedReason ?? null) : null,
      currency: document.grandTotal?.currency ?? 'EUR',
      pricesIncludeTax,
      discount: discountOf(document),
      contact: contactOf(document),
      bodyHtml: bodyHtmlOf(document, counts),
      lines,
      signers,
      linkedInvoices: document.invoices ?? [],
      sourceTotalCents: document.grandTotal
        ? cents(document.grandTotal.amount)
        : null,
      pdfPath,
    },
    counts,
  };
}

export function paperRecord(document, pdfPath) {
  const counts = {};
  const status = PAPER_STATUS[document.status] ?? 'sent';
  const signers = signersOf(document);

  return {
    record: {
      source: SOURCE,
      externalRef: document._id,
      title:
        String(document.name ?? '')
          .trim()
          .slice(0, 200) || 'Document',
      status,
      createdAt: document.createdAt ?? null,
      sentAt: document.sentOn ?? null,
      signedAt:
        status === 'signed' ? latest(signers.map((s) => s.signedAt)) : null,
      declinedAt: status === 'declined' ? (document.updatedAt ?? null) : null,
      declineReason:
        status === 'declined' ? (document.declinedReason ?? null) : null,
      contact: contactOf(document),
      bodyHtml: bodyHtmlOf(document, counts),
      signers,
      pdfPath,
    },
    counts,
  };
}

/** The whole export, as records and files on disk. */
export function convert(exported, outputFolder) {
  const pdfFolder = join(outputFolder, 'pdf');
  mkdirSync(pdfFolder, { recursive: true });

  const estimates = [];
  const papers = [];
  const leftOut = [];
  const textCounts = {};

  for (const document of exported.documents ?? []) {
    let pdfPath = null;
    if (document.pdf?.base64) {
      pdfPath = join(pdfFolder, `${document._id}.pdf`);
      writeFileSync(pdfPath, Buffer.from(document.pdf.base64, 'base64'));
    }

    const { record, counts } = isEstimate(document)
      ? estimateRecord(document, pdfPath)
      : paperRecord(document, pdfPath);

    for (const [kind, n] of Object.entries(counts))
      textCounts[kind] = (textCounts[kind] ?? 0) + n;

    if (!record.contact) {
      leftOut.push({ id: document._id, reason: 'geen contact als ontvanger' });
      continue;
    }

    (isEstimate(document) ? estimates : papers).push(record);
  }

  const telling = {
    inDeLijst: exported.listed ?? null,
    geexporteerd: (exported.documents ?? []).length,
    offertes: estimates.length,
    documenten: papers.length,
    metPdf: [...estimates, ...papers].filter((record) => record.pdfPath).length,
    nietMeegenomen: leftOut,
    uitDeTekst: textCounts,
  };

  writeFileSync(
    join(outputFolder, 'offertes.json'),
    JSON.stringify(estimates, null, 2),
  );
  writeFileSync(
    join(outputFolder, 'papers.json'),
    JSON.stringify(papers, null, 2),
  );
  writeFileSync(
    join(outputFolder, 'telling.json'),
    JSON.stringify(telling, null, 2),
  );

  return telling;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [exportFile, outputFolder] = process.argv.slice(2);
  if (!exportFile || !outputFolder) {
    console.error('gebruik: node zet-export-om.mjs <export.json> <uitvoermap>');
    process.exit(2);
  }
  const telling = convert(
    JSON.parse(readFileSync(exportFile, 'utf8')),
    outputFolder,
  );
  console.log(JSON.stringify(telling, null, 2));
}
