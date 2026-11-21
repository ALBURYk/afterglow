// Runs /api/*.ts Vercel handlers inside the Vite dev server, so `npm run dev` works without `vercel dev`.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

type Handler = (req: unknown, res: unknown) => unknown

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const raw = Buffer.concat(chunks).toString('utf8')
  if (!raw) return undefined
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

export function devApi(): Plugin {
  return {
    name: 'afterglow-dev-api',
    configureServer(server) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next) => {
        const url = new URL(req.url ?? '/', 'http://localhost')
        const m = /^\/api\/([a-z0-9-]+)$/i.exec(url.pathname)
        if (!m) return next()
        try {
          const mod = (await server.ssrLoadModule(`/api/${m[1]}.ts`)) as { default: Handler }
          const vreq = Object.assign(req, {
            query: Object.fromEntries(url.searchParams),
            body: await readBody(req),
          })
          const vres = Object.assign(res, {
            status(code: number) {
              res.statusCode = code
              return vres
            },
            json(data: unknown) {
              res.setHeader('content-type', 'application/json; charset=utf-8')
              res.end(JSON.stringify(data))
              return vres
            },
            send(data: unknown) {
              res.end(data as Buffer | string)
              return vres
            },
          })
          await mod.default(vreq, vres)
        } catch (e) {
          console.warn(`dev api /api/${m[1]} failed`, (e as Error).message)
          if (!res.headersSent) {
            res.statusCode = 500
            res.end(JSON.stringify({ error: 'dev api failed' }))
          }
        }
      })
    },
  }
}
