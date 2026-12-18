import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { readA1Certificate } from '../src/engine/certificate/a1Certificate.ts'
import type { DpsInput, Environment, Issuer } from '../src/engine/domain/Dps.ts'
import type { NotaRequest } from '../src/engine/issue/issueNfse.ts'
import type { GovResult, SefinGateway } from '../src/engine/sefin/SefinGateway.ts'

const fixtures = join(import.meta.dirname, '..', 'fixtures')

/** The made-up CNPJ of the test certificates (scripts/generate-test-certificates.sh). */
const CNPJ = '12345678000195'

const CERTIFICATE_PASSWORD = 'segredo'

const pfxFixture = (name: 'modern' | 'legacy'): Buffer => readFileSync(join(fixtures, `${name}.pfx`))

const certificate = readA1Certificate(pfxFixture('modern'), CERTIFICATE_PASSWORD)

const issuer: Issuer = {
  cnpj: '12.345.678/0001-95',
  cityCode: '4205407',
  regime: { kind: 'meEpp', simplesTaxPercent: '6.00' },
}

const domesticDps = (environment: Environment): DpsInput => ({
  environment,
  issuer,
  series: '49999',
  number: 1_797_555_749_668,
  issuedAt: new Date('2026-12-18T15:00:00Z'),
  competence: '2026-12-18',
  taker: { taxId: '11.222.333/0001-81', name: 'Cliente & Filhos <Ltda>', email: 'financeiro@cliente.com.br' },
  serviceCode: '010101',
  description: 'Desenvolvimento de software sob encomenda',
  valueCents: 1_200_000,
})

/**
 * Official schemas from gov.br/nfse/pt-br/biblioteca/documentacao-tecnica:
 * - production: documentacao-atual/esquemas-xsd-v1.01-20260209.zip (Ambiente 1), with the `^` and `$` of
 *   TSSerieDPS dropped, because XSD patterns are anchored already and libxml2 reads them as literal characters;
 * - restricted: producao-restrita/esquemas-xsd-producao-restrita-20261208.zip (layout 1.02), unchanged.
 */
const DPS_SCHEMA_FILE = { production: 'DPS_v1.01.xsd', restricted: 'DPS_v1.02.xsd' } as const

/** Validates a DPS against the official XSD with xmllint; throws when it doesn't conform. */
const validateDps = (xml: string, environment: Environment): void => {
  const file = join(mkdtempSync(join(tmpdir(), 'dps-')), 'dps.xml')

  writeFileSync(file, xml)
  execFileSync(
    'xmllint',
    ['--noout', '--schema', join(fixtures, 'schemas', environment, DPS_SCHEMA_FILE[environment]), file],
    {
      stdio: 'pipe',
    }
  )
}

const ACCESS_KEY = '4'.repeat(50)

const notaRequest: NotaRequest = {
  environment: 'restricted',
  issuer,
  taker: { taxId: '11.222.333/0001-81', name: 'Cliente Ltda' },
  serviceCode: '010101',
  description: 'Desenvolvimento de software sob encomenda',
  valueCents: 1_200_000,
}

/** A minimal authorized NFS-e, as the Sefin answers it, for the given value and taker. */
const authorizedNfseXml = (value = '12000.00', takerCnpj = '11222333000181'): string =>
  `<NFSe><infNFSe Id="NFS${ACCESS_KEY}"><xLocEmi>Florianópolis</xLocEmi><nNFSe>129</nNFSe><dhProc>2026-12-18T12:00:01-03:00</dhProc>` +
  `<emit><CNPJ>${CNPJ}</CNPJ><xNome>EMPRESA TESTE LTDA</xNome><enderNac><xLgr>Rua A</xLgr><nro>1</nro><xBairro>Centro</xBairro><UF>SC</UF><CEP>88000000</CEP></enderNac></emit>` +
  `<valores><vLiq>${value}</vLiq></valores><DPS><infDPS Id="x"><dCompet>2026-12-18</dCompet><regTrib><opSimpNac>3</opSimpNac></regTrib>` +
  `<toma><CNPJ>${takerCnpj}</CNPJ><xNome>Cliente Ltda</xNome></toma><serv><cServ><cTribNac>010101</cTribNac><xDescServ>Desenvolvimento</xDescServ></cServ></serv>` +
  `<valores><vServPrest><vServ>${value}</vServ></vServPrest><trib><tribMun><tribISSQN>1</tribISSQN><tpRetISSQN>1</tpRetISSQN></tribMun><totTrib><pTotTribSN>6.00</pTotTribSN></totTrib></trib></valores></infDPS></DPS></infNFSe></NFSe>`

const issuedAnswer = (nfseXml = authorizedNfseXml()): GovResult => ({
  reached: true,
  status: 201,
  json: { chaveAcesso: ACCESS_KEY, nfseXml },
})

interface ScriptedAnswers {
  sendDps?: GovResult[]
  findDps?: GovResult
  findNfse?: GovResult
}

/** A Sefin that answers from a script and records every signed DPS it receives. */
const scriptedGateway = (answers: ScriptedAnswers): SefinGateway & { sentDps: string[] } => {
  const sentDps: string[] = []
  const pendingSendAnswers = [...(answers.sendDps ?? [])]
  const noAnswer: GovResult = { reached: false }

  return {
    sentDps,
    sendDps: async (signedXml) => {
      sentDps.push(signedXml)

      return pendingSendAnswers.shift() ?? noAnswer
    },
    findDps: async () => answers.findDps ?? noAnswer,
    findNfse: async () => answers.findNfse ?? noAnswer,
  }
}

export {
  ACCESS_KEY,
  authorizedNfseXml,
  certificate,
  CERTIFICATE_PASSWORD,
  CNPJ,
  domesticDps,
  issuedAnswer,
  issuer,
  notaRequest,
  pfxFixture,
  scriptedGateway,
  validateDps,
}
