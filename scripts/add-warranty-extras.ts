/**
 * Sets a location's "Local warranty extras" (Location → Warranty) on its PUBLISHED document. Nothing
 * else changes, and no draft is created. Dry run unless --apply is given.
 *
 *   node --env-file=.env.local scripts/backup-sanity.ts
 *   node --env-file=.env.local scripts/add-warranty-extras.ts --slug=columbus
 *   node --env-file=.env.local scripts/add-warranty-extras.ts --slug=columbus --apply
 *
 * The extras for each slug are in EXTRAS below (approved wording only). A location that already has
 * extras is left alone (reported as KEPT) unless --force is given. Re-running changes nothing.
 */
import { pathToFileURL } from 'node:url'

import { createClient } from '@sanity/client'

import { SafeWrite } from './lib/safe-write.ts'

const APPLY = process.argv.includes('--apply')
const SLUG = process.argv.find((a) => a.startsWith('--slug='))?.slice(7).trim()

export type Extra = { _key: string; _type: 'warrantyExtra'; title: string; body: string }

/** Approved extras per location slug (Rick, Dec 9, 2026) */
export const EXTRAS: Record<string, Extra[]> = {
  columbus: [
    {
      _key: 'touchup',
      _type: 'warrantyExtra',
      title: 'Columbus touch-up program',
      body: 'Two one-hour touch-up appointments per calendar year during the warranty period, in areas we painted. Covers smudges, nicks and abrasions, using your leftover paint from the project. Does not cover holes, water damage or settling cracks.',
    },
  ],
}

/** The same limits as the Studio (sanity/schemas/location.ts): at most 6; title ≤ 60, body ≤ 400, both required */
export function validExtras(extras: Extra[]): string[] {
  const problems: string[] = []
  if (extras.length > 6) problems.push(`${extras.length} extras (max 6)`)
  for (const extra of extras) {
    if (!extra.title.trim() || extra.title.length > 60) problems.push(`title "${extra.title}" must be 1–60 characters (${extra.title.length})`)
    if (!extra.body.trim() || extra.body.length > 400) problems.push(`body of "${extra.title}" must be 1–400 characters (${extra.body.length})`)
  }
  if (new Set(extras.map((extra) => extra._key)).size !== extras.length) problems.push('duplicate _key')
  return problems
}

function env(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name} (run with --env-file=.env.local)`)
  return value
}

async function main() {
  if (!SLUG) throw new Error(`--slug=<slug> is required (prepared: ${Object.keys(EXTRAS).join(', ')})`)
  const extras = EXTRAS[SLUG]
  if (!extras) throw new Error(`No extras prepared for "${SLUG}" (prepared: ${Object.keys(EXTRAS).join(', ')})`)
  const problems = validExtras(extras)
  if (problems.length) throw new Error(`Extras for "${SLUG}" break the Studio limits: ${problems.join('; ')}`)

  const token = APPLY ? env('SANITY_API_WRITE_TOKEN') : process.env.SANITY_API_WRITE_TOKEN || process.env.SANITY_API_READ_TOKEN
  const client = createClient({ projectId: env('NEXT_PUBLIC_SANITY_PROJECT_ID'), dataset: env('NEXT_PUBLIC_SANITY_DATASET'), apiVersion: '2025-01-01', token, useCdn: false, perspective: 'raw' })
  const docs = await client.fetch<{ _id: string; _rev: string; name?: string; warrantyExtras?: unknown }[]>(
    `*[_type == "location" && slug.current == $slug]{_id, _rev, name, warrantyExtras}`,
    { slug: SLUG },
  )
  const doc = docs.find((d) => !d._id.startsWith('drafts.'))
  if (!doc) throw new Error(`No published location with slug "${SLUG}"`)
  const draft = docs.find((d) => d._id.startsWith('drafts.'))

  console.log(`${APPLY ? 'APPLYING CHANGES' : 'DRY RUN — nothing will be written (pass --apply to write)'}  (dataset "${process.env.NEXT_PUBLIC_SANITY_DATASET}")\n`)
  console.log(`${SLUG}: ${doc._id} (published), "${doc.name}"`)
  if (draft) console.log(`  note: ${draft._id} exists and is not changed; publishing that draft later would replace these extras with the draft's`)
  console.log(`  before: ${JSON.stringify(doc.warrantyExtras ?? null)}`)
  console.log(`  after:  ${JSON.stringify(extras, null, 2).replace(/\n/g, '\n          ')}`)

  const guard = new SafeWrite('add-warranty-extras')
  const { set, any } = guard.plan(doc._id, doc, { set: { warrantyExtras: extras } })
  guard.report()
  if (!APPLY || !any) {
    console.log(APPLY ? '\nNothing to do.' : '\nDry run complete. No changes written.')
    return
  }
  await guard.confirm(!APPLY)
  const result = await client.patch(doc._id).ifRevisionId(doc._rev).set(set).commit({ visibility: 'sync' })
  console.log(`\nCommitted: ${result._id} rev ${result._rev}`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
