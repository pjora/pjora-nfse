import { brasiliaDateTime } from '../domain/brasiliaTime.ts'
import type { BuiltDps, DpsInput, Environment, Issuer, Taker } from '../domain/Dps.ts'
import { centsToDecimal, element, NFSE_NAMESPACE, onlyDigits, optionalElement, truncate } from './canonicalXml.ts'

/**
 * Produção still takes layout 1.01 at /SefinNacional (Ambiente 1); produção restrita runs only 1.02 since the
 * NT SE/CGNFS-e 009 release 3 of 07/12/2026 (gov.br/nfse, Documentação Técnica, Atualizações e Implantações).
 */
const LAYOUT_VERSION = { production: '1.01', restricted: '1.02' } as const satisfies Record<Environment, string>
const APPLICATION_VERSION = 'pjora-nfse-1'
const CNPJ_INSCRIPTION = '2'
const ISSUED_BY_PROVIDER = '1'
const REGULAR_NFSE = '0'
const TAXABLE_OPERATION = '1'
const ISS_NOT_WITHHELD = '1'
const NO_SPECIAL_REGIME = '0'
const SIMPLES_INSIDE_DAS = '1'
const NO_TOTAL_TAX_STATED = '0'

/** indDest 0: the recipient of the service is the taker itself. */
const RECIPIENT_IS_TAKER = '0'

/** opSimpNac (Anexo I, LEIAUTE DPS): 2 MEI, 3 ME/EPP. */
const SIMPLES_OPTION = { mei: '2', meEpp: '3' } as const

const XML_DECLARATION = '<?xml version="1.0" encoding="UTF-8"?>'

const environmentCode = (environment: Environment): string => (environment === 'production' ? '1' : '2')

/** The 45 characters of the DPS id (Anexo I, LEIAUTE DPS, `Id`); E0004 rejects any other composition. */
const dpsId = (issuer: Issuer, series: string, number: number): string =>
  [
    'DPS',
    issuer.cityCode,
    CNPJ_INSCRIPTION,
    onlyDigits(issuer.cnpj),
    series.padStart(5, '0'),
    String(number).padStart(15, '0'),
  ].join('')

const takerXml = (taker: Taker): string => {
  const taxId = onlyDigits(taker.taxId)

  return element('toma', [
    element(taxId.length === 14 ? 'CNPJ' : 'CPF', taxId),
    element('xNome', truncate(taker.name, 300)),
    optionalElement('email', taker.email && truncate(taker.email, 80)),
  ])
}

const taxRegimeXml = (issuer: Issuer): string =>
  element('regTrib', [
    element('opSimpNac', SIMPLES_OPTION[issuer.regime.kind]),
    issuer.regime.kind === 'meEpp' ? element('regApTribSN', SIMPLES_INSIDE_DAS) : '',
    element('regEspTrib', NO_SPECIAL_REGIME),
  ])

const totalTaxXml = (issuer: Issuer): string =>
  issuer.regime.kind === 'meEpp'
    ? element('totTrib', [element('pTotTribSN', issuer.regime.simplesTaxPercent)])
    : element('totTrib', [element('indTotTrib', NO_TOTAL_TAX_STATED)])

/** Layout 1.01 puts xDescServ before cNBS and 1.02 after; with no NBS both read code then description. */
const serviceCodeXml = (input: DpsInput): string =>
  element('cServ', [element('cTribNac', input.serviceCode), element('xDescServ', truncate(input.description, 2000))])

const buildDps = (input: DpsInput): BuiltDps => {
  const { issuer } = input
  const id = dpsId(issuer, input.series, input.number)
  const version = LAYOUT_VERSION[input.environment]

  const body = [
    element('tpAmb', environmentCode(input.environment)),
    element('dhEmi', brasiliaDateTime(input.issuedAt)),
    element('verAplic', APPLICATION_VERSION),
    element('serie', input.series.padStart(5, '0')),
    element('nDPS', String(input.number)),
    element('dCompet', input.competence),
    element('tpEmit', ISSUED_BY_PROVIDER),
    version === '1.02' ? element('finNFSe', REGULAR_NFSE) : '',
    element('cLocEmi', issuer.cityCode),
    element('prest', [
      element('CNPJ', onlyDigits(issuer.cnpj)),
      optionalElement('IM', issuer.municipalRegistration),
      taxRegimeXml(issuer),
    ]),
    takerXml(input.taker),
    version === '1.02' ? element('indDest', RECIPIENT_IS_TAKER) : '',
    element('serv', [element('locPrest', [element('cLocPrestacao', issuer.cityCode)]), serviceCodeXml(input)]),
    element('valores', [
      element('vServPrest', [element('vServ', centsToDecimal(input.valueCents))]),
      element('trib', [
        element('tribMun', [element('tribISSQN', TAXABLE_OPERATION), element('tpRetISSQN', ISS_NOT_WITHHELD)]),
        totalTaxXml(issuer),
      ]),
    ]),
  ].join('')

  return {
    id,
    xml: `${XML_DECLARATION}<DPS xmlns="${NFSE_NAMESPACE}" versao="${version}"><infDPS Id="${id}">${body}</infDPS></DPS>`,
  }
}

export { buildDps, dpsId }
