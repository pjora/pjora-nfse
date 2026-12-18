import { describe, expect, it } from 'vitest'

import { formatMoney, formatTaxId, parseMoneyToCents } from './brazilianFormats.ts'

describe('brazilianFormats', () => {
  it('reads an amount typed the Brazilian way into cents', () => {
    expect(parseMoneyToCents('12.000,50')).toBe(1_200_050)
    expect(parseMoneyToCents('R$ 12000,5')).toBe(1_200_050)
    expect(parseMoneyToCents('0,07')).toBe(7)
    expect(parseMoneyToCents('12,345')).toBeUndefined()
    expect(parseMoneyToCents('doze')).toBeUndefined()
  })

  it('writes cents as reais without rounding', () => {
    expect(formatMoney(1_200_050)).toBe('R$ 12.000,50')
    expect(formatMoney(7)).toBe('R$ 0,07')
    expect(formatMoney(123_456_789_01)).toBe('R$ 123.456.789,01')
  })

  it('formats a CPF or a CNPJ', () => {
    expect(formatTaxId('11222333000181')).toBe('11.222.333/0001-81')
    expect(formatTaxId('52998224725')).toBe('529.982.247-25')
  })
})
