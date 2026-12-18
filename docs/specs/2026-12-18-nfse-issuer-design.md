# Open NFS-e issuer — design

## Intent

A free, open-source web page where anyone with a company in the Simples Nacional (MEI or ME/EPP) issues **one NFS-e
nacional** and downloads the DANFSe (PDF) and the XML. No account, no history, no storage: the A1 certificate and its
password are used once, in memory, to sign that nota, and dropped.

It is also PJora's shop window: after the nota is issued, a dialog explains what PJora does (the whole company on
autopilot, with Lia, the AI assistant). The quality bar is PJora's: fiscally correct, safe with the certificate,
accessible, and Lighthouse 100.

## Legal basis

| Rule                                                                                      | Source                                                                                                    | Period          |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------- |
| DPS layout, fields and rejection rules                                                    | Anexo I SEFIN/ADN DPS-NFS-e, v1.01 (2026-02-09) for produção and v1.02 (2026-12-10) for produção restrita | from 2026       |
| XSD schemas                                                                               | `esquemas-xsd-v1.01-20260209.zip` (produção), `esquemas-xsd-producao-restrita-20261208.zip` (restrita)    | from 2026       |
| `nDPS` 1 to 15 digits, unique per município + CNPJ + série + número; no sequence required | Anexo I v1.02, LEIAUTE `nDPS` and RN E0014, E0004                                                         | current         |
| `serie` 1–49999 for "aplicativo próprio" (E0010 rejects other ranges)                     | Anexo I v1.02, LEIAUTE `serie`                                                                            | current         |
| DPS lookup by id to recover after a timeout                                               | Manual Contribuintes Emissor Público API v1.2, §1.4                                                       | current         |
| The issuer prints the DANFSe                                                              | NT SE/CGNFS-e 008 v1.02, item 1                                                                           | from 03/08/2026 |
| `pTotTribSN`: approximate total tax percentage of the Simples rate, stated by the issuer  | XSD `TCTribTotal` documentation                                                                           | current         |
| ISS list of services                                                                      | LC 116/2003                                                                                               | current         |
| Personal data                                                                             | LGPD, Lei 13.709/2018                                                                                     | current         |

## Goals

1. A landing (100vh) that says what the tool does and starts the flow.
2. Step 1, **Certificado**: upload `.pfx`/`.p12` + password; the server opens it and answers the CNPJ, the holder and the
   validity, or a clear reason it can't be used (wrong password, expired, not an A1 with a CNPJ).
3. Step 2, **Dados da nota**: prestador (from the certificate) + regime + município + optional inscrição municipal;
   tomador (CPF or CNPJ, name, optional e-mail); serviço (código de tributação nacional, description, competência);
   valor. A live preview of the nota.
4. **Assinar e emitir**: the server builds the DPS, signs it, sends it to the Sefin Nacional and answers the authorized
   XML, the access key, the NFS-e number and the DANFSe.
5. Step 3, **Nota emitida**: download DANFSe and XML, copy the access key, link to the public lookup, "Emitir outra
   nota". The PJora dialog opens once, over this screen.
6. Every Sefin rejection is shown in Portuguese, next to the field it is about when we can tell.
7. A timeout or a network failure never creates a second nota: see _Numbering_.

## Non-goals

- Cancelling or replacing a nota, history, accounts, e-mailing the nota (the person sends the files).
- Takers abroad and service exports (`comExt`), intermediaries, deductions, discounts, ISS retention.
- Lucro Presumido, Lucro Real, and Simples companies over a sublimit (`regApTribSN` 2 or 3). Only `regApTribSN = 1`.
- Computing any tax. The tool never computes ISS, the Simples rate or a net value.

## Anti-goals

- The certificate, its password or the nota's data on disk, in a log, in an error report, in a URL or in a cache.
- A rejected nota shown as issued, or an issued nota shown as failed.
- Any third-party script, tracker or font CDN.

## Fiscal decisions

- **Regime.** MEI → `opSimpNac 2`, `indTotTrib 0`. ME/EPP → `opSimpNac 3`, `regApTribSN 1`, and the person types the
  **"Alíquota do Simples (%)"**, sent as `pTotTribSN` with two decimals. The tool does not compute or suggest it; the
  help text points to the DAS / PGDAS-D of the month.
- **ISS.** `tribISSQN 1` (operação tributável), `tpRetISSQN 1` (not withheld), local da prestação = the issuer's
  município. Same as the engine already validated against the XSDs.
- **Código de tributação nacional.** Typed, 6 digits (`cTribNac`), with a link to the official list. No list is
  bundled, so no description can go stale or be invented.

## Numbering

The tool keeps no counter. Anexo I asks only that município + CNPJ + série + `nDPS` be unique (E0014), not sequential.

- `serie = 49999`, the last number of the "aplicativo próprio" range, so it never meets the counters of another system
  the company uses (they usually start at 1).
- `nDPS` = the current Unix time in milliseconds (13 digits), picked by the browser **before the first attempt**, so
  even a request whose answer never came back (the network dropped) has a known number.
