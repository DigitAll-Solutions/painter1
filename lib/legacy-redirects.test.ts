// node --test: old WordPress URLs of live locations 308 to the right page, and no rule ever matches a URL
// of a location that is still on WordPress (or our own pages). Uses Next's own path matcher.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { LIVE_LOCATIONS, OLD_CITY_PAGES, legacyRedirects } from './legacy-redirects.ts'
import { resolveRedirect } from './redirect-match.ts'

/** Where `path` is redirected (first matching rule, like Next.js), or undefined */
const resolve = (path: string, rules = legacyRedirects()) => resolveRedirect(path, rules)

test('Knoxville: every confirmed old URL goes to its new page, permanently', () => {
  const cases: [string, string][] = [
    ['/knoxville/cabinet-refinishing', '/knoxville/cabinet-painting'],
    ['/knoxville/cabinet-painting-and-refinishing', '/knoxville/cabinet-painting'],
    ['/knoxville/home-siding-painting', '/knoxville/exterior-painting#siding'],
    ['/knoxville/stucco-painting', '/knoxville/exterior-painting#stucco'],
    ['/knoxville/brick-painting', '/knoxville/exterior-painting#brick'],
    ['/knoxville/brick-painting-and-staining', '/knoxville/exterior-painting#brick'],
    ['/knoxville/epoxy-flooring', '/knoxville'],
    ['/knoxville/deck-painting-and-staining', '/knoxville/exterior-painting#decks'],
    ['/knoxville/fence-painting-and-staining', '/knoxville/exterior-painting#fences'],
    ['/knoxville/masonry-coating-and-waterproofing', '/knoxville/exterior-painting'],
    ['/knoxville/concrete-staining', '/knoxville/exterior-painting'],
    ['/knoxville/popcorn-ceiling-removal', '/knoxville/interior-painting'],
    ['/knoxville/wallpaper-removal', '/knoxville/interior-painting'],
    ['/knoxville/commercial-painting', '/knoxville/our-work?service=commercial'],
    ['/knoxville/residential-painting', '/knoxville'],
    ['/knoxville/painters-alcoa-tn', '/knoxville'],
    ['/knoxville/painters-oliver-springs-tn', '/knoxville'],
    ['/knoxville/cities-we-serve', '/knoxville'],
    ['/knoxville/cities-we-serve/farragut', '/knoxville'],
    ['/knoxville/maryville', '/knoxville'],
    ['/knoxville/pigeon-forge', '/knoxville'],
    ['/knoxville/contact', '/knoxville/free-estimate'],
    ['/knoxville/estimate', '/knoxville/free-estimate'],
    ['/knoxville/services', '/knoxville'],
    ['/knoxville/services/business', '/knoxville'],
    ['/knoxville/blog', '/knoxville'],
    ['/knoxville/blog/how-to-pick-paint', '/knoxville'],
    ['/knoxville/locations', '/knoxville'],
    ['/knoxville/professional-painting-services-gaw-1', '/knoxville/free-estimate'],
    ['/knoxville/professional-painting-services-gaw-1/thank-you', '/knoxville/free-estimate'],
    ['/knoxville/reviews', '/knoxville#reviews'],
    ['/knoxville/reviews/page/2', '/knoxville#reviews'],
  ]
  for (const [from, to] of cases) assert.deepEqual(resolve(from), { status: 308, to }, from)
})

test('never matches the other locations still on WordPress', () => {
  for (const slug of ['atlanta', 'miami', 'north-georgia', 'knoxville-north', 'knox']) {
    for (const page of ['home-siding-painting', 'brick-painting', 'cabinet-refinishing', 'reviews', 'reviews/x', 'contact', 'estimate', 'commercial-painting', 'wallpaper-removal', 'services', 'blog', 'painters-alcoa-ga', 'cities-we-serve', 'residential-painting', 'professional-painting-services-gaw-1', 'maryville', 'locations']) {
      assert.equal(resolve(`/${slug}/${page}`), undefined, `/${slug}/${page}`)
    }
  }
})

