---
name: solumflow-payload-portaal-koppelen
description: Koppel een bestaande Payload 3-website aan het SolumFlow-klantportaal, zodat de klant zijn CMS vanuit het portaal opent, al ingelogd en ingebed in de CMS-tab. Installeert @solumflow-app/payload-portal-sign-in, zet de plugin en de frame-headers, maakt de migratie, controleert ADMIN_EMAIL/csrf/headers en sluit af met de checklist voor de platformkant. Gebruik bij "Payload aan het portaal koppelen", "CMS in het portaal", "inloggen vanuit het portaal", "/api/sso", "Payload embedden in SolumFlow", "portal sign-in". Voor een bestaande Payload-site; een nieuwe site met pagina's op het CMS van SolumFlow is `solumflow-cms-site`. Niet voor WordPress (Hosting Connector) en niet voor ascensie-cms.
---

# Payload-site aan het klantportaal koppelen

Draait **in de repo van de website**, niet in crm-test. Het contract staat in
crm-test `docs/hosting/payload-cms-in-the-portal.mdoc`; het pakket doet de
controle, deze skill doet de inrichting.

Werk in de repo van de site alleen na bevestiging dat dit de bedoelde site is.
Zet nooit zelf omgevingsvariabelen in Vercel of een `.env` met echte waarden:
vraag erom.

## 1. Vaststellen

- `package.json`: `payload` ≥ 3.88 en `next`. Anders stoppen en zeggen waarom.
- Pakketbeheerder uit het lockbestand (`pnpm-lock.yaml`, `package-lock.json`,
  `yarn.lock`, `bun.lock`).
- `payload.config.ts` (of `src/payload.config.ts`): database-adapter,
  `admin.user`, `routes.admin`, `routes.api`, `serverURL`, `csrf`, `plugins`.
- `next.config.*`: bestaande `headers()`, `X-Frame-Options`, CSP.

## 2. Een oude eigen inlogroute

Zoek naar een eigen `/sso`-endpoint, `CMS_SSO_SECRET`, `portal-sign-in`,
`verify-portal-sign-in-token`. Gevonden: leg voor wat er staat en verwijder het
pas na akkoord. Een met de hand gebouwde collectie `portal-sign-in-uses` mag
blijven of weg: de plugin voegt hem alleen toe als hij er nog niet is, met
dezelfde slug en hetzelfde veld, dus de tabel blijft. Blijft hij, dan moet
`jti` een tekstveld met `unique: true` zijn; anders weigert de plugin te
starten, omdat een token dan vaker zou werken. Weghalen is het eenvoudigst.

## 3. Installeren

```sh
<pm> add @solumflow-app/payload-portal-sign-in
```

Is het pakket niet te vinden (nog niet gepubliceerd), stop dan en meld dat;
niet zelf een kopie van de code in de site zetten.

In `payload.config.ts`:

```ts
import { portalSignIn } from '@solumflow-app/payload-portal-sign-in';
// ...
plugins: [/* bestaande plugins */, portalSignIn()],
```

Opties alleen als de site afwijkt: `usersCollection` (als het editor-account
niet in `admin.user` zit), `editorEmail` (alleen als de site `ADMIN_EMAIL` al
voor iets anders gebruikt).

## 4. Inbedden toestaan, en alleen voor het portaal

In `next.config.*` binnen `withPayload(...)`:

```ts
import { portalFrameHeaders } from '@solumflow-app/payload-portal-sign-in/next';
// ...
async headers() {
  return [...bestaandeRegels, ...portalFrameHeaders()];
},
```

- `portalFrameHeaders()` staat als laatste in `headers()`: Next past de laatste
  regel toe die dezelfde header op een pad zet, dus een eigen
  `Content-Security-Policy` van de site op `/admin` of `/api/sso` erna
  vervangt `frame-ancestors` zonder foutmelding. Heeft de site daar een eigen
  CSP, zet er dan dezelfde `frame-ancestors` in.
- `routes.admin` ≠ `/admin`: geef `adminRoute` mee. `routes.api` ≠ `/api`:
  geef `signInRoute` mee.
- Verkoopt een reseller onder een eigen portaaldomein: vraag dat domein en geef
  het mee in `portalDomains`.
- Zet de site ergens `X-Frame-Options: DENY/SAMEORIGIN` of
  `frame-ancestors 'none'/'self'` op alle routes: dat sluit het portaal buiten.
  Haal `/admin` en `/api/sso` daaruit en meld het.

## 5. Editor-account en csrf

- `ADMIN_EMAIL` in `.env.example` (zonder echte waarde) en noem in het rapport
  dat het in Vercel (Production en Preview) moet staan. Bestaat er al een
  `ADMIN_EMAIL` voor iets anders, vraag welk account de klant moet krijgen.
- Dat account moet bestaan in de auth-collectie. Lokaal met een database:
  controleer via de local API; anders als controlepunt in het rapport.
- Staat `serverURL` in de config, zet dan de CMS-host in `csrf`
  (`https://cms-<site>.cms.solumflow.com`, en de resellervariant). Zonder
  `serverURL` hoeft dat niet.

## 6. Migratie

- Postgres of SQLite met migraties: `<pm> payload migrate:create portal_sign_in_uses`.
  - Breekt de CLI op `server-only` (een import in de config-boom): draai hem
    met een resolve-hook die `server-only` op een leeg module zet, en noem het.
  - Bevat de gegenereerde migratie meer dan de nieuwe tabel (snapshot liep
    achter): snoei tot alleen `portal_sign_in_uses` en de verwijzing in
    `payload_locked_documents_rels`, en noem wat je snoeide.
  - Heeft de site geen migratiemap: `push` werkt alleen buiten productie, dus
    de productiedatabase krijgt de tabel daar niet vanzelf. Vraag hoe die
    database tot nu toe zijn schema kreeg, en maak niet zelf een
    beginmigratie die de hele site opnieuw zou aanleggen.
- MongoDB: geen migratie; de unieke index komt met de collectie.
- Nooit tegen een productiedatabase migreren vanuit deze skill.

## 7. Controleren

Typecheck, lint en de tests van de site; daarna `next build` als dat binnen
redelijke tijd lukt. Fouten herstellen, niet omzeilen. Een fout die al in de
onaangeraakte site zat (het blank-sjabloon mist bijvoorbeeld
`@eslint/eslintrc` voor lint) meld je als zodanig, los van de koppeling.

Snelle controle zonder token: `curl -s -D - -o /dev/null '<site>/api/sso'`
geeft 401 met `cache-control: no-store`, `referrer-policy: no-referrer` en
`frame-ancestors … https://*.solumflow.com`; `curl -sI <site>/admin` toont
dezelfde `frame-ancestors`. Een echte inlog bewijst pas de CMS-tab in het
portaal (stap 8.6).

## 8. Rapport

Kort: wat er veranderde (bestanden), wat groen is, wat je oversloeg. Daarna de
platformkant, die niet in deze repo zit:

1. De site staat als Vercel-project in het Vercel-team dat in SolumFlow onder
   Hosting gekoppeld is.
2. `ADMIN_EMAIL` staat in Vercel en het account bestaat op productie.
3. Deploy met de migratie.
4. De provider zet het CMS aan op de dienstpagina van de website (Hosting →
   dienst). Het platform hangt dan `cms-<site>.cms.solumflow.com` aan het
   project.
5. Eigen resellerdomein: DNS-record `*.cms.<domein>` (zie
   `docs/configuration/reseller-domains.mdoc`).
6. Proef: CMS-tab in het portaal opent `/admin` ingelogd, ingebed.
