type Environment = 'production' | 'restricted'

/**
 * MEI, or ME/EPP paying everything inside the Simples (regApTribSN 1). `simplesTaxPercent` is the approximate total tax
 * percentage of the Simples rate that the issuer states in `pTotTribSN` (XSD TCTribTotal), with two decimals.
 */
type SimplesRegime = { kind: 'mei' } | { kind: 'meEpp'; simplesTaxPercent: string }

interface Issuer {
  cnpj: string
  cityCode: string
  municipalRegistration?: string
  regime: SimplesRegime
}

interface Taker {
  taxId: string
  name: string
  email?: string
}

interface DpsInput {
  environment: Environment
  issuer: Issuer
  series: string
  number: number
  issuedAt: Date
  competence: string
  taker: Taker
  serviceCode: string
  description: string
  valueCents: number
}

interface BuiltDps {
  id: string
  xml: string
}

export type { BuiltDps, DpsInput, Environment, Issuer, SimplesRegime, Taker }
