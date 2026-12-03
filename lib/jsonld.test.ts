// node --test: the search data (JSON-LD) model of a location's pages (Dec 3, Rick):
// - no Review or AggregateRating markup on any page (the visible reviews stay);
// - exactly one full HousePainter per location, on its homepage, "@id" https://www.painter1.com/<slug>#business;
// - every other page refers to it by that @id ({"@type","@id","name"} only);
// - Service nodes: name, serviceType, url, description, image, provider reference, and one areaServed: the city list.
// Each page's JSON-LD is built here the way the page builds it.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { imageGallerySchema, type WorkCard } from './our-work.ts'
import { breadcrumbSchema, faqSchema, localBusinessSchema, serviceSchema, webPageSchema } from './seo.ts'
import type { GalleryImage, Location, Review, SanityImage } from '@/sanity/lib/types'

type Node = Record<string, unknown>
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Every object in a JSON-LD document, with its key path */
function nodes(doc: unknown, path = '$'): { path: string; node: Node }[] {
  if (Array.isArray(doc)) return doc.flatMap((item, i) => nodes(item, `${path}[${i}]`))
  if (!isNode(doc)) return []
  return [{ path, node: doc }, ...Object.entries(doc).flatMap(([key, value]) => nodes(value, `${path}.${key}`))]
}
const REF_KEYS = ['@id', '@type', 'name']
const isRef = (node: Node) => Object.keys(node).filter((key) => node[key] !== undefined).sort().join() === REF_KEYS.join()

const assetId = (id: string) => `image-${id.replace(/-/g, '')}-1600x1200-jpg`
const image = (id: string) => ({ _type: 'image', asset: { _id: assetId(id), _ref: assetId(id), metadata: { dimensions: { width: 1600, height: 1200 } } }, alt: id }) as unknown as SanityImage
const review = (n: number, services?: string[]) =>
  ({ _key: `r${n}`, reviewerName: `Reviewer ${n}`, reviewText: `Review ${n}`, rating: 5, reviewDate: `2026-11-1${n}`, source: 'Google', services }) as Review

const knoxville = {
  _id: 'location-knoxville',
  slug: 'knoxville',
  name: 'Painter1 of Knoxville',
  phone: '(000) 000-0000',
  email: 'office@example.com',
  ownerName: 'Owner Name',
  address: { street: '1 Main St', city: 'Knoxville', state: 'TN', zip: '37900' },
  serviceCities: ['Knoxville', 'Farragut', 'Maryville, TN'],
  businessHours: ['Monday–Friday: 9:00 AM – 5:00 PM', 'Saturday: Closed', 'Sunday: Closed'],
  socialLinks: { facebook: 'https://www.facebook.com/example' },
  heroImage: image('hero'),
  rating: 4.9,
  reviewsCount: 242,
  reviews: [review(1, ['service-interior-painting']), review(2, ['service-exterior-painting']), review(3)],
} as unknown as Location
const ID = 'https://www.painter1.com/knoxville#business'

const SERVICES = [
  ['interior-painting', 'Interior Painting'],
  ['exterior-painting', 'Exterior Painting'],
  ['cabinet-painting', 'Cabinet Painting'],
] as const
const cards: WorkCard[] = [{ key: 'p1', image: image('porch') as GalleryImage, title: 'Exterior Repaint, Farragut', filters: [] } as unknown as WorkCard]

/** Every JSON-LD document each page renders, as the page builds it */
function pages(location: Location): Record<string, unknown[]> {
  const crumbs = breadcrumbSchema([{ name: 'Home', url: 'https://www.painter1.com/' }])
  const at = (path: string) => `/${location.slug}${path}`
  return {
    home: [localBusinessSchema(location)],
    ...Object.fromEntries(
      SERVICES.map(([slug, name]) => [
        slug,
        [serviceSchema({ location, name, path: at(`/${slug}`), description: `${name} in Knoxville`, image: image(`${slug}-after`) }), crumbs, faqSchema([{ question: 'Q?', answer: 'A.' }])],
      ]),
    ),
    'about-us': [webPageSchema({ location, type: 'AboutPage', name: 'About', path: at('/about-us') }), crumbs],
    'our-work': [imageGallerySchema(location, cards, 'Our Work'), crumbs],
    warranty: [crumbs, webPageSchema({ location, name: 'Warranty', path: at('/warranty') })],
    'free-estimate': [crumbs, webPageSchema({ location, name: 'Free Estimate', path: at('/free-estimate') })],
  }
}

