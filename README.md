# Emissor NFS-e aberto da PJora

Emita uma **NFS-e nacional** com o certificado A1 da sua empresa e baixe o DANFSe e o XML. Grátis, sem cadastro e
**sem guardar nada**: o certificado e a senha são usados uma vez, para assinar a nota, e descartados.

Feito para empresas do **Simples Nacional** (MEI e ME/EPP) que prestam serviço a um tomador no Brasil.

## Como funciona

1. **Certificado.** Você envia o `.pfx` ou `.p12` (e-CNPJ A1) e a senha. O servidor abre o certificado na memória e
   mostra o CNPJ e a validade.
2. **Dados da nota.** Regime, município, tomador, código de tributação nacional, descrição, competência e valor. ME e
   EPP informam a alíquota efetiva do Simples do mês (o emissor não calcula imposto).
3. **Assinar e emitir.** O servidor monta a DPS, assina (XMLDSig RSA-SHA256), envia à Sefin Nacional e devolve a nota
   autorizada, a chave de acesso, o XML e o DANFSe.

Se a Sefin não responder, a tela diz que o resultado é desconhecido e oferece verificar: a nova tentativa usa o mesmo
número de DPS, consulta a Sefin primeiro e só envia de novo se a nota não existir. Assim a mesma nota nunca sai duas
vezes.

## O que este emissor não faz

Cancelar ou substituir notas, histórico, tomador no exterior, descontos, retenção de ISS, Lucro Presumido ou Real. Para
cuidar da empresa inteira, conheça a [PJora](https://pjora.app).

## Rodar localmente

Precisa de Node 24 e pnpm 10.

```bash
pnpm install
pnpm build
pnpm start
```

Em desenvolvimento, `pnpm dev` sobe o servidor e o Vite. Sem `NFSE_ENVIRONMENT`, o servidor usa a **produção restrita**
da Sefin, onde as notas não têm valor fiscal. Veja `.env.example`.

```bash
pnpm check
```

roda formatação, lint, tipos, testes e build. Os testes não acessam a rede: a Sefin é simulada e os certificados de
teste (`fixtures/`) são gerados por `scripts/generate-test-certificates.sh`.

## Estrutura

| Pasta        | O que é                                                              |
| ------------ | -------------------------------------------------------------------- |
| `src/engine` | NFS-e nacional: certificado, DPS, assinatura, Sefin Nacional, DANFSe |
| `src/server` | servidor Hono: as rotas da API e as páginas                          |
| `src/web`    | a landing estática (sem JavaScript) e o fluxo de emissão (React)     |
| `fixtures`   | certificados de teste e os XSDs oficiais                             |
| `docs`       | especificação e plano                                                |

## Licença

Código sob a [AGPL-3.0](LICENSE): quem rodar uma versão modificada como serviço precisa publicar o código dessa versão
sob a mesma licença. O nome, a marca, a Lia e a identidade visual da PJora **não** estão licenciados; veja
[NOTICE.md](NOTICE.md). Segurança: [SECURITY.md](SECURITY.md).
