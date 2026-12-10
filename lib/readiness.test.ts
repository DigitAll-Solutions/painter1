// node --test: the launch readiness report (scripts/location-readiness.ts) on made-up documents
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { assetRefs, draftChanges, missingRedirects, oldPathsFromHtml, readiness, sampleContent, strings, type ReadinessInput } from './readiness.ts'

const img = (id: string) => ({ _type: 'image', asset: { _type: 'reference', _ref: `image-${id}-800x600-jpg` } })
const SERVICE_PATHS = ['interior-painting', 'exterior-painting', 'cabinet-painting']
const SERVICE_KEYS = { 'service-interior-painting': 'interior', 'service-exterior-painting': 'exterior', 'service-cabinet-painting': 'cabinet' }
const pair = { _key: 'p1', before: img('b1'), after: img('a1') }

/** A location that is ready to go live */
const ready = {
  _id: 'location-columbus',
  _type: 'location',
  name: 'Painter1 of Columbus',
  slug: { current: 'columbus' },
  locationType: 'growth',
  phone: '(000) 000-0000',
  email: 'owner@example.com',
  gtmId: 'GTM-ABC1234',
  ownerName: 'Pat Example',
  ownerBackground: 'Pat opened Painter1 of Columbus in 2021.',
  address: { street: '1 Main St', city: 'Columbus', state: 'OH', zip: '00000' },
  consentBlocks: [{ _key: 'c1', name: 'SMS', body: [{ _type: 'block', children: [{ _type: 'span', text: 'I agree to texts from {locationName}.' }] }] }],
  leadEmailSubject: 'New estimate request',
  leadEmailTemplate: '{answers}',
  heroImage: img('hero'),
  ownerPhoto: img('owner'),
  galleryImages: [{ _key: 'g1', ...img('g1') }],
  services: {
    interior: { title: 'Interior Painting', transformations: [pair] },
    exterior: { title: 'Exterior Painting' },
    cabinet: { title: 'Cabinet Painting' },
  },
}

const input = (overrides: Partial<ReadinessInput> = {}): ReadinessInput => ({
  slug: 'columbus',
  published: ready,
  recipients: 2,
  serviceKeys: SERVICE_KEYS,
  servicePaths: SERVICE_PATHS,
  knoxvilleAssets: new Set(['image-knoxhero-800x600-jpg']),
  oldPaths: ['/columbus', '/columbus/about-us', '/columbus/brick-painting'],
  ...overrides,
})

test('a complete location passes', () => {
  const report = readiness(input())
  assert.deepEqual(report.findings, [])
  assert.equal(report.pass, true)
  assert.equal(report.facts.gallery, 1)
  assert.equal(report.facts.pairs, 1)
  assert.equal(report.facts.missingRedirects, 0)
  assert.equal(report.facts.warrantyExtras, 0)
})

test('local warranty extras: counted as info, never a finding', () => {
  const extras = [{ _key: 'a', title: 'Touch-ups', body: 'Twice a year.' }, { _key: 'b', title: 'No body yet' }]
  const report = readiness(input({ published: { ...ready, warrantyExtras: extras } }))
  assert.equal(report.facts.warrantyExtras, 1)
  assert.deepEqual(report.findings, [])
})

test('missing basics fail with the exact field to fix', () => {
  const { phone, gtmId, ...rest } = ready
  void phone
  void gtmId
  const report = readiness(input({ published: { ...rest, address: { city: 'Columbus' } }, recipients: 0 }))
  const fields = report.findings.filter((f) => f.level === 'fail').map((f) => f.field)
  assert.deepEqual(fields, ['address.state', 'phone', 'leads.location-columbus.leadRecipients', 'gtmId'])
  assert.equal(report.pass, false)
})

test('photos missing: warnings, not failures', () => {
  const report = readiness(input({ published: { ...ready, heroImage: undefined, ownerPhoto: undefined, galleryImages: [], services: { ...ready.services, interior: { title: 'Interior Painting', transformations: [] } } } }))
  assert.deepEqual(report.findings.map((f) => `${f.level} ${f.field}`), ['warn heroImage', 'warn ownerPhoto', 'warn galleryImages', 'warn services.*.transformations'])
  assert.equal(report.pass, true)
})

