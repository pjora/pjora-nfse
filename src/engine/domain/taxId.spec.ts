import { describe, expect, it } from 'vitest'

import { isValidCnpj, isValidCpf } from './taxId.ts'

describe('taxId', () => {
  it('accepts a CNPJ with valid check digits, formatted or not', () => {
    expect(isValidCnpj('11.222.333/0001-81')).toBe(true)
    expect(isValidCnpj('11222333000181')).toBe(true)
  })

  it('refuses a CNPJ with a wrong digit, the wrong length or one repeated digit', () => {
    expect(isValidCnpj('11.222.333/0001-82')).toBe(false)
    expect(isValidCnpj('1122233300018')).toBe(false)
    expect(isValidCnpj('00000000000000')).toBe(false)
  })

  it('checks CPF check digits the same way', () => {
    expect(isValidCpf('529.982.247-25')).toBe(true)
    expect(isValidCpf('529.982.247-24')).toBe(false)
    expect(isValidCpf('111.111.111-11')).toBe(false)
  })
})
