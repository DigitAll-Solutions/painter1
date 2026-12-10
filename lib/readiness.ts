// Launch readiness of one location, from its Studio documents (read only): what must be fixed before it can
// go live, as field paths. Used by scripts/location-readiness.ts; tested in readiness.test.ts.
// Output never contains personal data: text findings name the field and the matched term, never the text.
import { legacyRedirects } from './legacy-redirects.ts'
import { locationChecklist, type LocationDoc } from './location-checklist.ts'
import { resolveRedirect } from './redirect-match.ts'

export type Level = 'fail' | 'warn'
export type Finding = { level: Level; area: string; field: string; message: string }
type Doc = Record<string, unknown> & { _id: string }

/** Every string in a document with its Sanity path (array items by _key), skipping system fields and asset refs */
export function strings(value: unknown, path = ''): { path: string; text: string }[] {
  if (typeof value === 'string') return [{ path, text: value }]
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => {
      const key = item && typeof item === 'object' && typeof (item as { _key?: unknown })._key === 'string' ? `[_key=="${(item as { _key: string })._key}"]` : `[${i}]`
      return strings(item, `${path}${key}`)
    })
  }
  if (!value || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, child]) => (key.startsWith('_') || key === 'asset' ? [] : strings(child, path ? `${path}.${key}` : key)))
}

/** Every image asset id in a document, with the path of the image */
export function assetRefs(value: unknown, path = ''): { path: string; ref: string }[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => {
      const key = item && typeof item === 'object' && typeof (item as { _key?: unknown })._key === 'string' ? `[_key=="${(item as { _key: string })._key}"]` : `[${i}]`
      return assetRefs(item, `${path}${key}`)
    })
  }
  if (!value || typeof value !== 'object') return []
  const ref = (value as { asset?: { _ref?: unknown } }).asset?._ref
  const own = typeof ref === 'string' ? [{ path, ref }] : []
  return [...own, ...Object.entries(value).flatMap(([key, child]) => (key === 'asset' || key.startsWith('_') ? [] : assetRefs(child, path ? `${path}.${key}` : key)))]
}

/** Sample text left in a location's fields; Knoxville's own name and owner only count outside Knoxville */
export const PLACEHOLDERS: [label: string, pattern: RegExp][] = [
  ['"<<"', /<</],
  ['"**Sample**"', /\*\*\s*sample\s*\*\*/i],
  ['"Will need"', /\bwill need\b/i],
  ['"TBD"', /\bTBD\b/],
  ['"lorem"', /\blorem\b/i],
]
export const KNOXVILLE_TERMS: [label: string, pattern: RegExp][] = [
  ['"Knoxville"', /\bknoxville\b/i],
  ['"Keith"', /\bKeith\b/],
]

export function sampleContent(doc: unknown, slug: string, knoxvilleAssets: ReadonlySet<string>): Finding[] {
  const terms = slug === 'knoxville' ? PLACEHOLDERS : [...PLACEHOLDERS, ...KNOXVILLE_TERMS]
  const text = strings(doc).flatMap(({ path, text }) =>
    terms.filter(([, pattern]) => pattern.test(text)).map(([label]) => ({ level: 'fail' as const, area: 'Sample content', field: path, message: `contains ${label}` })),
  )
  const images =
    slug === 'knoxville'
      ? []
      : assetRefs(doc)
          .filter(({ ref }) => knoxvilleAssets.has(ref))
          .map(({ path }) => ({ level: 'fail' as const, area: 'Sample content', field: path, message: 'same image as Knoxville' }))
  return [...text, ...images]
}

/** Top-level fields where the draft differs from the published document */
export function draftChanges(published: Doc | undefined, draft: Doc | undefined): string[] {
  if (!draft) return []
  const skip = new Set(['_id', '_rev', '_createdAt', '_updatedAt', '_type'])
  const keys = new Set([...Object.keys(published ?? {}), ...Object.keys(draft)].filter((key) => !skip.has(key)))
  return [...keys].filter((key) => JSON.stringify(published?.[key]) !== JSON.stringify(draft[key])).sort()
}

/** The old WordPress subpages a saved location homepage links to ("/<slug>/about-us", …), without the trailing slash */
export function oldPathsFromHtml(html: string, slug: string): string[] {
  const paths = new Set<string>()
  const pattern = new RegExp(`href="(?:https?://(?:www\\.)?painter1\\.com)?/${slug}/([^"#?]*)`, 'gi')
  for (const match of html.matchAll(pattern)) {
    const rest = match[1].replace(/\/+$/, '')
    paths.add(rest ? `/${slug}/${rest}` : `/${slug}`)
  }
  return [...paths].sort()
}

/** Pages this site serves for every location (besides the homepage) */
export const OWN_PAGES = ['about-us', 'our-work', 'warranty', 'free-estimate', 'schedule']

/** Old URLs that would neither reach one of our pages nor a redirect once the location is live */
export function missingRedirects(slug: string, oldPaths: readonly string[], servicePaths: readonly string[]): string[] {
  const ours = new Set([`/${slug}`, ...[...OWN_PAGES, ...servicePaths].map((page) => `/${slug}/${page}`)])
  const rules = legacyRedirects([slug])
  return oldPaths.filter((path) => !ours.has(path.toLowerCase()) && !resolveRedirect(path, rules))
}

