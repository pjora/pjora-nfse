import { PDFDocument, type PDFFont, type PDFPage, rgb, StandardFonts } from 'pdf-lib'
import { encode } from 'uqr'

import { publicLookupUrl } from '../sefin/SefinGateway.ts'
import { unescapeXml, xmlSection, xmlValue } from '../xml/canonicalXml.ts'
import { NFSE_LOGO_PNG_BASE64 } from './nfseLogo.ts'

/*
 * DANFSe v2.0 as NT SE/CGNFS-e 008 v1.02 (14/07/2026) defines it: A4 portrait, one page, the Anexo I model.
 * Positions and sizes are the centimetres of its item 2.4.5. Arial and Microsoft Sans Serif are not standard PDF
 * fonts, so Helvetica (Arial's metrics) prints both.
 */

const POINTS_PER_CM = 72 / 2.54
const PAGE_CM = { width: 21, height: 29.7 }
const BODY = { left: 0.3, top: 0.3, width: 20.4, bottom: 28.77 }
const COLUMN_CM = { width: 5.09, starts: [0.3, 5.41, 10.51, 15.62] }
const ROW_CM = 0.63
const IDENTIFICATION_ROW_CM = 0.67
const NOTICE_ROW_CM = 0.4
const STUB_TOP_CM = 28.1

const BLACK = rgb(0, 0, 0)
const SHADE = rgb(0.95, 0.95, 0.95)
const RED = rgb(1, 0, 0)

const QR_NOTE = [
  'A autenticidade desta NFS-e pode ser verificada',
  'pela leitura deste código QR ou pela consulta da',
  'chave de acesso no portal nacional da NFS-e',
]

const EMITTER: Record<string, string> = { '1': 'Prestador', '2': 'Tomador', '3': 'Intermediário' }

const STATUS: Record<string, string> = {
  '100': 'NFS-e Gerada',
  '101': 'NFS-e de Substituição Gerada',
  '102': 'NFS-e de Decisão Judicial',
  '103': 'NFS-e Avulsa',
  '107': 'NFS-e MEI',
}

const PURPOSE: Record<string, string> = { '0': 'NFS-e regular', '1': 'NFS-e de crédito', '2': 'NFS-e de débito' }

const SIMPLES: Record<string, string> = {
  '1': 'Não Optante',
  '2': 'Optante - Microempreendedor Individual (MEI)',
  '3': 'Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)',
  '4': 'Optante Pendente',
}

const SIMPLES_APURATION: Record<string, string> = {
  '1': 'Regime de apuração dos tributos federais e municipal pelo SN',
  '2': 'Regime de apuração dos tributos federais pelo SN e ISSQN por fora do SN conforme respectiva legislação municipal do tributo',
  '3': 'Regime de apuração dos tributos federais e municipal por fora do SN conforme respectivas legislações federal e municipal de cada tributo',
}

const ISSQN_TAXATION: Record<string, string> = {
  '1': 'Operação Tributável',
  '2': 'Imunidade',
  '3': 'Exportação de Serviço',
  '4': 'Não Incidência',
}

const ISSQN_RETENTION: Record<string, string> = {
  '1': 'Não Retido',
  '2': 'Retido pelo Tomador',
  '3': 'Retido pelo Intermediário',
}

const SPECIAL_REGIME: Record<string, string> = {
  '0': 'Nenhum',
  '1': 'Ato Cooperado (Cooperativa)',
  '2': 'Estimativa',
  '3': 'Microempresa Municipal',
  '4': 'Notário ou Registrador',
  '5': 'Profissional Autônomo',
  '6': 'Sociedade de Profissionais',
  '9': 'Outros',
}

const WIN_ANSI = /[^\x20-\x7E\xA0-\xFFŒœŠšŸŽžƒˆ˜–—‘-‚“-„†-•…‰‹›€™]/g

interface Cell {
  label: string
  value: string
  span?: number
  isShaded?: boolean
}

interface Sheet {
  page: PDFPage
  regular: PDFFont
  bold: PDFFont
  top: number
}

const points = (centimetres: number): number => centimetres * POINTS_PER_CM

const printable = (value: string): string => value.normalize('NFC').replace(/\s+/g, ' ').replace(WIN_ANSI, '?').trim()

