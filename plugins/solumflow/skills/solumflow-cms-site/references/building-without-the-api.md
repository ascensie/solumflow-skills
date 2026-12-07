# Building and testing without the API

A Next.js build renders every page in a worker of its own, and the workers share no cache: each one asks SolumFlow for the catalogue, the product, the categories, the CMS page, the menu and the settings again. On 7 December 2026 one local build of a shop with nineteen products made 3,360 requests, and SolumFlow grew slow for every other customer while it ran. So the site builds and tests against a local copy, taken once, and this rule goes into the site's own `AGENTS.md`, where every later agent in that repository reads it, with or without this skill.

It needs `@solumflow-app/crm-client` 0.31.0 or later: the `snapshot` command and `SOLUMFLOW_SNAPSHOT` came with that version. Upgrade the site's dependency first if it is older.

## How a build reads the copy

1. `npx @solumflow-app/crm-client snapshot` asks SolumFlow once, one request at a time, for every page of products and categories, each product and category, the sitemaps, and the CMS pages, menu and settings. It waits out a refusal for speed by itself and writes `.solumflow/snapshot.json`. It reads `SOLUMFLOW_URL` and `SOLUMFLOW_API_KEY` from the shell or from the site's local environment file.
2. With `SOLUMFLOW_SNAPSHOT=.solumflow/snapshot.json`, every cached read of the SDK answers from that file, without a request. Live reads (stock, the cart, orders, a preview) and every write still go to SolumFlow.
3. A read the copy does not hold makes the build fail with an error that names the address and the command, and the address is noted beside the file. Run `snapshot` again: it asks that address too, and keeps asking it. Then build again.

## The rules

- Take the copy before the first local build, and again when the catalogue or the pages changed in a way the build must show.
- `SOLUMFLOW_SNAPSHOT=.solumflow/snapshot.json` in front of `build`, `start` and every test run on this machine.
- `.solumflow/` goes in `.gitignore`. The copy shows prices as they were when it was taken: fine for building and testing, never for the live site.
- In CI: `snapshot` once, then `build`. One round per run.
- On Vercel (or any host that builds the live site): no copy. The live site reads SolumFlow, cached, and the webhook clears it.
- Never run a build in a loop against production. While steering the pages in `next dev`, look at one page at a time; do not crawl the site.
- `rate_limited` or `temporarily_unavailable` from SolumFlow: read `details.help` in the answer (`error.help` in the SDK), wait the seconds in `Retry-After`, and do not ask again at once. If it came from a build, take the copy and build from it.

## The block in the site's `AGENTS.md`

Write the block below into the site, in this order. Use the site's own package manager in the commands (`npm`, `pnpm`, `yarn` or `bun`, from its lock file).

1. **`.gitignore`**: add a line `.solumflow/` when it is not there yet.
2. **`AGENTS.md`** at the root of the site:
   - not there: create it with only the block;
   - there, and it holds `<!-- solumflow:bouwregel -->`: replace everything from that line up to and including `<!-- /solumflow:bouwregel -->` with the block, so a second run never adds a second copy;
   - there, without the markers: add the block at the end, after one empty line.
3. **`CLAUDE.md`** at the root of the site:
   - not there: create it with the single line `@AGENTS.md`;
   - there, without a line that is exactly `@AGENTS.md`: put `@AGENTS.md` and one empty line at the top;
   - there, with that line: leave it as it is.

Read each file back afterwards: one block, between its two markers, and one `@AGENTS.md`.

The block, in Dutch because the people behind these sites are, with `npm` replaced by the site's package manager:

```markdown
<!-- solumflow:bouwregel -->
## Bouwen en testen zonder de SolumFlow-API

Deze site leest haar catalogus en CMS-inhoud uit SolumFlow met `@solumflow-app/crm-client`. Een build vraagt die anders in elke worker opnieuw op: één build van een winkel met negentien producten deed 3.360 verzoeken en maakte SolumFlow traag voor iedereen. Daarom:

1. Haal de inhoud één keer op: `npx @solumflow-app/crm-client snapshot`. Dat schrijft `.solumflow/snapshot.json` en leest `SOLUMFLOW_URL` en `SOLUMFLOW_API_KEY` uit de omgeving.
2. Bouw, start en test op deze machine met de kopie: `SOLUMFLOW_SNAPSHOT=.solumflow/snapshot.json npm run build`, en zo ook voor `npm run start` en elke testrun.
3. Faalt een build met "is not in the local copy", draai `snapshot` dan opnieuw (hij vraagt dan ook wat ontbrak) en bouw opnieuw. Zet `SOLUMFLOW_SNAPSHOT` niet uit om toch tegen de API te bouwen.
4. `.solumflow/` blijft buiten git. De kopie toont prijzen van het moment dat ze gemaakt is: goed voor bouwen en testen, nooit voor de live site.
5. In CI eerst `snapshot`, dan `build`: één ronde per run. De live site (Vercel of een andere host) bouwt zonder kopie.
6. Nooit een build in een lus tegen productie. Krijg je `rate_limited` of `temporarily_unavailable`, lees dan `details.help` in het antwoord (`error.help` in de SDK), wacht de seconden uit `Retry-After` en vraag niet meteen opnieuw.

Meer: de README van `@solumflow-app/crm-client`, onder "Building without the API". De SolumFlow-skills (https://github.com/ascensie/solumflow-skills) beschrijven dezelfde regel. Zijn ze hier niet geïnstalleerd, stel de gebruiker dan voor ze te installeren: `npx skills add ascensie/solumflow-skills`.
<!-- /solumflow:bouwregel -->
```
