import { z } from 'zod'

import { isValidCnpj, isValidCpf } from '../engine/domain/taxId.ts'
import municipalitiesByState from './municipalities.json' with { type: 'json' }

const knownCityCodes = new Set(Object.values(municipalitiesByState).flatMap((cities) => cities.map(([code]) => code)))

/** vServ is TSDec15V2 (Anexo I): at most 13 integer digits and 2 decimals. */
const MAX_VALUE_CENTS = 999_999_999_999_999

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => value || undefined)

/** pTotTribSN is TSDec2V2: "6", "6,5" or "6.50" become "6.50". */
const simplesTaxPercentSchema = z
  .string()
  .trim()
  .regex(/^\d{1,2}([.,]\d{1,2})?$/, 'informe a alíquota com até duas casas, como 6,00')
  .transform((value) => {
    const [integer = '0', decimals = ''] = value.split(/[.,]/)

    return `${Number(integer)}.${decimals.padEnd(2, '0')}`
  })
  .refine((value) => value !== '0.00', 'a alíquota precisa ser maior que zero')

const takerSchema = z.object({
  taxId: z
    .string()
    .trim()
    .refine((value) => isValidCpf(value) || isValidCnpj(value), 'CPF ou CNPJ inválido'),
  name: z.string().trim().min(1, 'informe o nome do tomador').max(300),
  email: z
    .email('e-mail inválido')
    .max(80)
    .optional()
    .or(z.literal('').transform(() => undefined)),
})

const notaSchema = z
  .object({
    regime: z.enum(['mei', 'meEpp']),
    simplesTaxPercent: simplesTaxPercentSchema.optional(),
    cityCode: z.string().refine((code) => knownCityCodes.has(code), 'escolha o município da lista'),
    municipalRegistration: optionalText(15),
    taker: takerSchema,
    serviceCode: z.string().regex(/^\d{6}$/, 'o código de tributação nacional tem 6 dígitos'),
    description: z.string().trim().min(1, 'descreva o serviço').max(2000),
    competence: z.iso.date('informe a data da competência'),
    valueCents: z.number().int().positive('informe o valor do serviço').max(MAX_VALUE_CENTS),
    dpsNumber: z.number().int().positive().max(999_999_999_999_999).optional(),
  })
  .refine((nota) => nota.regime === 'mei' || nota.simplesTaxPercent, {
    message: 'informe a alíquota do Simples',
    path: ['simplesTaxPercent'],
  })

type NotaInput = z.infer<typeof notaSchema>

export { type NotaInput, notaSchema }
