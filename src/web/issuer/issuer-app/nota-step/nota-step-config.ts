const STATES = [
  'AC',
  'AL',
  'AM',
  'AP',
  'BA',
  'CE',
  'DF',
  'ES',
  'GO',
  'MA',
  'MG',
  'MS',
  'MT',
  'PA',
  'PB',
  'PE',
  'PI',
  'PR',
  'RJ',
  'RN',
  'RO',
  'RR',
  'RS',
  'SC',
  'SE',
  'SP',
  'TO',
] as const

/** The list of códigos de tributação nacional lives in the technical documentation of the Sistema Nacional NFS-e. */
const SERVICE_CODES_URL = 'https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica'

export { SERVICE_CODES_URL, STATES }
