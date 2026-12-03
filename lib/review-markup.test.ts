// node --test: Review markup on every page type follows Google's review-snippet rules (Search Console, Dec 3):
// Review objects only under the LocalBusiness (HousePainter) node, always with aggregateRating (Studio rating and
// count); without both, no Review markup at all; Service and other nodes get neither. Each page's JSON-LD is built
// here the way the page builds it.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { imageGallerySchema, type WorkCard } from './our-work.ts'
import { homepageReviews, serviceReviews } from './reviews.ts'
import { breadcrumbSchema, businessNode, faqSchema, localBusinessSchema, serviceSchema } from './seo.ts'
import type { GalleryImage, Location, Review } from '@/sanity/lib/types'

const BUSINESS = 'HousePainter'
type Node = Record<string, unknown>
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value)

/** Every rule break in one JSON-LD document, as readable strings; [] when it follows the rules */
function reviewMarkupProblems(doc: unknown): string[] {
  const problems: string[] = []
  const walk = (value: unknown, path: string, parentType?: unknown, parentKey?: string) => {
    if (Array.isArray(value)) return value.forEach((item, i) => walk(item, `${path}[${i}]`, parentType, parentKey))
    if (!isNode(value)) return
    const type = value['@type']
    if (type === 'Review' && !(parentType === BUSINESS && parentKey === 'review')) problems.push(`${path}: Review outside a ${BUSINESS}'s "review"`)
    if (type === 'AggregateRating' && parentType !== BUSINESS) problems.push(`${path}: AggregateRating outside a ${BUSINESS}`)
    if (value.review !== undefined) {
      if (type !== BUSINESS) problems.push(`${path}: "review" on ${String(type)}`)
      const rating = value.aggregateRating
      if (!isNode(rating) || !rating.ratingValue || !rating.reviewCount) problems.push(`${path}: "review" without aggregateRating (ratingValue and reviewCount)`)
    }
    if (type === 'Service' && (value.review !== undefined || value.aggregateRating !== undefined)) problems.push(`${path}: Service with review or aggregateRating`)
    for (const [key, child] of Object.entries(value)) walk(child, `${path}.${key}`, type, key)
  }
  walk(doc, '$')
  return problems
}

/** Review objects anywhere in a document */
const reviewCount = (doc: unknown): number =>
  Array.isArray(doc) ? doc.reduce((n: number, item) => n + reviewCount(item), 0) : isNode(doc) ? (doc['@type'] === 'Review' ? 1 : 0) + Object.values(doc).reduce((n: number, v) => n + reviewCount(v), 0) : 0

const SERVICES = { interior: 'service-interior-painting', exterior: 'service-exterior-painting', cabinet: 'service-cabinet-painting' }
const review = (n: number, services?: string[]): Review =>
  ({ _key: `r${n}`, reviewerName: `Reviewer ${n}`, reviewText: `Review ${n}`, rating: 5, reviewDate: `2026-11-${String(10 + n).padStart(2, '0')}`, source: 'Google', services }) as Review
const reviews = [
  review(1, [SERVICES.interior]),
  review(2, [SERVICES.interior]),
  review(3, [SERVICES.exterior]),
  review(4, [SERVICES.cabinet]),
  review(5, [SERVICES.interior, SERVICES.cabinet]),
  review(6),
  review(7),
]
const knoxville = {
  _id: 'location-knoxville',
  slug: 'knoxville',
  name: 'Painter1 of Knoxville',
  phone: '(000) 000-0000',
  address: { city: 'Knoxville', state: 'TN' },
  rating: 4.9,
  reviewsCount: 242,
  reviews,
} as unknown as Location
const unrated = { ...knoxville, rating: undefined } as Location
const uncounted = { ...knoxville, reviewsCount: undefined } as Location

const photo = { _key: 'p1', _type: 'image', asset: { _id: 'image-abc-1600x1200-jpg', _ref: 'image-abc-1600x1200-jpg', metadata: { dimensions: { width: 1600, height: 1200 } } }, alt: 'A porch' } as unknown as GalleryImage
const cards: WorkCard[] = [{ key: 'p1', image: photo, title: 'Exterior Repaint, Farragut', filters: [] } as unknown as WorkCard]

/** Every JSON-LD document a page renders, as the page builds it */
function pages(location: Location): Record<string, unknown[]> {
  const service = (name: string, id: string) => {
    const shown = serviceReviews(location, id).reviews
    return [
      serviceSchema({ location, name, path: `/${location.slug}/x`, reviews: shown.filter((r) => r.services?.includes(id)) }),
      breadcrumbSchema([{ name: 'Home', url: 'https://www.painter1.com/' }]),
      faqSchema([{ question: 'Q?', answer: 'A.' }]),
    ]
  }
  return {
    home: [localBusinessSchema(location)],
    'interior-painting': service('Interior Painting', SERVICES.interior),
    'exterior-painting': service('Exterior Painting', SERVICES.exterior),
    'cabinet-painting': service('Cabinet Painting', SERVICES.cabinet),
    'about-us': [{ '@context': 'https://schema.org', ...businessNode(location) }],
    'our-work': [imageGallerySchema(location, cards, 'Our Work')],
  }
}

test('rated location: every page follows the review rules', () => {
  for (const [page, docs] of Object.entries(pages(knoxville))) for (const doc of docs) assert.deepEqual(reviewMarkupProblems(doc), [], page)
})

test('rated location: reviews stay marked up, on the business node with its rating', () => {
  const [home] = pages(knoxville).home as Node[]
  assert.equal(home['@type'], BUSINESS)
  assert.deepEqual(home.aggregateRating, { '@type': 'AggregateRating', ratingValue: 4.9, reviewCount: 242, bestRating: 5 })
  assert.equal((home.review as unknown[]).length, homepageReviews(knoxville).length)

  const [interior] = pages(knoxville)['interior-painting'] as Node[]
  assert.equal(interior['@type'], 'Service')
  assert.equal(interior.review, undefined)
  assert.equal(interior.aggregateRating, undefined)
  const provider = interior.provider as Node
  assert.equal(provider['@type'], BUSINESS)
  assert.ok(provider.aggregateRating)
  assert.deepEqual((provider.review as Node[]).map((r) => r.reviewBody), ['Review 5', 'Review 2', 'Review 1'])
})

test('no rating or no count: no Review markup on any page', () => {
  for (const location of [unrated, uncounted]) {
    for (const [page, docs] of Object.entries(pages(location))) {
      for (const doc of docs) {
        assert.deepEqual(reviewMarkupProblems(doc), [], page)
        assert.equal(reviewCount(doc), 0, page)
        assert.equal(JSON.stringify(doc).includes('AggregateRating'), false, page)
      }
    }
  }
})

test('the checker catches the Search Console errors', () => {
  const before = { '@type': 'Service', name: 'Interior Painting', review: [{ '@type': 'Review' }] }
  assert.deepEqual(reviewMarkupProblems(before), [
    '$: "review" on Service',
    '$: "review" without aggregateRating (ratingValue and reviewCount)',
    '$: Service with review or aggregateRating',
    `$.review[0]: Review outside a ${BUSINESS}'s "review"`,
  ])
  assert.deepEqual(reviewMarkupProblems({ '@type': BUSINESS, review: [{ '@type': 'Review' }] }), ['$: "review" without aggregateRating (ratingValue and reviewCount)'])
})
