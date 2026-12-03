---
name: solumflow-gohighlevel-documenten
description: Brings the documents and contracts of a GoHighLevel sub-account over to SolumFlow as they were. In the user's own logged-in Chrome it reads every document of GoHighLevel's document builder (the "Documenten en contracten" list), downloads one export file, turns each document with a product list into an estimate and every other one into a document and contract, and imports them through the SolumFlow MCP server (`import_estimates`, `import_papers`) with status, own number, lines with what was optional and chosen, text, signers and the PDF. Use it whenever someone wants their GoHighLevel documents, contracts, proposals or quotes in SolumFlow ("documenten uit GoHighLevel", "contracten overnemen", "GHL-offertes importeren", "proposals uit GHL meenemen"), also when they name only one document. Not for GoHighLevel's separate estimates module, its templates, or contacts, products and invoices (those come over with the regular move from GoHighLevel first).
---

# Documents and contracts from GoHighLevel

Talk to the user in their language (usually Dutch), in plain words. Everything
below is read-only in GoHighLevel: nothing there is changed, sent or signed.

**This is not an official GoHighLevel route.** GoHighLevel's public API gives
the list of documents, without their content and without a PDF. The full
content is only given to the logged-in user's own session, through the same
address the document builder itself uses, so the reading happens in the user's
own browser. If GoHighLevel changes that address, the export stops with
`unexpected-shape`: report that and stop. Never bring half over.

## What you need first

1. **The SolumFlow MCP server**, version 0.18.0 or newer, with the tools
   `import_estimates` and `import_papers`. No such tools: the user updates the
   MCP server (Settings → Integrations → API keys in SolumFlow shows the
   command). Its key needs `documents:write` (`server_info` shows the scopes)
   and belongs to the account the documents go to.
2. **The modules**: Payments for estimates, Documents and contracts for the
   rest. Without the module the run stops at the first record of that kind
   with `feature_unavailable`; somebody who manages the account switches it on.
3. **The contacts** of the sub-account came over from GoHighLevel already, with
   the regular move, and preferably its products and invoices too: a record
   finds them by their GoHighLevel id. Without its contact a document is
   refused.
4. **The VAT rates** the lines name (for example 21%) exist in the account. A
   missing rate is named in the refusal; the user adds it and runs again.
5. **A browser the agent can drive**: Chrome with the Claude extension (or
   another browser tool that can run JavaScript in a tab), and the user logged
   in to GoHighLevel. Ask which sub-account; its id is in the address
   (`/v2/location/<id>/…`).
6. Say what will happen before you start: reading in GoHighLevel, one download
   of an export file (name it, and where it lands: the browser's download
   folder), nothing changed there. **Ask the user's OK for that download.**

## Steps

1. **Open the list.** A new tab of your own, on
   `https://app.gohighlevel.com/v2/location/<id>/payments/proposals-estimates`.
2. **Set the hook.** Paste the whole of `scripts/export-in-de-pagina.js` (in the
   folder of this skill) as one expression with the browser's JavaScript tool.
   It answers `hook set`.
   - The agent's permission check may refuse this step, because it reads the
     session key. That is the user's decision, not yours: say what the step does
     and ask them to allow it. Never work around a refusal.
3. **Make the page ask once.** Click a tab of the list (for example "Wachten op
   anderen"). `window.__sfGhl.hasSession()` must now be `true`.
4. **Export.**
   `await window.__sfGhl.run({ locationId: '<id>', fileName: 'ghl-documenten-<id>-<date>.json' })`.
   It answers counts only (`listed`, `exported`, `withPdf`, `refused`, `bytes`)
   and drops the key when done. The session lasts an hour; a run of 90
   documents with their PDFs takes a few minutes. `no-session`: back to step 3.
   Then close the tab.
5. **Convert, on this computer.**
   `node <folder of this skill>/scripts/zet-export-om.mjs <export file> <work folder>`
   (needs Node.js). Use a new, empty work folder outside any project, for
   example in the system's temporary folder. It writes `offertes.json`,
   `papers.json`, `pdf/` and `telling.json`. Compare `offertes + documenten`
   with `inDeLijst`; a document without a contact is named in
   `nietMeegenomen`.
6. **Import.** `import_estimates` with `recordsFile: <work folder>/offertes.json`,
   then again with the `offset` each answer gives, until it says all done; the
   same with `import_papers` and `papers.json`. A refused record does not stop
   the run; a refusal about the key, speed or the daily byte budget does: wait
   as it says, or go on the next day with the offset it named. A second run
   skips what came over, so repeating is safe.
7. **Report**, short: estimates and documents created, already there, refused
   (with reason); totals that differ from GoHighLevel (`deviationCents`); what
   fell out of the text (`dropped`, `uitDeTekst`); numbers that got `-2`;
   documents left out; and the counts beside the list's count.
8. **Clean up** once the user has seen the report: delete the export file from
   the download folder, and the work folder with its records and PDFs. They hold
   customer data. Say that you did.

## Never

- Change, send, sign or delete anything in GoHighLevel.
- Show, log, store or pass on the session key; never ask the user for it.
- Put the export, the records or the PDFs anywhere but this computer and
  SolumFlow.
- Retry a refusal of the agent's permission check in another way.

## What comes over, and what does not

- **Estimate** (a document with a product list): status (`completed` →
  accepted), its own number (`OF250001`; one that already exists gets `-2`),
  dates, the lines with what was optional and what the customer chose, the
  discount, the text, signers with their signature image, IP and browser, the
  invoices it became, and the PDF. Amounts are worked out in SolumFlow from the
  lines; GoHighLevel's total is only compared.
- **Document and contract** (no product list): title, status (`viewed` → sent,
  `completed` → signed), the text with its filled-in fields, signers, PDF.
- **Tokens** (`{{contact.first_name}}`) are filled from the document's own
  values when it was sent; a draft keeps them as they are.
- Everything comes in in its final status and stays read-only, like any
  document that went out. No mail is sent and no automation starts.
- **Not**: pictures, colours and fonts in the text (only the alignment stays;
  the PDF shows how it looked), templates, GoHighLevel's separate estimates
  module, payment schedules. A signature does not become a SolumFlow signature:
  SolumFlow did not see the signing, so the PDF is the proof and SolumFlow keeps
  who signed in it.
