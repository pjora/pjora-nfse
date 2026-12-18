# AGENTS.md

pjora-nfse is the open-source NFS-e issuer of PJora: a person uploads the company's A1 certificate, fills in one nota, and
downloads the DANFSe and the XML. Nothing is stored. One Node service serves the screens and talks to the Sefin Nacional.

| Path          | What it is                                                                             |
| ------------- | -------------------------------------------------------------------------------------- |
| `src/engine`  | NFS-e nacional: certificate, DPS XML, XMLDSig signing, Sefin Nacional, DANFSe. No HTTP |
| `src/server`  | the Hono server: the API routes and the built screens                                  |
| `src/web`     | the screens: a static landing (no JavaScript) and the issuing flow (React)             |
| `fixtures`    | test certificates and the official XSD schemas                                         |
| `docs`        | specs and plans                                                                        |

## 1. Fiscal and legal correctness first

A nota the Receita rejects, or a nota with a wrong field, is a real problem for a real company.

- **Look up the rule, never guess it.** Read the primary source for the period before writing code, and keep the
  reference in a one-line comment: the Sistema Nacional NFS-e documentation and schemas (gov.br/nfse), LC 116/2003 for
  ISS, LC 123/2006 and Resolução CGSN 140/2018 for the Simples Nacional, LGPD (Lei 13.709/2018).
- If the sources disagree, are unclear, or changed in the period, **stop and ask**. Never invent a code, a field, a rate
  or an exception.
- **This project computes no tax.** Values the law asks the issuer to state (like the Simples rate in `pTotTribSN`) are
  typed by the person. Never add a tax calculation here.
- Money is integer cents (`valueCents`). No floating-point arithmetic on money.
- Every DPS change is validated against the official XSD in `fixtures/schemas` by a test.

## 2. Security and LGPD

- **The certificate and its password never rest.** They live in memory for one request and are dropped. Never write them
  to disk, a log, an error message, telemetry, a URL or a cache. The same goes for the nota's data.
- Validate every input at the boundary (`zod` on the server, size limits on uploads). The browser is not trusted.
- No third-party scripts, trackers or analytics. Strict security headers on every response.
- Report vulnerabilities as `SECURITY.md` says.

## 3. Performance

Lighthouse is **100 in all four categories** on the landing and on the issuing page, on mobile and desktop.

- The landing is static HTML and CSS: no JavaScript.
- Fonts are self-hosted woff2 with `font-display: swap`; no layout shift.
- A heavy dependency, a render-blocking resource or a layout shift needs a stop and a question first: say why it is a
  problem, what it costs and what else would work.

## 4. Spec first

A feature or non-trivial change starts with a spec in `docs/specs/YYYY-MM-DD-<topic>-design.md` and a plan in
`docs/plans/YYYY-MM-DD-<topic>.md`, approved before code. A bug fix, a copy tweak or a one-file edit skips it. If the
build has to go against the spec, stop, ask, and update the spec.

## 5. Styling

- React components style themselves with **SCSS modules** (`*.module.scss`); the static landing, which ships no
  JavaScript, has one page stylesheet. Both use the tokens in `src/web/styles` (`colors.get('ink')`, `spacing.get(4)`,
  `typography.apply('body')`).
- **Never write a raw color value in a component.** Use a token. Never invent a token: if one is missing, ask.
- Semantic HTML first: `button` for actions, `a` for navigation, `label` for every field, `fieldset` and `legend` for
  groups, landmarks on every page. Every state is reachable by keyboard and announced to screen readers.
- Motion is short and calm, and `prefers-reduced-motion` turns it off.

## 6. Code

- Code, identifiers, comments and commits in **English**. Every text on screen in **Portuguese** (pt-BR). Fiscal terms
  keep their Brazilian names (`nfse`, `dps`, `danfse`, `cnpj`).
- Names say what a thing holds or does, in the domain's words: `isPasswordStepValid` beats `valid`. No abbreviations,
  no generic verbs (`handleData`, `toSomething`, `normalizeSomething`).
- Keep code pure: no mutated arguments or props, side effects only in route handlers, event handlers and effects.
- One folder per component: `kebab-case/` holding `PascalCase.tsx`, its `styles.module.scss` and its test. A child
  component gets its own folder inside its parent's.
- Comment only the _why_, in one line. A fiscal rule's comment names its legal source.
- Before creating something, look at its closest sibling and build it the same way.
- **The smallest complete change.** No option, abstraction or "for later" code nobody asked for. Never cut validation,
  error handling, fiscal correctness, security, accessibility or performance.
- Look things up in the official docs of the installed version (Hono, React, Vite). Never invent an API.

## 7. Tests

- `pnpm test` runs without network. The Sefin Nacional is a fake in tests.
- Screen tests simulate the person (`userEvent`: type, click, tab, submit) and assert on what they see.
- Every new branch of logic, parser or security rule leaves one small test. No tests for cases with nothing to test.

## 8. Commits

- Felipe is the only author: no `Co-Authored-By` trailer and no "Generated with" line in commits or PRs.
- Conventional Commits, one responsibility per commit. Many small commits are fine.
- `pnpm check` (format, lint, typecheck, test, build) passes before every push.
