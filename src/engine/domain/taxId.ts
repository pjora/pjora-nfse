/**
 * Check digits of CPF and numeric CNPJ (modulo 11, Receita Federal). Alphanumeric CNPJs (IN RFB 2.229/2024) are not
 * accepted yet: produção still runs layout 1.01, whose TSCNPJ is `[0-9]{14}`.
 */
const checkDigit = (digits: readonly number[], weights: readonly number[]): number => {
  const remainder = digits.reduce((sum, digit, index) => sum + digit * (weights[index] ?? 0), 0) % 11

  return remainder < 2 ? 0 : 11 - remainder
}

const hasValidCheckDigits = (value: string, length: 11 | 14, weightsOf: (size: number) => number[]): boolean => {
  const digits = value.replace(/\D/g, '').split('').map(Number)
  if (digits.length !== length || digits.every((digit) => digit === digits[0])) return false

  const first = checkDigit(digits.slice(0, length - 2), weightsOf(length - 2))
  const second = checkDigit(digits.slice(0, length - 1), weightsOf(length - 1))

  return first === digits[length - 2] && second === digits[length - 1]
}

const cpfWeights = (size: number): number[] => Array.from({ length: size }, (_, index) => size + 1 - index)

const cnpjWeights = (size: number): number[] => Array.from({ length: size }, (_, index) => ((size - index - 1) % 8) + 2)

const isValidCpf = (value: string): boolean => hasValidCheckDigits(value, 11, cpfWeights)

const isValidCnpj = (value: string): boolean => hasValidCheckDigits(value, 14, cnpjWeights)

export { isValidCnpj, isValidCpf }
