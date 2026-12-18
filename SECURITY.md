# Segurança

Este emissor lida com o certificado digital da empresa e com a senha dele. Levamos isso a sério.

## O que o emissor faz com o certificado

- O arquivo `.pfx`/`.p12` e a senha vão por HTTPS para o servidor, ficam **só na memória** durante o pedido e são
  descartados quando a resposta sai. Nada vai para disco, banco de dados, log, cookie, URL ou telemetria.
- No navegador, eles ficam na memória da aba entre os passos e somem quando a aba fecha.
- O servidor só fala com a Sefin Nacional (`sefin.nfse.gov.br` ou `sefin.producaorestrita.nfse.gov.br`), usando o
  próprio certificado para a conexão TLS mútua que a Sefin exige.
- As páginas não carregam scripts de terceiros, rastreadores nem analytics, e enviam uma CSP estrita.

## Como reportar uma vulnerabilidade

Não abra uma issue pública. Use o
[relato privado de vulnerabilidade do GitHub](https://github.com/pjora/pjora-nfse/security/advisories/new) com:

- o que você encontrou e o impacto;
- como reproduzir;
- a versão (commit) afetada.

Respondemos o mais rápido possível e combinamos com você quando publicar a correção. Nunca teste com o certificado de
outra pessoa ou de uma empresa que não é sua.
