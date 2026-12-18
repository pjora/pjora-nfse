import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream } from 'pdf-lib'
import { describe, expect, it } from 'vitest'

import { renderDanfse } from './renderDanfse.ts'

const exportXml = readFileSync(join(import.meta.dirname, '..', '..', '..', 'fixtures', 'nfse-export.xml'), 'utf8')

/** The text runs the page draws, in drawing order: Helvetica writes each one as a WinAnsi hex string. */
const printedLines = async (pdf: Uint8Array): Promise<string[]> => {
  const [page] = (await PDFDocument.load(pdf)).getPages()
  const contents = page?.node.Contents()
  const streams = contents instanceof PDFArray ? contents.asArray() : [contents]
  const operators = streams
    .map((stream) => page?.node.context.lookup(stream))
    .filter((stream) => stream instanceof PDFRawStream)
    .map((stream) => Buffer.from(decodePDFRawStream(stream).decode()).toString('latin1'))
    .join('\n')

  return [...operators.matchAll(/<([0-9A-F]*)> Tj/g)].map(([, hex = '']) => Buffer.from(hex, 'hex').toString('latin1'))
}

describe('renderDanfse', () => {
  it('prints the DANFSe v2.0 blocks of NT 008 from the authorized XML', async () => {
    const pdf = await renderDanfse(exportXml)
    const lines = await printedLines(pdf)

    expect((await PDFDocument.load(pdf)).getPageCount()).toBe(1)
    expect(lines).toEqual(
      expect.arrayContaining([
        'DANFSe v2.0',
        'Documento Auxiliar da NFS-e',
        'NFS-e SEM VALIDADE JURÍDICA',
        '33045572212345678000195000000000004226111234567897',
        'PRESTADOR / FORNECEDOR',
        '12.345.678/0001-95',
        'Optante - Microempresa ou Empresa de Pequeno Porte (ME/EPP)',
        'TOMADOR / ADQUIRENTE',
        'SE556677889901',
        '41756 (ext)',
        'O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO',
        'INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e',
        '01.01.01 / 002',
        '1.1502.20.00',
        'Exportação de Serviço',
        'TRIBUTAÇÃO FEDERAL (EXCETO CBS)',
        '000 / 000001',
        '0,10 %',
        '0,90 %',
        'R$ 17.088,33',
        'Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012: Federais: -; Estaduais: -; Municipais: -;',
      ])
    )
  })

  it('prints a dash where the XML has no value and nothing it does not carry', async () => {
    const lines = await printedLines(await renderDanfse(exportXml))

    expect(lines.filter((line) => line === '-').length).toBeGreaterThan(10)
    expect(lines.join(' ')).not.toMatch(/Lei Complementar 116|PJora/)
  })

  it('drops the federal block from 2027 competences on', async () => {
    const lines = await printedLines(
      await renderDanfse(exportXml.replace('<dCompet>2026-11-16', '<dCompet>2027-01-04'))
    )

    expect(lines).not.toContain('TRIBUTAÇÃO FEDERAL (EXCETO CBS)')
  })
})
