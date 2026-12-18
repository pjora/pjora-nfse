# Open NFS-e issuer — plan

Spec: `docs/specs/2026-12-18-nfse-issuer-design.md`. One commit per step; `pnpm check` green before moving on.

1. Test certificates: `scripts/generate-test-certificates.sh` (neutral holder, ICP-Brasil otherName + a decoy).
2. Official XSDs in `fixtures/schemas`.
3. Engine domain: DPS types, Brasília time, canonical XML helpers.
4. `buildDps` + XSD test.
5. `readA1Certificate` + tests.
6. XMLDSig signer + test.
7. Sefin gateway (send DPS, find DPS, find NFS-e) + JSON decoding test.
8. DANFSe renderer + test.
9. `issueNfse` (issued, rejected, no answer, recovery, E0014) + tests.
10. Request schemas (`zod`), CNPJ/CPF check digits + tests.
11. Server: app, security headers, body limit, rate limit, `/api/certificate`, `/api/nfse`, `/api/municipalities/:state` + tests.
12. IBGE municípios file and its script.
13. Style tokens.
14. Landing (static) + fonts.
15. Issuer shell, certificate step, nota step with preview, issued step, PJora dialog + screen tests.
16. Lighthouse and accessibility pass.
17. README, SECURITY.md, audit for private PJora content, push.
