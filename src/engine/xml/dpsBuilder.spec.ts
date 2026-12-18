import { describe, expect, it } from 'vitest'

import { certificate, domesticDps, issuer, validateDps } from '../../../test/fixtures.ts'
import { signXml } from '../signing/xmlSignature.ts'
import { buildDps, dpsId } from './dpsBuilder.ts'

const environments = ['production', 'restricted'] as const

describe('buildDps', () => {
  it('builds the 45-character id from município, CNPJ, série and number', () => {
    expect(dpsId(issuer, '49999', 1_797_555_749_668)).toBe('DPS420540721234567800019549999001797555749668')
  })

  it('validates an ME/EPP and a MEI nota, signed, against the official schema of each environment', () => {
    for (const environment of environments) {
      for (const regime of [issuer.regime, { kind: 'mei' } as const]) {
        const { xml } = buildDps({ ...domesticDps(environment), issuer: { ...issuer, regime } })

        expect(() => validateDps(signXml(xml, certificate), environment)).not.toThrow()
      }
    }
  })

  it('states the Simples rate the person typed for an ME/EPP and none for a MEI', () => {
    expect(buildDps(domesticDps('production')).xml).toContain('<totTrib><pTotTribSN>6.00</pTotTribSN></totTrib>')
    expect(buildDps({ ...domesticDps('production'), issuer: { ...issuer, regime: { kind: 'mei' } } }).xml).toContain(
      '<opSimpNac>2</opSimpNac><regEspTrib>0</regEspTrib>'
    )
  })

  it('escapes the taker name and sends a CNPJ taker as CNPJ and a CPF taker as CPF', () => {
    const { xml } = buildDps(domesticDps('production'))
    const withCpf = buildDps({ ...domesticDps('production'), taker: { taxId: '529.982.247-25', name: 'Ana' } })

    expect(xml).toContain('<CNPJ>11222333000181</CNPJ><xNome>Cliente &amp; Filhos &lt;Ltda&gt;</xNome>')
    expect(withCpf.xml).toContain('<CPF>52998224725</CPF>')
  })

  it('sends layout 1.02 to produção restrita and keeps 1.01 in produção', () => {
    const restricted = buildDps(domesticDps('restricted')).xml
    const production = buildDps(domesticDps('production')).xml

    expect(restricted).toContain('versao="1.02"')
    expect(restricted).toContain('</toma><indDest>0</indDest><serv>')
    expect(production).toContain('versao="1.01"')
    expect(production).not.toContain('<indDest>')
  })
})
