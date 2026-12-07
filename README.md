# SolumFlow skills

Skills that let an AI agent (Claude Code, Cursor, Codex and others) work on a
website for a SolumFlow account, through the
[SolumFlow MCP server](https://www.npmjs.com/package/@solumflow-app/crm-mcp-server).

## Install

First add the MCP server: in SolumFlow, open Settings → Integrations → API keys
and paste the command from the MCP card into a terminal. Then:

```sh
npx skills add ascensie/solumflow-skills
```

Or, in Claude Code, as a plugin:

```
/plugin marketplace add ascensie/solumflow-skills
/plugin install solumflow@solumflow
```

Or, in Paradev, for a whole organization: an owner or admin adds this
repository as a plugin source (Settings → Plugins, or
`paradev plugins organization sources add`), and every member gets the
`solumflow` plugin with all skills, for each agent they run.

## Skills

| Skill | What it does |
| --- | --- |
| [`solumflow-koppelen`](plugins/solumflow/skills/solumflow-koppelen/SKILL.md) | Connects a project to one SolumFlow team through the online MCP server, with OAuth instead of an API key: a `.mcp.json` with only the team's address, sign-in with your own account, a check that the tools answer, and removal of an older connection with a key. |
| [`solumflow-klantupdate`](plugins/solumflow/skills/solumflow-klantupdate/SKILL.md) | After a merged pull request, posts a short update in plain words in the client's project channel and writes the time on the project, from a set-up kept in `.solumflow/klantupdate.json`. An automation can run it on every merge. |
| [`solumflow-website-setup`](plugins/solumflow/skills/solumflow-website-setup/SKILL.md) | The basic setup: a menu with contact form, booking, chat widget, the hosting order page, visitor tracking and cookie banner. It sets the chosen parts up in SolumFlow and places them in the site's code. |
| [`solumflow-webshop`](plugins/solumflow/skills/solumflow-webshop/SKILL.md) | A web shop in the site's own design: it fills the catalogue, sets up shipping, discounts and the revalidation webhook through the MCP server, builds the shop pages in a Next.js site with the SDK, and proves it with a test order. It writes into the site's `AGENTS.md` that a build reads the catalogue once from a local copy (`npx @solumflow-app/crm-client snapshot`). |
| [`solumflow-cms-site`](plugins/solumflow/skills/solumflow-cms-site/SKILL.md) | A website whose pages live on SolumFlow's CMS: it connects a Next.js site (pages, menu, sitemap, the editor's preview, the webhook) with the SDK in the site's own design, and writes the pages as drafts through the MCP server for a person to publish in SolumFlow. It writes into the site's `AGENTS.md` that a build reads the pages once from a local copy (`npx @solumflow-app/crm-client snapshot`). |
| [`solumflow-kennisbank-interview`](plugins/solumflow/skills/solumflow-kennisbank-interview/SKILL.md) | Fills the knowledge base: it reads the website and what is already written, interviews the owner in short rounds, sorts each answer into "Over ons bedrijf" (background the website chat may use) or "Intern" (the team only), and writes every topic as a draft to publish in the app. |
| [`solumflow-projectinstructies`](plugins/solumflow/skills/solumflow-projectinstructies/SKILL.md) | A block of instructions for a project in Claude or ChatGPT, so the project takes its knowledge about the business from the knowledge base, names its source, and writes what it learns back as a draft. |
| [`solumflow-social-posts`](plugins/solumflow/skills/solumflow-social-posts/SKILL.md) | Writes social media posts: it looks at the connected channels, what the team already planned and the media library, writes each post per platform within its limits, saves it as a draft in the person's name and offers it for approval. A manager schedules it in the app. |
| [`solumflow-gohighlevel-documenten`](plugins/solumflow/skills/solumflow-gohighlevel-documenten/SKILL.md) | Brings the documents and contracts of GoHighLevel's document builder over as they were: it reads them in the user's own logged-in Chrome, turns each one with a product list into an estimate and the rest into documents and contracts, and imports them through the MCP server with status, own number, lines, text, signers and the PDF. Nothing in GoHighLevel changes. |
| [`solumflow-payload-portaal-koppelen`](plugins/solumflow/skills/solumflow-payload-portaal-koppelen/SKILL.md) | Connects an existing Payload 3 site to the SolumFlow client portal, so the client opens its CMS from the portal, already signed in and embedded in the CMS tab. It installs `@solumflow-app/payload-portal-sign-in`, sets the frame headers and the migration, and ends with the checklist for the hosting side. |

Ask the agent something like "zet SolumFlow op mijn website" or "bouw mijn
webshop op SolumFlow" in the site's project folder, and the matching skill takes
it from there.

Moving from GoHighLevel? Bring the contacts, products and invoices over first,
then ask "neem mijn documenten uit GoHighLevel over" with Chrome and the Claude
extension at hand; the key of the MCP server needs `documents:write`.

The two knowledge base skills and the social posts skill need the **online
connector**, not the API key: they follow the rights of the person who
connects it, and a post is written in their name. In
SolumFlow, Settings → Integrations → Claude (or ChatGPT) shows the address and
the steps; tick the knowledge base or social rights when SolumFlow asks. Then ask
something like "vul onze kennisbank" or "maak projectinstructies voor onze
offertes".

## Examples

[`examples/nextjs-shop`](examples/nextjs-shop) is a small, deliberately bare
Next.js shop built on the SDK. It shows the structure the `solumflow-webshop`
skill builds towards; it is a pattern to copy from, not a template for the look.
