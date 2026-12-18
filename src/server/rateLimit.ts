import type { Context, MiddlewareHandler } from 'hono'

interface Window {
  count: number
  resetsAt: number
}

/** Fixed window per client. shortcut: lives in one process; move it to a shared store if the service scales out. */
const rateLimit = (options: {
  limit: number
  windowMs: number
  clientOf: (context: Context) => string
  now?: () => number
}): MiddlewareHandler => {
  const windows = new Map<string, Window>()
  const now = options.now ?? Date.now

  return async (context, next) => {
    const at = now()

    for (const [client, window] of windows) if (window.resetsAt <= at) windows.delete(client)

    const client = options.clientOf(context)
    const window = windows.get(client) ?? { count: 0, resetsAt: at + options.windowMs }

    windows.set(client, { ...window, count: window.count + 1 })

    if (window.count >= options.limit) {
      context.header('retry-after', String(Math.ceil((window.resetsAt - at) / 1000)))

      return context.json({ reason: 'tooManyRequests' }, 429)
    }

    await next()
  }
}

export { rateLimit }