test('no Review or AggregateRating markup on any page, even with a rating and reviews in Studio', () => {
  for (const [page, docs] of Object.entries(pages(knoxville))) {
    for (const { path, node } of nodes(docs)) {
      assert.ok(node['@type'] !== 'Review' && node['@type'] !== 'AggregateRating', `${page} ${path}: ${String(node['@type'])}`)
      assert.equal(node.review, undefined, `${page} ${path}.review`)
      assert.equal(node.aggregateRating, undefined, `${page} ${path}.aggregateRating`)
    }
  }
})

test('exactly one full HousePainter, on the homepage; every other page refers to it by the same @id', () => {
  const all = Object.entries(pages(knoxville)).flatMap(([page, docs]) => nodes(docs).filter(({ node }) => node['@type'] === 'HousePainter').map((found) => ({ page, ...found })))
  const full = all.filter(({ node }) => !isRef(node))
  assert.deepEqual(full.map(({ page, path }) => `${page} ${path}`), ['home $[0]'])
  for (const { page, path, node } of all) assert.equal(node['@id'], ID, `${page} ${path}`)
  for (const { node } of all.filter(({ node }) => isRef(node))) assert.equal(node.name, 'Painter1 of Knoxville')
  for (const page of Object.keys(pages(knoxville)).filter((page) => page !== 'home')) assert.ok(all.some((found) => found.page === page && isRef(found.node)), `${page}: no reference to the business`)
})

test('the homepage HousePainter: address, phone, hours, founder, sameAs, areaServed, image', () => {
  const [home] = pages(knoxville).home as Node[]
  assert.equal(home['@context'], 'https://schema.org')
  assert.deepEqual(home.address, { '@type': 'PostalAddress', streetAddress: '1 Main St', addressLocality: 'Knoxville', addressRegion: 'TN', postalCode: '37900', addressCountry: 'US' })
  assert.equal(home.telephone, '(000) 000-0000')
  assert.deepEqual(home.openingHoursSpecification, [
    { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], opens: '09:00', closes: '17:00' },
  ])
  assert.deepEqual(home.founder, { '@type': 'Person', name: 'Owner Name', jobTitle: 'Owner' })
  assert.deepEqual(home.sameAs, ['https://www.facebook.com/example'])
  assert.deepEqual(home.areaServed, [
    { '@type': 'City', name: 'Knoxville, TN' },
    { '@type': 'City', name: 'Farragut, TN' },
    { '@type': 'City', name: 'Maryville, TN' },
  ])
  assert.match(String(home.image), /^https:\/\/cdn\.sanity\.io\/images\/.+hero/)
  // A clean URL: no ?dpl= or other query string (Rich Results Test, Dec 3)
  assert.equal(home.logo, 'https://www.painter1.com/painter1-logo.svg')
})

test('address shown as city and state only: no street or ZIP in the data either', () => {
  const [home] = pages({ ...knoxville, addressDisplay: 'cityState' } as Location).home as Node[]
  assert.deepEqual(home.address, { '@type': 'PostalAddress', addressLocality: 'Knoxville', addressRegion: 'TN', addressCountry: 'US', streetAddress: undefined, postalCode: undefined })
})

test('Service nodes: the reference, an image and one areaServed (the city list)', () => {
  for (const [slug, name] of SERVICES) {
    const docs = pages(knoxville)[slug]
    const service = docs[0] as Node
    assert.equal(service['@type'], 'Service')
    assert.equal(service.name, name)
    assert.equal(service.serviceType, name)
    assert.equal(service.url, `https://www.painter1.com/knoxville/${slug}`)
    assert.equal(service.description, `${name} in Knoxville`)
    assert.match(String(service.image), new RegExp(`${slug.replace(/-/g, '')}after`))
    assert.deepEqual(service.provider, { '@type': 'HousePainter', '@id': ID, name: 'Painter1 of Knoxville' })
    assert.deepEqual(service.areaServed, (pages(knoxville).home[0] as Node).areaServed)
    assert.equal(nodes(docs).filter(({ node }) => node.areaServed !== undefined).length, 1, `${slug}: one areaServed`)
  }
})

test('no city list: the Service falls back to the office city', () => {
  const service = pages({ ...knoxville, serviceCities: undefined } as Location)['exterior-painting'][0] as Node
  assert.deepEqual(service.areaServed, { '@type': 'City', name: 'Knoxville, TN' })
})
