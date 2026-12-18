const MONEY_PATTERN = /^\d{1,13}(,\d{1,2})?$/

/** "12.000,50" or "R$ 12000,5" → 1_200_050. Undefined when it is not an amount. */
const parseMoneyToCents = (text: string): number | undefined => {
  const plain = text.replace(/R\$|\s|\./g, '')
  if (!MONEY_PATTERN.test(plain)) return undefined

  const [reais = '0', cents = ''] = plain.split(',')

  return Number(reais) * 100 + Number(cents.padEnd(2, '0'))
}

const groupThousands = (digits: string): string => digits.replace(/\B(?=(\d{3})+(?!\d))/g, '.')

/** 1_200_050 → "R$ 12.000,50", without floating-point division. */
const formatMoney = (cents: number): string => {
  const digits = String(cents).padStart(3, '0')

  return `R$ ${groupThousands(String(Number(digits.slice(0, -2))))},${digits.slice(-2)}`
}

const formatTaxId = (taxId: string): string => {
  const digits = taxId.replace(/\D/g, '')

  if (digits.length === 14) return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
  if (digits.length === 11) return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')

  return taxId
}

/** Today in Brasília as YYYY-MM-DD, the default competência. */
const brasiliaToday = (now: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now)

const formatDate = (isoDate: string): string => {
  const [year, month, day] = isoDate.slice(0, 10).split('-')

  return `${day}/${month}/${year}`
}

export { brasiliaToday, formatDate, formatMoney, formatTaxId, parseMoneyToCents }