test('sample content: Knoxville text and images outside Knoxville, placeholders everywhere; drafts too', () => {
  const copied = {
    ...ready,
    heroImage: img('knoxhero'),
    ownerBackground: '**Sample**Keith opened Painter1 of Knoxville in 2020',
    tagline: 'TBD',
    reviews: [{ _key: 'r1', reviewText: 'Lorem ipsum' }],
  }
  const findings = sampleContent(copied, 'demo', new Set(['image-knoxhero-800x600-jpg']))
  assert.deepEqual(findings.map((f) => `${f.field}: ${f.message}`), [
    'ownerBackground: contains "**Sample**"',
    'ownerBackground: contains "Knoxville"',
    'ownerBackground: contains "Keith"',
    'tagline: contains "TBD"',
    'reviews[_key=="r1"].reviewText: contains "lorem"',
    'heroImage: same image as Knoxville',
  ])
  // Knoxville's own name, owner and images are not sample content there
  assert.deepEqual(sampleContent({ ownerBackground: 'Keith opened Painter1 of Knoxville', heroImage: img('knoxhero') }, 'knoxville', new Set(['image-knoxhero-800x600-jpg'])), [])
  const report = readiness(input({ draft: { ...ready, _id: 'drafts.location-columbus', tagline: 'Will need a tagline' } }))
  assert.ok(report.findings.some((f) => f.field === 'tagline (draft)' && f.message === 'contains "Will need"'))
  assert.ok(report.findings.some((f) => f.area === 'Drafts' && f.field === 'tagline'))
})

test('placeholders "<<": the Studio template marker', () => {
  assert.equal(sampleContent({ ownerBackground: '<<Why did you open the business?>>' }, 'demo', new Set())[0].message, 'contains "<<"')
})

test('no personal data in the report: field names only, never their text', () => {
  const report = readiness(input({ published: { ...ready, ownerBackground: 'Keith Smith, 555-0100, keith@example.com' }, recipients: 0 }))
  const out = JSON.stringify(report)
  for (const value of ['(000) 000-0000', 'owner@example.com', 'Pat Example', 'Keith Smith', '555-0100', 'keith@example.com']) assert.ok(!out.includes(value), value)
})

test('strings and asset refs: Sanity paths, array items by _key, system fields skipped', () => {
  const doc = { _id: 'x', name: 'A', list: [{ _key: 'k1', text: 'B', photo: img('p') }, 'C'] }
  assert.deepEqual(strings(doc), [
    { path: 'name', text: 'A' },
    { path: 'list[_key=="k1"].text', text: 'B' },
    { path: 'list[1]', text: 'C' },
  ])
  assert.deepEqual(assetRefs(doc), [{ path: 'list[_key=="k1"].photo', ref: 'image-p-800x600-jpg' }])
})

test('draft changes: top-level fields that differ', () => {
  assert.deepEqual(draftChanges({ _id: 'a', _rev: '1', name: 'A', phone: '1' }, { _id: 'drafts.a', _rev: '2', name: 'A', phone: '2', tagline: 'new' }), ['phone', 'tagline'])
  assert.deepEqual(draftChanges({ _id: 'a', name: 'A' }, undefined), [])
})

test('old URLs from a saved homepage: this location only, without the trailing slash', () => {
  const html = '<a href="https://www.painter1.com/demo/">Home</a><a href="/demo/about-us/">About</a><a href="https://painter1.com/demo/cypress/?x=1">Cypress</a><a href="/other/about-us/">x</a>'
  assert.deepEqual(oldPathsFromHtml(html, 'demo'), ['/demo', '/demo/about-us', '/demo/cypress'])
})

test('missing redirects: our pages and the legacy redirect rules count as covered', () => {
  const old = ['/demo', '/demo/about-us', '/demo/schedule', '/demo/interior-painting', '/demo/brick-painting', '/demo/painters-alcoa-tn', '/demo/cabinet-painting-and-refinishing', '/demo/cypress', '/demo/apply-for-financing']
  assert.deepEqual(missingRedirects('demo', old, SERVICE_PATHS), ['/demo/cypress', '/demo/apply-for-financing'])
})
