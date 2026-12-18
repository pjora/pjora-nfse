const NFSE_NAMESPACE = 'http://www.sped.fazenda.gov.br/nfse'

/** A raw CR would become LF when the government parses the XML (XML 1.0 §2.11) and break the digest, so it goes as a reference. */
const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r/g, '&#xD;')

const unescapeXml = (value: string): string =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')

const element = (name: string, content: string | readonly string[]): string =>
  `<${name}>${typeof content === 'string' ? escapeXml(content) : content.join('')}</${name}>`

const optionalElement = (name: string, content: string | undefined): string => (content ? element(name, content) : '')

const onlyDigits = (value: string): string => value.replace(/\D/g, '')

const truncate = (value: string, max: number): string => value.trim().slice(0, max)

const centsToDecimal = (cents: number): string => (cents / 100).toFixed(2)

const xmlValue = (xml: string, tag: string): string | undefined =>
  xml.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1]

const xmlSection = (xml: string, tag: string): string =>
  xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`))?.[1] ?? ''

export {
  centsToDecimal,
  element,
  escapeXml,
  NFSE_NAMESPACE,
  onlyDigits,
  optionalElement,
  truncate,
  unescapeXml,
  xmlSection,
  xmlValue,
}
