import { serve } from '@hono/node-server'
import { getConnInfo } from '@hono/node-server/conninfo'
import { serveStatic } from '@hono/node-server/serve-static'
import type { Context } from 'hono'

import type { Environment } from '../engine/domain/Dps.ts'
import { createHttpsSefinGateway } from '../engine/sefin/httpsSefinGateway.ts'
import { createApp } from './app.ts'

const ENVIRONMENTS: Record<string, Environment> = { production: 'production', restricted: 'restricted' }

const isProduction = process.env.NODE_ENV === 'production'

/** Production must say which Sefin it talks to; development defaults to produção restrita, where notas are void. */
const sefinEnvironment = (): Environment => {
  const configured = ENVIRONMENTS[process.env.NFSE_ENVIRONMENT ?? '']
  if (configured) return configured
  if (isProduction) throw new Error('Set NFSE_ENVIRONMENT to "production" or "restricted".')

  return 'restricted'
}

/** Behind a proxy (TRUST_PROXY=true) the client is the first address the proxy forwarded. */
const clientOf = (context: Context): string => {
  const forwarded = context.req.header('x-forwarded-for')?.split(',')[0]?.trim()
  if (process.env.TRUST_PROXY === 'true' && forwarded) return forwarded

  return getConnInfo(context).remote.address ?? 'unknown'
}

const app = createApp({ environment: sefinEnvironment(), gatewayFor: createHttpsSefinGateway, clientOf })

app.get('/emitir', (context) => context.redirect('/emitir/', 301))

app.use(
  '/*',
  serveStatic({
    root: './dist',
    onFound: (path, context) => {
      if (path.includes('/assets/')) context.header('cache-control', 'public, max-age=31536000, immutable')
    },
  })
)

app.notFound((context) => context.text('Página não encontrada.', 404))

const port = Number(process.env.PORT ?? 3000)

serve({ fetch: app.fetch, port }, () => process.stdout.write(`pjora-nfse listening on ${port}\n`))
