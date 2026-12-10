// Resolve hook for scripts/test/register.mjs: "@/x" → <repo>/x, and "./x" without an extension → x.ts, x.tsx or x/index.ts
import { existsSync, readFileSync, statSync } from 'node:fs'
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

// .tsx (components): node strips types but can't compile JSX, so TypeScript's own transpiler does it
// (react-jsx, as Next does). Lets render tests import components with renderToStaticMarkup.
export async function load(url, context, nextLoad) {
  if (!url.startsWith('file:') || !url.endsWith('.tsx')) return nextLoad(url, context)
  const { default: ts } = await import('typescript')
  const fileName = fileURLToPath(url)
  const { outputText } = ts.transpileModule(readFileSync(fileName, 'utf8'), {
    fileName,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  })
  return { format: 'module', source: outputText, shortCircuit: true }
}
