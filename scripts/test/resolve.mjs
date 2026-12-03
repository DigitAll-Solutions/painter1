// Resolve hook for scripts/test/register.mjs: "@/x" → <repo>/x, and "./x" without an extension → x.ts, x.tsx or x/index.ts
import { existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../../', import.meta.url)
const isFile = (url) => existsSync(fileURLToPath(url)) && statSync(fileURLToPath(url)).isFile()

export async function resolve(specifier, context, nextResolve) {
  const relative = specifier.startsWith('./') || specifier.startsWith('../')
  const base = specifier.startsWith('@/') ? new URL(specifier.slice(2), root) : relative && context.parentURL?.startsWith('file:') ? new URL(specifier, context.parentURL) : null
  if (base) {
    for (const suffix of ['', '.ts', '.tsx', '/index.ts']) {
      const url = new URL(base.href + suffix)
      if (isFile(url)) return nextResolve(url.href, context)
    }
  }
  return nextResolve(specifier, context)
}