export type ReadinessInput = {
  slug: string
  published?: Doc
  draft?: Doc
  recipients: number | null
  serviceKeys: Record<string, string>
  servicePaths: string[]
  knoxvilleAssets: ReadonlySet<string>
  /** null: no saved URL list for this location */
  oldPaths: string[] | null
}

export type Readiness = {
  slug: string
  pass: boolean
  findings: Finding[]
  facts: {
    type: string
    marketName: string
    addressDisplay: string
    cityState: string
    phone: boolean
    gtmId: string
    recipients: number | null
    hero: boolean
    ownerPhoto: boolean
    gallery: number
    pairs: number
    draftFields: string[]
    oldUrls: number | null
    missingRedirects: number | null
    /** Local warranty extras (info only: optional) */
    warrantyExtras: number
  }
}

const hasImage = (value: unknown) => typeof (value as { asset?: { _ref?: unknown } } | undefined)?.asset?._ref === 'string'

type Pair = { before?: unknown; after?: unknown }
type ReportDoc = Doc & LocationDoc & { gtmId?: string; addressDisplay?: string; warrantyExtras?: { title?: string; body?: string }[] }

export function readiness(input: ReadinessInput): Readiness {
  const doc = (input.published ?? input.draft ?? { _id: '' }) as ReportDoc
  const findings: Finding[] = []
  const add = (level: Level, area: string, field: string, message: string) => findings.push({ level, area, field, message })

  if (!input.published) add('fail', 'Publishing', '(document)', 'never published: only a draft exists')

  // Studio checklist: its required items (name, slug, city, state, phone, service titles, consent, lead email).
  // Recommended ones are left to the Studio panel; recipients are reported below with their document.
  for (const item of locationChecklist(doc, input.recipients, input.serviceKeys)) {
    if (item.level === 'required' && !item.ok && item.id !== 'recipients') add('fail', `Checklist: ${item.area}`, item.path ?? item.id, item.label)
  }
  if (!input.recipients) add('fail', 'Leads', `leads.${doc._id.replace(/^drafts\./, '')}.leadRecipients`, 'no lead recipients: estimate requests would go nowhere')
  if (!doc.gtmId?.trim()) add('fail', 'Tracking', 'gtmId', 'no GTM container ID: no tracking on its pages')

  // Photos
  const gallery = (doc.galleryImages ?? []).filter((image: { notLocalProject?: boolean }) => hasImage(image) && !image.notLocalProject).length
  const details = Object.values((doc.services ?? {}) as Record<string, { transformations?: Pair[] } | undefined>)
  const pairs = details.reduce((n, detail) => n + (detail?.transformations ?? []).filter((pair) => hasImage(pair?.before) && hasImage(pair?.after)).length, 0)
  if (!hasImage(doc.heroImage)) add('warn', 'Photos', 'heroImage', 'no hero photo of its own (the Brand photos hero shows)')
  if (!hasImage(doc.ownerPhoto)) add('warn', 'Photos', 'ownerPhoto', 'no owner photo')
  if (!gallery) add('warn', 'Photos', 'galleryImages', 'no local gallery photos (no Our Work page)')
  if (!pairs) add('warn', 'Photos', 'services.*.transformations', 'no before/after pairs')

  // Leftover sample content, in the published document and in the draft
  for (const [label, version] of [['', input.published], [' (draft)', input.draft]] as const) {
    if (!version) continue
    for (const finding of sampleContent(version, input.slug, input.knoxvilleAssets)) findings.push({ ...finding, field: `${finding.field}${label}` })
  }

  const draftFields = input.published ? draftChanges(input.published, input.draft) : []
  if (draftFields.length) add('warn', 'Drafts', draftFields.join(', '), 'unpublished changes in these fields')

  const missing = input.oldPaths ? missingRedirects(input.slug, input.oldPaths, input.servicePaths) : null
  for (const path of missing ?? []) add('fail', 'Old WordPress URLs', path, 'no page or redirect once live (add it to lib/legacy-redirects.ts)')

  const city = doc.address?.city?.trim()
  const state = doc.address?.state?.trim()
  return {
    slug: input.slug,
    pass: !findings.some((finding) => finding.level === 'fail'),
    findings,
    facts: {
      type: doc.locationType ?? '-',
      marketName: doc.marketName?.trim() || '-',
      addressDisplay: doc.addressDisplay === 'cityState' ? 'city and state only' : 'full address',
      cityState: city || state ? `${city ?? '?'}, ${state ?? '?'}` : '-',
      phone: Boolean(doc.phone?.trim()),
      gtmId: doc.gtmId?.trim() || '-',
      recipients: input.recipients,
      hero: hasImage(doc.heroImage),
      ownerPhoto: hasImage(doc.ownerPhoto),
      gallery,
      pairs,
      draftFields,
      oldUrls: input.oldPaths?.length ?? null,
      missingRedirects: missing?.length ?? null,
      warrantyExtras: (doc.warrantyExtras ?? []).filter((extra) => extra?.title?.trim() && extra?.body?.trim()).length,
    },
  }
}
