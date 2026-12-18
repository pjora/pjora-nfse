import { describe, expect, it } from 'vitest'

import { centsToDecimal, element, optionalElement, unescapeXml, xmlSection, xmlValue } from './canonicalXml.ts'

describe('canonicalXml', () => {
  it('escapes text and keeps a raw carriage return as a character reference', () => {
    expect(element('xNome', 'A & B <C>\r')).toBe('<xNome>A &amp; B &lt;C&gt;&#xD;</xNome>')
  })

  it('leaves an empty optional element out', () => {
    expect(optionalElement('email', undefined)).toBe('')
    expect(optionalElement('email', 'a@b.com')).toBe('<email>a@b.com</email>')
  })

  it('writes cents as a decimal with two places', () => {
    expect(centsToDecimal(1_200_050)).toBe('12000.50')
  })

  it('reads a value and a section back', () => {
    const xml = '<emit><xNome>A &amp; B</xNome></emit>'

    expect(unescapeXml(xmlValue(xml, 'xNome') ?? '')).toBe('A & B')
    expect(xmlSection(xml, 'emit')).toBe('<xNome>A &amp; B</xNome>')
  })
})