test('never matches our own pages, the Studio, the API, /schedule (a route) or /schedule', () => {
  const ours = ['/knoxville', '/knoxville/exterior-painting', '/knoxville/interior-painting', '/knoxville/cabinet-painting', '/knoxville/free-estimate', '/knoxville/our-work', '/knoxville/about-us', '/knoxville/warranty', '/knoxville/privacy-policy', '/studio', '/studio/structure', '/api/revalidate', '/sitemap.xml']
  const later = ['/knoxville/schedule']
  for (const path of [...ours, ...later]) assert.equal(resolve(path), undefined, path)
})

test('every rule is permanent and scoped to the live locations; none when no location is live', () => {
  const rules = legacyRedirects()
  assert.equal(rules.length, 25)
  for (const rule of rules) {
    assert.equal(rule.permanent, true)
    assert.ok(LIVE_LOCATIONS.some((slug) => rule.source.startsWith(`/:location(${LIVE_LOCATIONS.join('|')})/`) || rule.source.startsWith(`/${slug}/`)), rule.source)
  }
  assert.deepEqual(legacyRedirects([]), [])
  // A second live location gets the generic rules, not Knoxville's city names
  const two = legacyRedirects(['knoxville', 'miami'])
  assert.deepEqual(resolve('/miami/brick-painting', two), { status: 308, to: '/miami/exterior-painting#brick' })
  assert.equal(resolve('/miami/maryville', two), undefined)
})

/** Next.js matches every rule with or without a trailing slash, in one hop (checked on a local server) */
const hops = (path: string, rules = legacyRedirects()): string[] => {
  const next = resolveRedirect(path.length > 1 ? path.replace(/\/+$/, '') : path, rules)
  return next ? [next.to] : []
}

test('every location: brick-painting-and-staining (and trailing slash) → Exterior Painting #brick, epoxy-flooring → homepage', () => {
  for (const slug of ['knoxville', 'columbus', 'raleigh', 'utah-county', 'greater-orlando']) {
    const rules = legacyRedirects([slug])
    assert.deepEqual(hops(`/${slug}/brick-painting-and-staining`, rules), [`/${slug}/exterior-painting#brick`])
    assert.deepEqual(hops(`/${slug}/brick-painting-and-staining/`, rules), [`/${slug}/exterior-painting#brick`])
    assert.deepEqual(hops(`/${slug}/epoxy-flooring`, rules), [`/${slug}`])
    assert.deepEqual(hops(`/${slug}/epoxy-flooring/`, rules), [`/${slug}`])
  }
})

test('old city pages → their own location homepage, and only when that location is live', () => {
  const all = legacyRedirects(Object.keys(OLD_CITY_PAGES))
  let count = 0
  for (const [slug, cities] of Object.entries(OLD_CITY_PAGES)) {
    for (const city of cities) {
      assert.deepEqual(resolve(`/${slug}/${city}`, all), { status: 308, to: `/${slug}` }, `/${slug}/${city}`)
      assert.deepEqual(hops(`/${slug}/${city}/`, all), [`/${slug}`])
      count++
    }
  }
  assert.equal(count, 56) // 48 new + Knoxville's 8
  // A city of one location is not a page of another
  assert.equal(resolve('/marietta/cypress', all), undefined)
  assert.equal(resolve('/columbus/west-chester', all), undefined)
  // Not live yet: no rule
  assert.equal(resolve('/bayou-city/cypress'), undefined)
  assert.equal(resolve('/bayou-city/brick-painting-and-staining'), undefined)
  // Our own pages of those locations still never match
  for (const slug of Object.keys(OLD_CITY_PAGES)) {
    for (const page of ['', '/about-us', '/exterior-painting', '/free-estimate', '/our-work', '/warranty']) {
      assert.equal(resolve(`/${slug}${page}`, all), undefined, `/${slug}${page}`)
    }
  }
})
