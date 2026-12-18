import type { Context } from 'hono'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { secureHeaders } from 'hono/secure-headers'

import {
  type A1Certificate,
  CertificateRejectedError,
  type CertificateRejection,
  readA1Certificate,
} from '../engine/certificate/a1Certificate.ts'
import type { Environment } from '../engine/domain/Dps.ts'
import { issueNfse, type IssueOutcome, type NotaRequest } from '../engine/issue/issueNfse.ts'
import { publicLookupUrl, type SefinGateway } from '../engine/sefin/SefinGateway.ts'
import municipalitiesByState from './municipalities.json' with { type: 'json' }
import { type NotaInput, notaSchema } from './notaSchema.ts'
import { rateLimit } from './rateLimit.ts'

/** A1 files are a few KB; anything bigger is not a certificate. */
const MAX_CERTIFICATE_BYTES = 64 * 1024
const MAX_BODY_BYTES = 128 * 1024
const MAX_PASSWORD_LENGTH = 256

interface AppOptions {
  environment: Environment
  gatewayFor: (environment: Environment, certificate: A1Certificate) => SefinGateway
  clientOf: (context: Context) => string
  now?: () => Date
  rateLimitPerWindow?: number
}

type CertificateUpload = { certificate: A1Certificate; nota: unknown } | { rejection: CertificateRejection }

const contentSecurityPolicy = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  styleSrc: ["'self'"],
  imgSrc: ["'self'", 'data:'],
  fontSrc: ["'self'"],
  connectSrc: ["'self'"],
  objectSrc: ["'none'"],
  baseUri: ["'none'"],
  formAction: ["'self'"],
  frameAncestors: ["'none'"],
}

/** Reads the certificate and its password from a multipart body, in memory only. */
const readCertificateUpload = async (context: Context): Promise<CertificateUpload> => {
  const body = await context.req.parseBody()
  const file = body.certificate
  const password = body.password

  if (!(file instanceof File) || file.size === 0 || file.size > MAX_CERTIFICATE_BYTES) {
    return { rejection: 'invalidFile' }
  }
  if (typeof password !== 'string' || password.length > MAX_PASSWORD_LENGTH) return { rejection: 'wrongPassword' }

  try {
    const certificate = readA1Certificate(Buffer.from(await file.arrayBuffer()), password)

    return { certificate, nota: typeof body.nota === 'string' ? body.nota : undefined }
  } catch (error) {
    if (error instanceof CertificateRejectedError) return { rejection: error.reason }

    throw error
  }
}

const parsedNotaJson = (nota: unknown): unknown => {
  if (typeof nota !== 'string') return undefined

  try {
    return JSON.parse(nota)
  } catch {
    return undefined
  }
}

const notaRequestOf = (nota: NotaInput, certificate: A1Certificate, environment: Environment): NotaRequest => ({
  environment,
  issuer: {
    cnpj: certificate.cnpj,
    cityCode: nota.cityCode,
    municipalRegistration: nota.municipalRegistration,
    regime:
      nota.regime === 'meEpp' && nota.simplesTaxPercent
        ? { kind: 'meEpp', simplesTaxPercent: nota.simplesTaxPercent }
        : { kind: 'mei' },
  },
  taker: nota.taker,
  serviceCode: nota.serviceCode,
  description: nota.description,
  valueCents: nota.valueCents,
  competence: nota.competence,
  dpsNumber: nota.dpsNumber,
})

const issueAnswerOf = (outcome: IssueOutcome) => {
  if (outcome.status !== 'issued') return outcome

  const { danfse, ...issued } = outcome

  return {
    ...issued,
    publicLookupUrl: publicLookupUrl(outcome.accessKey),
    danfseBase64: danfse ? Buffer.from(danfse).toString('base64') : undefined,
  }
}

const createApp = (options: AppOptions): Hono => {
  const app = new Hono()
  const now = options.now ?? (() => new Date())

  app.use(
    secureHeaders({
      contentSecurityPolicy,
      strictTransportSecurity: 'max-age=63072000; includeSubDomains',
      referrerPolicy: 'no-referrer',
      permissionsPolicy: { camera: [], microphone: [], geolocation: [] },
    })
  )

  app.use('/api/*', async (context, next) => {
    await next()
    if (!context.res.headers.has('cache-control')) context.header('cache-control', 'no-store')
  })

  app.post(
    '/api/*',
    rateLimit({ limit: options.rateLimitPerWindow ?? 30, windowMs: 10 * 60_000, clientOf: options.clientOf }),
    bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (context) => context.json({ reason: 'tooLarge' }, 413) })
  )

  app.post('/api/certificate', async (context) => {
    const upload = await readCertificateUpload(context)
    if ('rejection' in upload) return context.json({ reason: upload.rejection }, 422)

    const { certificate } = upload

    return context.json({
      cnpj: certificate.cnpj,
      companyName: certificate.companyName,
      validUntil: certificate.validUntil.toISOString(),
    })
  })

  app.post('/api/nfse', async (context) => {
    const upload = await readCertificateUpload(context)
    if ('rejection' in upload) return context.json({ reason: upload.rejection }, 422)

    const parsed = notaSchema.safeParse(parsedNotaJson(upload.nota))
    if (!parsed.success) {
      const issues = parsed.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }))

      return context.json({ reason: 'invalidNota', issues }, 422)
    }

    const outcome = await issueNfse(notaRequestOf(parsed.data, upload.certificate, options.environment), {
      certificate: upload.certificate,
      gateway: options.gatewayFor(options.environment, upload.certificate),
      now,
    })

    return context.json(issueAnswerOf(outcome))
  })

  app.get('/api/municipalities/:state', (context) => {
    const cities = municipalitiesByState[context.req.param('state') as keyof typeof municipalitiesByState]
    if (!cities) return context.json({ reason: 'unknownState' }, 404)

    context.header('cache-control', 'public, max-age=86400')

    return context.json(cities.map(([code, name]) => ({ code, name })))
  })

  app.onError((error, context) => {
    process.stderr.write(`request failed: ${error.name}\n`)

    return context.json({ reason: 'unexpected' }, 500)
  })

  return app
}

export { type AppOptions, createApp }