- Whenever a number is given, the server first looks the DPS up by id (manual §1.4) and only sends it if the Sefin has
  no nota for it. E0014 on the send → look up → it's ours only if the value and the taker match.
- If the Sefin didn't answer, the screen says the outcome is unknown, locks the form and offers "Verificar e tentar de
  novo", which resends **the same number with the same data**.

## Structure

```
src/
  engine/            NFS-e nacional, ported from PJora's engine (no HTTP, no storage)
    certificate/     readA1Certificate: opens the PKCS#12, checks validity, reads the CNPJ from the ICP-Brasil otherName
    domain/          DPS types, Brasília time
    xml/             canonical XML helpers, buildDps
    signing/         enveloped XMLDSig RSA-SHA256
    sefin/           SefinGateway port + mTLS adapter
    danfse/          DANFSe v2.0 renderer
    issue/           issueNfse: build, sign, send, recover; returns a result, saves nothing
  server/            Hono app: POST /api/certificate, POST /api/nfse, GET /api/municipalities/:state, static files
  web/
    styles/          tokens (colors, spacing, radius, typography, motion) as SCSS modules
    index.html       the landing, styled by landing/landing.scss: static, no JavaScript
    emitir/          index.html of the issuer page (served at /emitir/)
    issuer/          the React app: certificate-step, nota-step, issued-step, pjora-dialog
fixtures/            test certificates (generated by scripts/), official XSDs
```

## Data and API

All requests are `multipart/form-data` over HTTPS, body ≤ 128 KB, certificate file ≤ 64 KB.

API names are in English, like the code; everything on screen is in Portuguese.

| Endpoint                         | In                                                        | Out                                                                     |
| -------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------- |
| `POST /api/certificate`          | `certificate` (file), `password`                          | `{ cnpj, companyName, validUntil }` or `422 { reason }`                 |
| `POST /api/nfse`                 | `certificate`, `password`, `nota` (JSON with `dpsNumber`) | `200 { status: 'issued', ... }`, `'rejected'` with errors, `'noAnswer'` |
| `GET /api/municipalities/:state` | UF                                                        | `[{ code, name }]` from the IBGE list bundled in the repository         |

The browser keeps the `File` and the password in memory between step 1 and step 2 (never in storage), and drops them
when the tab closes or the person starts over. The server keeps nothing between requests.

Municípios come from the IBGE localidades API, saved once into `src/server/municipalities.json` by `scripts/fetch-municipalities.ts` (public data, no request
at run time).

## Security

- Body limits; `zod` validation of every field; CNPJ/CPF check digits checked.
- `secureHeaders` with a strict CSP (`default-src 'self'`, no inline scripts), HSTS, `frame-ancestors 'none'`.
- No request logging of bodies; errors are logged as a code only.
- A small in-memory rate limit per IP on `POST` routes (shortcut: one process; a shared store if it ever scales out).
- `NFSE_ENVIRONMENT` (`production` | `restricted`) picks the Sefin; production refuses to start without it, development
  defaults to `restricted`. `TRUST_PROXY=true` reads the client address from `x-forwarded-for` behind a proxy.

## Performance

- Landing: static HTML + one CSS file + two woff2 fonts (latin subset, preloaded, `font-display: swap`). No JS.
- Issuer page: one React bundle, code-split from the landing; the dialog is in the same chunk (small).
- Lighthouse 100 in performance, accessibility, best practices and SEO, mobile and desktop.

## Tokens

The look follows PJora's identity with its own small token set in `src/web/styles` (the PJora design system stays
private). Colors: ink, ink-2, moss, lime, paper, canvas, surface, white, line, mist, muted, faint, success, danger and
their subtle backgrounds, ai. Lime only on dark surfaces, once per composition.

## Tests

- Engine: DPS against the official XSDs (`xmllint`), signature verifies, certificate reader (modern and legacy files,
  wrong password, expired, CNPJ from otherName), DANFSe renders, `issueNfse` (issued, rejected, timeout then recovery,
  E0014 that is ours).
- Server: each route with the fake Sefin; the certificate never appears in a response or a log.
- Screens: the person goes through the flow with `userEvent` (upload, password, fill, issue, download), sees errors,
  closes the dialog with Escape and with "Agora não".

## Build order

1. Tooling, license, AGENTS.md. 2. Engine port with its tests. 3. `issueNfse`. 4. Server routes. 5. Tokens and
   landing. 6. Issuer steps. 7. PJora dialog. 8. Lighthouse and accessibility pass. 9. README, SECURITY.md, audit, push.

## Approaches considered

- **Browser-only signing.** Impossible: the Sefin needs mutual TLS with the company certificate, which a page can't do.
- **Calling a private PJora API.** Rejected: the tool would not be really open, and the certificate would go to PJora.
- **Keeping a DPS counter in a database.** Rejected: it breaks "nada fica salvo"; time-based numbers are unique and
  allowed (see _Numbering_).

## Open questions

- The Simples rate help text should be reviewed by an accountant with an active CRC before launch.
