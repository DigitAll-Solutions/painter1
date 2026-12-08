// Permanent (308) redirects from the old WordPress URLs of locations that now live on this site.
// Every rule names its locations explicitly (LIVE_LOCATIONS): while painter1.com still serves the other
// WordPress locations (docs/go-live-plan.md), a rule like /:location/brick-painting would otherwise also
// catch /atlanta/brick-painting/ and send it to a page that doesn't exist. Add a slug here only on the
// day that location moves. URL tables: docs/scope-audit.md §4a; list: docs/studio-plan.md §7.
// /<location>/schedule depends on Studio data, so it's a route instead: app/[location]/schedule/route.ts.
// Tested in legacy-redirects.test.ts (with Next's own path matcher) and on a local server.
import { SERVICE_SLUG_RENAMES } from './service-slugs.ts'

/** Locations served by this site at painter1.com/<slug>; everything else is still WordPress */
export const LIVE_LOCATIONS = ['knoxville'] as const

type Redirect = { source: string; destination: string; permanent: true }

/** `/:location(knoxville|…)`: matches only the live locations */
export const liveLocationParam = (slugs: readonly string[] = LIVE_LOCATIONS) => `/:location(${slugs.join('|')})`

// Old page (every live location) → new page. Source paths without a trailing slash: Next.js matches
// /x/ too and sends it straight to the new page (1 hop, checked on a local server).
const PAGE_MOVES: [from: string, to: string][] = [
  // Service pages merged into the three new ones (Oct 9); surfaces became sections of Exterior Painting
  ['cabinet-painting-and-refinishing', '/cabinet-painting'],
  ['home-siding-painting', '/exterior-painting#siding'],
  ['stucco-painting', '/exterior-painting#stucco'],
  ['brick-painting', '/exterior-painting#brick'],
  ['brick-painting-and-staining', '/exterior-painting#brick'], // the other locations' name for it
  // No epoxy service on the new site: the location homepage
  ['epoxy-flooring', ''],
  ['deck-painting-and-staining', '/exterior-painting#decks'],
  ['fence-painting-and-staining', '/exterior-painting#fences'],
  // Low-traffic service pages left out of the build (Rick, Oct 30): closest new page
  ['masonry-coating-and-waterproofing', '/exterior-painting'],
  ['concrete-staining', '/exterior-painting'],
  ['popcorn-ceiling-removal', '/interior-painting'],
  ['wallpaper-removal', '/interior-painting'],
  // No commercial page (Rick, Oct 30: commercial work comes by referral): the commercial projects
  ['commercial-painting', '/our-work?service=commercial'],
  // Hub of interior + exterior → the location homepage
  ['residential-painting', ''],
  // City landing pages (painters-alcoa-tn …) and the 2021 "cities we serve" pages → the location homepage
  [':page(painters-[a-z0-9-]+)', ''],
  ['cities-we-serve/:rest*', ''],
  // 2021 site
  ['contact', '/free-estimate'],
  ['estimate', '/free-estimate'],
  ['services/:rest*', ''],
  ['blog/:rest*', ''],
  // The location's old "locations" page (Oct 19: to the location homepage, not the corporate directory)
  ['locations', ''],
  // Google Ads landing page and its thank-you page (update the Ads final URLs before the switch)
  ['professional-painting-services-gaw-1/:rest*', '/free-estimate'],
]

// Old city pages (/knoxville/maryville/, /bayou-city/cypress/ …) → the location homepage for now.
// City names, so each list applies to its own location only. Source: the saved WordPress homepages
// in docs/reference/live-site (scripts/location-readiness.ts lists any that are missing).
export const OLD_CITY_PAGES: Record<string, readonly string[]> = {
  knoxville: ['alcoa', 'clinton', 'farragut', 'gatlinburg', 'lenoir-city', 'maryville', 'oak-ridge', 'pigeon-forge'],
  'bayou-city': ['cypress', 'houston-heights', 'katy', 'missouri-city', 'spring', 'spring-branch', 'sugar-land', 'tomball', 'woodlands'],
  'central-florida': ['apopka', 'auburndale', 'champions-gate', 'clermont', 'davenport', 'kissimmee', 'lakeland', 'oviedo', 'st-cloud', 'winter-haven'],
  cincinnati: ['anderson-township', 'clifton', 'covington-ky', 'florence-ky', 'hyde-park', 'loveland', 'mason', 'mount-lookout', 'terrace-park', 'west-chester'],
  'main-line': ['berwyn', 'bryn-mawr', 'chester-springs', 'collegeville', 'exton', 'king-of-prussia', 'malvern', 'villanova', 'wayne', 'west-chester'],
  marietta: ['alpharetta', 'cartersville', 'dunwoody', 'east-cobb', 'kennesaw', 'roswell', 'smyrna', 'west-cobb', 'woodstock'],
}

export function legacyRedirects(slugs: readonly string[] = LIVE_LOCATIONS): Redirect[] {
  if (!slugs.length) return []
  const at = liveLocationParam(slugs)
  return [
    // Renamed service slug (Oct 9): /knoxville/cabinet-refinishing → /knoxville/cabinet-painting
    ...Object.entries(SERVICE_SLUG_RENAMES).map(([from, to]) => ({ source: `${at}/${from}`, destination: `/:location/${to}`, permanent: true as const })),
    // No reviews page (Rick, Oct 14): old /knoxville/reviews(/…) URLs land on the homepage reviews section
    { source: `${at}/reviews/:rest*`, destination: '/:location#reviews', permanent: true },
    ...PAGE_MOVES.map(([from, to]) => ({ source: `${at}/${from}`, destination: `/:location${to}`, permanent: true as const })),
    ...slugs
      .filter((slug) => OLD_CITY_PAGES[slug]?.length)
      .map((slug) => ({ source: `/${slug}/:city(${OLD_CITY_PAGES[slug].join('|')})`, destination: `/${slug}`, permanent: true as const })),
  ]
}