const read = (xml: string, tag: string): string => printable(unescapeXml(xmlValue(xml, tag) ?? ''))

const orDash = (value: string): string => value || '-'

const formatCnpj = (value: string): string => value.replace(/^(\w{2})(\w{3})(\w{3})(\w{4})(\d{2})$/, '$1.$2.$3/$4-$5')

const formatCpf = (value: string): string => value.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')

const formatPostalCode = (value: string): string => value.replace(/^(\d{2})(\d{3})(\d{3})$/, '$1.$2-$3')

const formatServiceCode = (value: string): string => value.replace(/^(\d{2})(\d{2})(\d{2})$/, '$1.$2.$3')

const formatNbs = (value: string): string => value.replace(/^(\d)(\d{4})(\d{2})(\d{2})$/, '$1.$2.$3.$4')

const formatDate = (value: string): string => (value ? value.slice(0, 10).split('-').reverse().join('/') : '')

const formatDateTime = (value: string): string => (value ? `${formatDate(value)} ${value.slice(11, 19)}` : '')

const formatMoney = (value: string): string =>
  value ? `R$ ${Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : ''

const formatPercent = (value: string): string =>
  value ? `${Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %` : ''

const joined = (separator: string, values: readonly string[]): string =>
  values.every((value) => !value) ? '' : values.map(orDash).join(separator)

const taxIdOf = (person: string): string => {
  if (read(person, 'CNPJ')) return formatCnpj(read(person, 'CNPJ'))
  if (read(person, 'CPF')) return formatCpf(read(person, 'CPF'))

  return read(person, 'NIF')
}

const addressOf = (person: string): string =>
  ['xLgr', 'nro', 'xCpl', 'xBairro']
    .map((tag) => read(person, tag))
    .filter(Boolean)
    .join(', ')

const fitted = (value: string, font: PDFFont, size: number, width: number): string => {
  if (font.widthOfTextAtSize(value, size) <= width) return value

  let text = value
  while (text && font.widthOfTextAtSize(`${text}...`, size) > width) text = text.slice(0, -1)

  return `${text.trimEnd()}...`
}

const wrapped = (value: string, font: PDFFont, size: number, width: number, maxLines: number): string[] => {
  const lines: string[] = []

  for (const word of value.split(' ')) {
    const last = lines.at(-1)
    const candidate = last === undefined ? word : `${last} ${word}`

    if (last === undefined || font.widthOfTextAtSize(candidate, size) <= width) {
      lines[Math.max(lines.length - 1, 0)] = candidate
      continue
    }

    lines.push(word)
  }

  if (lines.length <= maxLines) return lines

  return [...lines.slice(0, maxLines - 1), fitted(`${lines[maxLines - 1]} ${lines[maxLines]}`, font, size, width - 8)]
}

const write = (sheet: Sheet, value: string, x: number, top: number, size: number, font: PDFFont, color = BLACK) =>
  sheet.page.drawText(value, { x: points(x), y: points(PAGE_CM.height - top) - size, size, font, color })

const shade = (sheet: Sheet, x: number, top: number, width: number, height: number): void =>
  sheet.page.drawRectangle({
    x: points(x),
    y: points(PAGE_CM.height - top - height),
    width: points(width),
    height: points(height),
    color: SHADE,
  })

const rule = (sheet: Sheet, top: number): void =>
  sheet.page.drawLine({
    start: { x: points(BODY.left), y: points(PAGE_CM.height - top) },
    end: { x: points(BODY.left + BODY.width), y: points(PAGE_CM.height - top) },
    thickness: 0.5,
    color: BLACK,
  })

const drawCells = (sheet: Sheet, cells: readonly Cell[], firstColumn: number, height: number, labelSize = 6) => {
  let column = firstColumn

  for (const cell of cells) {
    const span = cell.span ?? 1
    const x = COLUMN_CM.starts[column] ?? BODY.left
    const width = span * COLUMN_CM.width + (span - 1) * 0.02

    if (cell.isShaded) shade(sheet, x, sheet.top, width, height)
    write(
      sheet,
      fitted(cell.label, sheet.bold, labelSize, points(width) - 4),
      x + 0.05,
      sheet.top + 0.05,
      labelSize,
      sheet.bold
    )
    write(
      sheet,
      fitted(orDash(cell.value), sheet.regular, 7, points(width) - 4),
      x + 0.05,
      sheet.top + 0.3,
      7,
      sheet.regular
    )
    column += span
  }
}

const drawBlock = (sheet: Sheet, title: string, rows: readonly (readonly Cell[])[]): void => {
  const [firstRow = [], ...otherRows] = rows

  shade(sheet, BODY.left, sheet.top, COLUMN_CM.width, ROW_CM)
  write(sheet, title, BODY.left + 0.05, sheet.top + 0.08, 7, sheet.bold)
  drawCells(sheet, firstRow, 1, ROW_CM)
  sheet.top += ROW_CM

  for (const row of otherRows) {
    drawCells(sheet, row, 0, ROW_CM)
    sheet.top += ROW_CM
  }

  rule(sheet, sheet.top)
}

const drawNotice = (sheet: Sheet, notice: string): void => {
  const width = sheet.bold.widthOfTextAtSize(notice, 7)

  write(sheet, notice, BODY.left + (BODY.width - width / POINTS_PER_CM) / 2, sheet.top + 0.06, 7, sheet.bold)
  sheet.top += NOTICE_ROW_CM
  rule(sheet, sheet.top)
}

const drawParagraph = (sheet: Sheet, label: string, value: string, maxLines: number): void => {
  const lines = wrapped(orDash(value), sheet.regular, 7, points(BODY.width) - 6, maxLines)

  write(sheet, label, BODY.left + 0.05, sheet.top + 0.05, 6, sheet.bold)
  for (const [index, line] of lines.entries()) {
    write(sheet, line, BODY.left + 0.05, sheet.top + 0.3 + index * 0.3, 7, sheet.regular)
  }
  sheet.top += 0.35 + lines.length * 0.3
}

const drawQr = (sheet: Sheet, accessKey: string): void => {
  const { data } = encode(publicLookupUrl(accessKey), { ecc: 'M', border: 0 })
  const cell = points(1.52) / data.length
  const x = points(17.48)
  const top = points(PAGE_CM.height - 1.67)

  for (const [rowIndex, row] of data.entries()) {
    for (const [columnIndex, isDark] of row.entries()) {
      if (isDark) {
        sheet.page.drawRectangle({
          x: x + columnIndex * cell,
          y: top - (rowIndex + 1) * cell,
          width: cell,
          height: cell,
          color: BLACK,
        })
      }
    }
  }

  for (const [index, line] of QR_NOTE.entries()) write(sheet, line, 15.8, 3.36 + index * 0.24, 6, sheet.regular)
}

const personRows = (person: string, municipality: string): Cell[][] => {
  const national = xmlSection(person, 'endNac') || xmlSection(person, 'enderNac')
  const abroad = xmlSection(person, 'endExt')
  const municipalityAndState = abroad ? read(abroad, 'xCidade') : joined(' / ', [municipality, read(national, 'UF')])
  const codeAndPostalCode = abroad
    ? `${read(abroad, 'cEndPost')} (ext)`
    : joined(' / ', [read(national, 'cMun'), formatPostalCode(read(national, 'CEP'))])

  return [
    [
      { label: 'CNPJ / CPF / NIF', value: taxIdOf(person) },
      { label: 'Indicador Municipal (Inscrição)', value: read(person, 'IM') },
      { label: 'Telefone', value: read(person, 'fone') },
    ],
    [
      { label: 'Nome / Nome Empresarial', value: read(person, 'xNome'), span: 2 },
      { label: 'Município / Sigla UF', value: municipalityAndState },
      { label: 'Código IBGE / CEP', value: codeAndPostalCode },
    ],
    [
      { label: 'Endereço', value: addressOf(person), span: 2 },
      { label: 'E-mail', value: read(person, 'email'), span: 2 },
    ],
  ]
}

/** The issuer's municipality name is the only one the NFS-e carries; other municipalities show just their code. */
const municipalityName = (person: string, emitterCityCode: string, emitterCityName: string): string =>
  read(xmlSection(person, 'endNac') || xmlSection(person, 'enderNac'), 'cMun') === emitterCityCode
    ? emitterCityName
    : ''

const renderDanfse = async (nfseXml: string): Promise<Uint8Array> => {
  const pdf = await PDFDocument.create()

  pdf.setTitle('DANFSe v2.0 - Documento Auxiliar da NFS-e')

  const sheet: Sheet = {
    page: pdf.addPage([points(PAGE_CM.width), points(PAGE_CM.height)]),
    regular: await pdf.embedFont(StandardFonts.Helvetica),
    bold: await pdf.embedFont(StandardFonts.HelveticaBold),
    top: BODY.top,
  }
  const logo = await pdf.embedPng(Buffer.from(NFSE_LOGO_PNG_BASE64, 'base64'))

  const accessKey = nfseXml.match(/<infNFSe Id="NFS(\w{50})"/)?.[1] ?? ''
  const dps = xmlSection(nfseXml, 'infDPS')
  const withoutDps = nfseXml.replace(/<DPS[\s>][\s\S]*<\/DPS>/, '')
  const nfseTaxes = xmlSection(withoutDps, 'IBSCBS')
  const nfseHead = withoutDps.replace(/<IBSCBS>[\s\S]*<\/IBSCBS>/, '')
  const nfseValues = xmlSection(nfseHead, 'valores')
  const emitter = xmlSection(nfseHead, 'emit')
  const emitterAddress = xmlSection(emitter, 'enderNac')
  const provider = xmlSection(dps, 'prest')
  const taker = xmlSection(dps, 'toma')
  const recipient = xmlSection(dps, 'dest')
  const intermediary = xmlSection(dps, 'interm')
  const service = xmlSection(dps, 'serv')
  const dpsValues = xmlSection(dps, 'valores')
  const municipalTax = xmlSection(dpsValues, 'tribMun')
  const federalTax = xmlSection(dpsValues, 'tribFed')
  const totalTax = xmlSection(dpsValues, 'totTrib')
  const declaredTaxes = xmlSection(dps, 'IBSCBS')
  const emitterCityName = read(nfseHead, 'xLocEmi')
  const emitterCityCode = read(dps, 'cLocEmi')
  const environment = read(dps, 'tpAmb')

  shade(sheet, BODY.left, BODY.top, BODY.width, 1.16)
  sheet.page.drawImage(logo, {
    x: points(0.49),
    y: points(PAGE_CM.height - 0.44 - 0.81),
    width: points(4),
    height: points(0.81),
  })
  for (const [index, line] of ['DANFSe v2.0', 'Documento Auxiliar da NFS-e'].entries()) {
    const width = sheet.bold.widthOfTextAtSize(line, 9) / POINTS_PER_CM
    write(sheet, line, 5.41 + (10.19 - width) / 2, 0.36 + index * 0.34, 9, sheet.bold)
  }
  if (environment === '2') {
    const warning = 'NFS-e SEM VALIDADE JURÍDICA'
    const width = sheet.bold.widthOfTextAtSize(warning, 9) / POINTS_PER_CM
    write(sheet, warning, 5.41 + (10.19 - width) / 2, 1.06, 9, sheet.bold, RED)
  }
  write(
    sheet,
    fitted(`Município: ${joined(' - ', [emitterCityName, read(emitterAddress, 'UF')])}`, sheet.regular, 8, points(5)),
    15.62,
    0.45,
    8,
    sheet.regular
  )
  write(sheet, `Ambiente Gerador: ${orDash(read(nfseHead, 'ambGer'))}`, 15.62, 0.97, 6, sheet.regular)
  write(sheet, `Tipo de Ambiente: ${orDash(environment)}`, 15.62, 1.22, 6, sheet.regular)
  sheet.top = 1.48
  rule(sheet, sheet.top)

  write(sheet, 'CHAVE DE ACESSO DA NFS-e', BODY.left + 0.05, sheet.top + 0.08, 7, sheet.bold)
  write(sheet, accessKey, BODY.left + 0.05, sheet.top + 0.38, 7, sheet.regular)
  sheet.top = 2.27
  for (const row of [
    [
      { label: 'NÚMERO DA NFS-e', value: read(nfseHead, 'nNFSe') },
      { label: 'COMPETÊNCIA DA NFS-e', value: formatDate(read(dps, 'dCompet')) },
      { label: 'DATA E HORA DA EMISSÃO DA NFS-e', value: formatDateTime(read(nfseHead, 'dhProc')) },
    ],
    [
      { label: 'NÚMERO DA DPS', value: read(dps, 'nDPS') },
      { label: 'SÉRIE DA DPS', value: read(dps, 'serie') },
      { label: 'DATA E HORA DA EMISSÃO DA DPS', value: formatDateTime(read(dps, 'dhEmi')) },
    ],
    [
      { label: 'EMITENTE DA NFS-e', value: EMITTER[read(dps, 'tpEmit')] ?? '', isShaded: true },
      { label: 'SITUAÇÃO DA NFS-e', value: STATUS[read(nfseHead, 'cStat')] ?? '' },
      { label: 'FINALIDADE', value: PURPOSE[read(dps, 'finNFSe')] ?? '' },
    ],
  ]) {
    drawCells(sheet, row, 0, IDENTIFICATION_ROW_CM, 7)
    sheet.top += IDENTIFICATION_ROW_CM - 0.02
  }
  if (accessKey) drawQr(sheet, accessKey)
  sheet.top = 4.32
  rule(sheet, sheet.top)

  drawBlock(sheet, 'PRESTADOR / FORNECEDOR', [
    ...personRows(emitter || provider, emitterCityName),
    [
      { label: 'Simples Nacional na Data de Competência', value: SIMPLES[read(provider, 'opSimpNac')] ?? '', span: 2 },
      {
        label: 'Regime de Apuração Tributária pelo SN',
        value: SIMPLES_APURATION[read(provider, 'regApTribSN')] ?? '',
        span: 2,
      },
    ],
  ])

  if (taker) {
    drawBlock(
      sheet,
      'TOMADOR / ADQUIRENTE',
      personRows(taker, municipalityName(taker, emitterCityCode, emitterCityName))
    )
  } else {
    drawNotice(sheet, 'TOMADOR/ADQUIRENTE DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e')
  }

  if (recipient) {
    drawBlock(
      sheet,
      'DESTINATÁRIO DA OPERAÇÃO',
      personRows(recipient, municipalityName(recipient, emitterCityCode, emitterCityName))
    )
  } else if (taker && read(dps, 'indDest') === '0') {
    drawNotice(sheet, 'O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO')
  } else {
    drawNotice(sheet, 'DESTINATÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e')
  }

  if (intermediary) {
    drawBlock(
      sheet,
      'INTERMEDIÁRIO DA OPERAÇÃO',
      personRows(intermediary, municipalityName(intermediary, emitterCityCode, emitterCityName))
    )
  } else {
    drawNotice(sheet, 'INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e')
  }

  drawBlock(sheet, 'SERVIÇO PRESTADO', [
    [
      {
        label: 'Código de Tributação Nacional/Municipal',
        value: joined(' / ', [formatServiceCode(read(service, 'cTribNac')), read(service, 'cTribMun')]),
      },
      { label: 'Código da NBS', value: formatNbs(read(service, 'cNBS')) },
      {
        label: 'Local da Prestação / Sigla UF / País',
        value: joined(' / ', [read(nfseHead, 'xLocPrestacao'), read(service, 'cPaisPrestacao')]),
      },
    ],
  ])
  sheet.top -= 0.01
  drawParagraph(
    sheet,
    'Descrição do Código de Tributação Nacional/Municipal',
    [read(nfseHead, 'xTribNac'), read(nfseHead, 'xTribMun')].filter(Boolean).join(' / '),
    2
  )
  drawParagraph(sheet, 'Descrição do Serviço', read(service, 'xDescServ'), 8)
  rule(sheet, sheet.top)

  drawBlock(sheet, 'TRIBUTAÇÃO MUNICIPAL (ISSQN)', [
    [
      { label: 'Tipo de Tributação do ISSQN', value: ISSQN_TAXATION[read(municipalTax, 'tribISSQN')] ?? '' },
      {
        label: 'Município / Sigla UF / País de Incidência do ISSQN',
        value: read(nfseHead, 'xLocIncid') || read(municipalTax, 'cPaisResult'),
        span: 2,
      },
    ],
    [
      { label: 'BC ISSQN', value: formatMoney(read(nfseValues, 'vBC')) },
      { label: 'Alíquota Aplicada', value: formatPercent(read(nfseValues, 'pAliqAplic')) },
      { label: 'Retenção do ISSQN', value: ISSQN_RETENTION[read(municipalTax, 'tpRetISSQN')] ?? '' },
      { label: 'ISSQN Apurado', value: formatMoney(read(nfseValues, 'vISSQN')) },
    ],
    [
      {
        label: 'Regime Especial / Imunidade',
        value: [SPECIAL_REGIME[read(provider, 'regEspTrib')] ?? '', read(municipalTax, 'tpImunidade')]
          .filter(Boolean)
          .join(' / '),
      },
      {
        label: 'Suspensão / Processo',
        value: joined(' / ', [read(municipalTax, 'tpSusp'), read(municipalTax, 'nProcesso')]),
      },
      {
        label: 'Benefício / Cálculo do Benefício',
        value: joined(' / ', [read(municipalTax, 'nBM'), formatMoney(read(nfseValues, 'vCalcBM'))]),
      },
      {
        label: 'Deduções / Desconto Incondicionado',
        value: joined(' / ', [formatMoney(read(nfseValues, 'vCalcDR')), formatMoney(read(dpsValues, 'vDescIncond'))]),
      },
    ],
  ])

  // NT 008, note 6: printed only for competences up to the end of 2026.
  if (read(dps, 'dCompet').slice(0, 4) <= '2026') {
    drawBlock(sheet, 'TRIBUTAÇÃO FEDERAL (EXCETO CBS)', [
      [
        { label: 'IRRF', value: formatMoney(read(federalTax, 'vRetIRRF')) },
        { label: 'Contribuição Previdenciária - Retida', value: formatMoney(read(federalTax, 'vRetCP')) },
        { label: 'Contribuições Sociais - Retidas', value: formatMoney(read(federalTax, 'vRetCSLL')) },
      ],
      [
        { label: 'PIS - Débito Apuração Própria', value: formatMoney(read(federalTax, 'vPis')) },
        { label: 'COFINS - Débito Apuração Própria', value: formatMoney(read(federalTax, 'vCofins')) },
        { label: 'Descrição Contrib. Sociais - Retidas', value: read(federalTax, 'tpRetPisCofins'), span: 2 },
      ],
    ])
  }

  const stateTaxes = xmlSection(nfseTaxes, 'uf')
  const cityTaxes = xmlSection(nfseTaxes, 'mun')
  const federalContribution = xmlSection(nfseTaxes, 'fed')
  const taxTotals = xmlSection(nfseTaxes, 'totCIBS')
  const ibsTotal = read(xmlSection(taxTotals, 'gIBS'), 'vIBSTot')
  const cbsTotal = read(xmlSection(taxTotals, 'gCBS'), 'vCBS')

  drawBlock(sheet, 'TRIBUTAÇÃO IBS/CBS', [
    [
      {
        label: 'CST / cClassTrib',
        value: joined(' / ', [read(declaredTaxes, 'CST'), read(declaredTaxes, 'cClassTrib')]),
      },
      {
        label: 'Indicador de Operação / Código IBGE Incidência / Município Incidência / Sigla UF',
        value: joined(' / ', [
          read(declaredTaxes, 'cIndOp'),
          read(nfseTaxes, 'cLocalidadeIncid'),
          read(nfseTaxes, 'xLocalidadeIncid'),
        ]),
        span: 3,
      },
    ],
    [
      {
        label: 'Exclusões e Reduções da Base de Cálculo',
        value: formatMoney(read(xmlSection(nfseTaxes, 'valores'), 'vCalcReeRepRes') || (nfseTaxes ? '0' : '')),
      },
      { label: 'Base de Cálculo Após Exclusões e Reduções', value: formatMoney(read(nfseTaxes, 'vBC')) },
      {
        label: 'Red. Alíquota IBS / Red. Alíquota CBS',
        value: joined(' / ', [
          formatPercent(read(stateTaxes, 'pRedAliqUF')),
          formatPercent(read(federalContribution, 'pRedAliqCBS')),
        ]),
      },
      {
        label: 'Alíquota - IBS UF / IBS Mun',
        value: joined(' / ', [formatPercent(read(stateTaxes, 'pIBSUF')), formatPercent(read(cityTaxes, 'pIBSMun'))]),
      },
    ],
    [
      { label: 'Alíq. Efetiva Municipal - IBS', value: formatPercent(read(cityTaxes, 'pAliqEfetMun')) },
      { label: 'Valor Apurado Municipal - IBS', value: formatMoney(read(taxTotals, 'vIBSMun')) },
      { label: 'Alíq. Efetiva Estadual - IBS', value: formatPercent(read(stateTaxes, 'pAliqEfetUF')) },
      { label: 'Valor Apurado Estadual - IBS', value: formatMoney(read(taxTotals, 'vIBSUF')) },
    ],
    [
      { label: 'Valor Total Apurado - IBS', value: formatMoney(ibsTotal) },
      { label: 'Alíquota - CBS', value: formatPercent(read(federalContribution, 'pCBS')) },
      { label: 'Alíquota Efetiva - CBS', value: formatPercent(read(federalContribution, 'pAliqEfetCBS')) },
      { label: 'Valor Total Apurado - CBS', value: formatMoney(cbsTotal) },
    ],
  ])

  const netValue = read(nfseValues, 'vLiq')
  const ibsCbsTotal = ibsTotal || cbsTotal ? (Number(ibsTotal || 0) + Number(cbsTotal || 0)).toFixed(2) : ''

  drawBlock(sheet, 'VALOR TOTAL DA NFS-e', [
    [
      { label: 'Valor da Operação / Serviço', value: formatMoney(read(dpsValues, 'vServ')) },
      { label: 'Desconto Incondicionado', value: formatMoney(read(dpsValues, 'vDescIncond')) },
      { label: 'Desconto Condicionado', value: formatMoney(read(dpsValues, 'vDescCond')) },
    ],
    [
      { label: 'Total das Retenções (ISSQN / Federais)', value: formatMoney(read(nfseValues, 'vTotalRet')) },
      { label: 'VALOR LÍQUIDO DA NFS-e', value: formatMoney(netValue) },
      { label: 'Total do IBS/CBS', value: formatMoney(ibsCbsTotal) },
      {
        label: 'VALOR LÍQUIDO DA NFS-e + IBS/CBS',
        value: formatMoney(read(taxTotals, 'vTotNF') || netValue),
        isShaded: true,
      },
    ],
  ])

  const replacedKey = read(xmlSection(dps, 'subst'), 'chSubstda')
  const approximateTaxes = [
    ['Federais', 'Fed'],
    ['Estaduais', 'Est'],
    ['Municipais', 'Mun'],
  ]
    .map(([name, suffix]) => {
      const amount = read(totalTax, `vTotTrib${suffix}`)
      const rate = read(totalTax, `pTotTrib${suffix}`)

      return `${name}: ${amount ? formatMoney(amount) : rate ? formatPercent(rate) : '-'};`
    })
    .join(' ')
  const complements = [
    read(service, 'xInfComp') && `Inf. Cont.: ${read(service, 'xInfComp')}`,
    replacedKey && `NFS-e Subst.: ${replacedKey}`,
    read(nfseHead, 'xOutInf') && `Inf. A. T. Mun.: ${read(nfseHead, 'xOutInf')}`,
  ]
    .filter(Boolean)
    .join(' | ')

  drawParagraph(
    sheet,
    'INFORMAÇÕES COMPLEMENTARES',
    complements,
    Math.max(1, Math.floor((STUB_TOP_CM - sheet.top - 1) / 0.3))
  )
  write(
    sheet,
    `Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012: ${approximateTaxes}`,
    BODY.left + 0.05,
    sheet.top,
    7,
    sheet.regular
  )

  sheet.top = STUB_TOP_CM
  rule(sheet, sheet.top)
  drawCells(
    sheet,
    [
      { label: 'DATA CIENTIFICAÇÃO:', value: ' ' },
      { label: 'IDENTIFICAÇÃO E ASSINATURA', value: ' ' },
      { label: 'Nº NFS-e / CHAVE NFS-e', value: joined(' / ', [read(nfseHead, 'nNFSe'), accessKey]), span: 2 },
    ],
    0,
    IDENTIFICATION_ROW_CM
  )

  sheet.page.drawRectangle({
    x: points(BODY.left),
    y: points(PAGE_CM.height - BODY.bottom),
    width: points(BODY.width),
    height: points(BODY.bottom - BODY.top),
    borderColor: BLACK,
    borderWidth: 1,
  })

  return pdf.save()
}

export { renderDanfse }
