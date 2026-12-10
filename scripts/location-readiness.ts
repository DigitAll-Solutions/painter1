/**
 * Launch readiness report (read only: no writes). What a location still needs before it can go live: the
 * Studio checklist's required items, lead recipients, GTM, phone, city/state, photos, leftover sample content
 * (Knoxville's images, "Knoxville"/"Keith" outside Knoxville, placeholders), unpublished drafts, and old
 * WordPress URLs without a page or redirect (from the saved pages in docs/reference/live-site, gitignored:
 * without them that check is skipped).
 *
 *   node --import ./scripts/test/register.mjs --env-file=.env.local scripts/location-readiness.ts --slug=columbus
 *   node --import ./scripts/test/register.mjs --env-file=.env.local scripts/location-readiness.ts --all
 *
 * No personal data in the output: fields are named, their text is never printed (phone: present or not;
 * lead recipients: a count).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { createClient } from '@sanity/client'

import { assetRefs, oldPathsFromHtml, readiness, type Readiness } from '../lib/readiness.ts'

const ROOT = join(import.meta.dirname, '..')
const LIVE_SITE = join(ROOT, 'docs/reference/live-site')

type Doc = Record<string, unknown> & { _id: string; slug?: { current?: string } }

function env(name: string) {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name} (run with --env-file=.env.local)`)
  return value
}

/** Old WordPress paths of a location from the saved pages, or null when none are saved */
function oldPaths(slug: string): string[] | null {
  const file = join(LIVE_SITE, 'locations', `${slug}.html`)
  if (existsSync(file)) return oldPathsFromHtml(readFileSync(file, 'utf8'), slug)
  // Knoxville: its saved WordPress pages are docs/reference/live-site/<page>.md
  if (slug === 'knoxville' && existsSync(LIVE_SITE)) {
    // knoxville.md is the homepage; estimate-form.md is a note on the Fluent Forms, not a page
    const pages = readdirSync(LIVE_SITE).filter((name) => name.endsWith('.md') && !['knoxville.md', 'estimate-form.md'].includes(name))
    return ['/knoxville', ...pages.map((name) => `/knoxville/${name.replace(/\.md$/, '')}`)]
  }
  return null
}

const yesNo = (value: boolean) => (value ? 'yes' : 'NO')

function printOne(report: Readiness) {
  const f = report.facts
  console.log(`\n== ${report.slug}: ${report.pass ? 'PASS' : 'FAIL'} (${report.findings.filter((x) => x.level === 'fail').length} to fix, ${report.findings.filter((x) => x.level === 'warn').length} warnings)`)
  console.log(`   type ${f.type} · market name ${f.marketName} · address shown as ${f.addressDisplay} · ${f.cityState} · phone ${yesNo(f.phone)} · GTM ${f.gtmId} · lead recipients ${f.recipients ?? '?'}`)
  console.log(`   photos: hero ${yesNo(f.hero)} · owner ${yesNo(f.ownerPhoto)} · gallery ${f.gallery} · before/after pairs ${f.pairs} · old URLs ${f.oldUrls ?? 'no list'}`)
  console.log(`   info: local warranty extras ${f.warrantyExtras} (optional)`)
  for (const level of ['fail', 'warn'] as const) {
    const items = report.findings.filter((x) => x.level === level)
    if (!items.length) continue
    console.log(`   ${level === 'fail' ? 'FIX' : 'WARN'}:`)
    for (const item of items) console.log(`     - [${item.area}] ${item.field}: ${item.message}`)
  }
}

function printTable(reports: Readiness[]) {
  const rows = reports.map((r) => [
    r.slug,
    r.facts.type,
    r.pass ? 'PASS' : 'FAIL',
    String(r.findings.filter((x) => x.level === 'fail').length),
    String(r.findings.filter((x) => x.level === 'warn').length),
    String(r.facts.recipients ?? '?'),
    r.facts.gtmId === '-' ? 'NO' : 'yes',
    String(r.findings.filter((x) => x.area === 'Sample content').length),
    r.facts.draftFields.length ? String(r.facts.draftFields.length) : '-',
    r.facts.missingRedirects == null ? 'no list' : String(r.facts.missingRedirects),
    String(r.facts.warrantyExtras),
  ])
  const head = ['location', 'type', 'status', 'fix', 'warn', 'recipients', 'GTM', 'sample', 'draft fields', 'URLs w/o redirect', 'warranty extras']
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((row) => row[i].length)))
  const line = (cells: string[]) => cells.map((cell, i) => cell.padEnd(widths[i])).join('  ')
  console.log(line(head))
  console.log(widths.map((w) => '-'.repeat(w)).join('  '))
  for (const row of rows) console.log(line(row))
  console.log(`\n${reports.filter((r) => r.pass).length} of ${reports.length} pass. Details: --slug=<slug>`)
}

async function main() {
  const one = process.argv.find((a) => a.startsWith('--slug='))?.slice(7)
  const all = process.argv.includes('--all')
  if (!one && !all) throw new Error('Pass --slug=<slug> or --all')

  const client = createClient({
    projectId: env('NEXT_PUBLIC_SANITY_PROJECT_ID'),
    dataset: env('NEXT_PUBLIC_SANITY_DATASET'),
    apiVersion: '2025-01-01',
    token: process.env.SANITY_API_READ_TOKEN || env('SANITY_API_WRITE_TOKEN'),
    useCdn: false,
    perspective: 'raw',
  })
  const data = await client.fetch<{ locations: Doc[]; leads: { _id: string; n: number | null }[]; services: { _id: string; locationKey: string; slug: string }[] }>(`{
    "locations": *[_type == "location"],
    "leads": *[_id in path("leads.**")]{_id, "n": count(leadRecipients)},
    "services": *[_type == "service" && !(_id in path("drafts.**"))]{_id, locationKey, "slug": slug.current}
  }`)

  const byId = new Map(data.locations.map((doc) => [doc._id, doc]))
  const ids = [...new Set(data.locations.map((doc) => doc._id.replace(/^drafts\./, '')))]
  const knoxville = [byId.get('location-knoxville'), byId.get('drafts.location-knoxville')]
  const knoxvilleAssets = new Set(knoxville.flatMap((doc) => (doc ? assetRefs(doc).map(({ ref }) => ref) : [])))
  const recipients = new Map(data.leads.map((row) => [row._id.replace(/^leads\./, ''), row.n ?? 0]))
  const serviceKeys = Object.fromEntries(data.services.map((s) => [s._id, s.locationKey]))
  const servicePaths = data.services.map((s) => s.slug)

  const reports = ids
    .map((id) => {
      const published = byId.get(id)
      const draft = byId.get(`drafts.${id}`)
      const slug = (published ?? draft)?.slug?.current ?? id
      return { slug, published, draft, id }
    })
    .filter(({ slug }) => all || slug === one)
    .sort((a, b) => a.slug.localeCompare(b.slug))
    .map(({ slug, published, draft, id }) =>
      readiness({ slug, published, draft, recipients: recipients.get(id) ?? 0, serviceKeys, servicePaths, knoxvilleAssets, oldPaths: oldPaths(slug) }),
    )

  if (!reports.length) throw new Error(`No location with slug "${one}"`)
  if (one) printOne(reports[0])
  else printTable(reports)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
