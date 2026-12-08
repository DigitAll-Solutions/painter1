// Where a path is redirected by a list of Next.js redirects (first matching rule, like Next.js), using Next's
// own path matcher. Used by legacy-redirects.test.ts and the launch readiness report.
import { createRequire } from 'node:module'

type Rule = { source: string; destination: string; permanent: boolean }

const { pathToRegexp } = createRequire(import.meta.url)('next/dist/compiled/path-to-regexp') as {
  pathToRegexp: (path: string, keys: { name: string | number }[], options: object) => RegExp
}

export function resolveRedirect(path: string, rules: readonly Rule[]): { status: 307 | 308; to: string } | undefined {
  for (const rule of rules) {
    const keys: { name: string | number }[] = []
    // Next.js matches custom routes with these options (strict, case-insensitive, '/' delimiter)
    const match = pathToRegexp(rule.source, keys, { strict: true, sensitive: false, delimiter: '/' }).exec(path)
    if (!match) continue
    const params = Object.fromEntries(keys.map((key, i) => [key.name, match[i + 1]]))
    return { status: rule.permanent ? 308 : 307, to: rule.destination.replace(/:(\w+)\*?/g, (_, name: string) => params[name] ?? '') }
  }
  return undefined
}
