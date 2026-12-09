/**
 * The warranty's 24 months now count from the date the project is completed, not from the date the
 * original agreement was signed and dated (Rick, Dec 9, 2026). The wording lives only in Sanity, in the
 * shared "Warranty terms" document: the first "What's covered" paragraph and the "24 months" stat card.
 * This script rewrites exactly those two old sentences (published and draft); anything else is left alone,
 * and any other text that still says "signed and dated" / "original agreement" is reported, not changed.
 *
 *   node --env-file=.env.local scripts/backup-sanity.ts
 *   node --env-file=.env.local scripts/migrate-warranty-start.ts --dry-run
 *   node --env-file=.env.local scripts/migrate-warranty-start.ts
 *
 * A re-run changes nothing (the old sentences are gone).
 */
import { pathToFileURL } from 'node:url'

import { createClient } from '@sanity/client'

import { SafeWrite } from './lib/safe-write.ts'

const DRY_RUN = process.argv.includes('--dry-run')

/** Old sentence → new sentence (the ** keeps "2 years, or 24 months" bold, as today) */
export const REWRITES: Record<string, string> = {
  'Our warranty is for a period of **2 years, or 24 months**, from the date that the original agreement was signed and dated.':
    'The warranty offered at Painter1 is for a period of **2 years, or 24 months**, from the date the project is completed.',
  'From the date your original agreement was signed and dated.': 'From the date the project is completed.',
}

export const OLD_MEANING = /signed and dated|original agreement|agreement was signed/i

export type TermsDoc = { covered?: string[]; stats?: { _key: string; title?: string; body?: string }[] }

/** Patch paths → new text for every old sentence in the document */
export function warrantyStartPatch(doc: TermsDoc): Record<string, string> {
  const set: Record<string, string> = {}
  doc.covered?.forEach((text, i) => {
    if (REWRITES[text]) set[`covered[${i}]`] = REWRITES[text]
  })
  for (const stat of doc.stats ?? []) if (stat.body && REWRITES[stat.body]) set[`stats[_key=="${stat._key}"].body`] = REWRITES[stat.body]
  return set
}

/** Text that still carries the old meaning after the patch (needs a person to rewrite it) */
export function leftovers(doc: TermsDoc, set: Record<string, string>): string[] {
  const found: string[] = []
  doc.covered?.forEach((text, i) => {
    if (!set[`covered[${i}]`] && OLD_MEANING.test(text)) found.push(`covered[${i}]`)
  })
  for (const stat of doc.stats ?? []) {
    const path = `stats[_key=="${stat._key}"].body`
    if (!set[path] && OLD_MEANING.test(stat.body ?? '')) found.push(path)
  }
  return found
}

function env(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name} (run with --env-file=.env.local)`)
  return value
}

type Doc = TermsDoc & { _id: string; _rev: string }

async function main() {
  const token = DRY_RUN ? process.env.SANITY_API_WRITE_TOKEN || process.env.SANITY_API_READ_TOKEN : env('SANITY_API_WRITE_TOKEN')
  const client = createClient({ projectId: env('NEXT_PUBLIC_SANITY_PROJECT_ID'), dataset: env('NEXT_PUBLIC_SANITY_DATASET'), apiVersion: '2025-01-01', token, useCdn: false, perspective: 'raw' })
  const docs = await client.fetch<Doc[]>(`*[_id in ["warranty-terms", "drafts.warranty-terms"]]{_id, _rev, covered, stats}`)
  console.log(`${DRY_RUN ? 'DRY RUN — nothing will be written' : 'APPLYING CHANGES'}  (dataset "${process.env.NEXT_PUBLIC_SANITY_DATASET}")\n`)

  const guard = new SafeWrite('migrate-warranty-start')
  const tx = client.transaction()
  for (const doc of docs) {
    const set = warrantyStartPatch(doc)
    console.log(`${doc._id}: ${Object.keys(set).length} sentence(s) to rewrite`)
    for (const [path, next] of Object.entries(set)) console.log(`  ${path}\n    before: ${JSON.stringify(Object.keys(REWRITES).find((old) => REWRITES[old] === next))}\n    after:  ${JSON.stringify(next)}`)
    for (const path of leftovers(doc, set)) console.log(`  STILL OLD (not changed, rewrite by hand): ${path}`)
    const expect = Object.fromEntries(Object.entries(set).map(([path, next]) => [path, { value: Object.keys(REWRITES).find((old) => REWRITES[old] === next) }]))
    const planned = guard.plan(doc._id, doc, { set, expect })
    if (planned.any) tx.patch(doc._id, (p) => p.ifRevisionId(doc._rev).set(planned.set))
  }
  guard.report()
  if (DRY_RUN || !guard.changes.length) {
    console.log(DRY_RUN ? '\nDry run complete. No changes written.' : '\nNothing to do.')
    return
  }
  await guard.confirm(DRY_RUN)
  const result = await tx.commit({ visibility: 'sync' })
  console.log(`\nCommitted transaction ${result.transactionId}.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
