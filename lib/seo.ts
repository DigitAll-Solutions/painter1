import { areaServedCities, cityOnly, publicAddress } from './nap'
import { openingHours } from './opening-hours'
import { cityOrPlace, cityStateOrPlace, marketName } from './place'
import { absoluteUrl } from './site'
import { urlFor } from '@/sanity/lib/image'
import type { Location, SanityImage } from '@/sanity/lib/types'

/** The market name ("Upstate SC"), else "Knoxville, TN"; without an address yet, the place part of the name, never the full name */
export const cityName = (location: Location) => cityStateOrPlace(location)

const MAX_DESCRIPTION = 160

/**
 * Homepage meta description from location data, used when the location has no metaDescription.
 * Drops the owner clause, then the phone, if needed to stay within 160 characters. With a market name,
 * it names the first service cities too ("… in Upstate SC, including Greenville, Greer and Easley."),
 * as many as fit.
 */
export function autoHomeDescription(location: Location) {
  const place = cityName(location)
  const services = location.locationType === 'maintenance' ? 'residential painting' : 'interior, exterior and cabinet painting'
  const owner = location.ownerName ? ` Locally owned by ${location.ownerName}.` : ''
  const phone = location.phone ? ` Free estimate: ${location.phone}.` : ' Free estimates.'
  const base = `${location.name}: ${services} in ${place}.`
  const cities = marketName(location) ? areaServedCities(location).map(cityOnly) : []
  const withCities = [4, 3, 2]
    .filter((count) => cities.length >= count)
    .map((count) => `${location.name}: ${services} in ${place}, including ${cities.slice(0, count - 1).join(', ')} and ${cities[count - 1]}.`)
  const candidates = [...[...withCities, base].flatMap((text) => [`${text}${owner}${phone}`, `${text}${phone}`]), base]
  return candidates.find((text) => text.length <= MAX_DESCRIPTION) ?? base.slice(0, MAX_DESCRIPTION)
}

/** "[Service] in [City] | Painter1" */
export const pageTitle = (service: string, location: Location) => `${service} in ${cityName(location)} | Painter1`

/*
 * Search data model (Dec 3, Rick): the full HousePainter is on the location homepage only, with the @id
 * below; every other page refers to it by that @id. No Review or AggregateRating markup on any page (Google
 * shows no stars for a business's own reviews; Search Console flagged them under the Service node). The
 * visible reviews are unchanged. Tested in jsonld.test.ts.
 */

/** "https://www.painter1.com/knoxville#business" */
export const businessId = (location: Pick<Location, 'slug'>) => `${absoluteUrl(`/${location.slug}`)}#business`

/** A reference to the homepage's HousePainter, for every other page */
export const businessRef = (location: Pick<Location, 'slug' | 'name'>) => ({ '@type': 'HousePainter', '@id': businessId(location), name: location.name })

/** Service cities as schema.org City nodes ("Farragut, TN"); without a list, the office city or the place */
function areaServed(location: Location) {
  const cities = areaServedCities(location)
  if (cities.length) return cities.map((name) => ({ '@type': 'City', name }))
  const city = location.address?.city?.trim()
  const state = location.address?.state?.trim()
  return !marketName(location) && city ? { '@type': 'City', name: state ? `${city}, ${state}` : city } : { '@type': 'Place', name: cityOrPlace(location) }
}

/** The location's full HousePainter (LocalBusiness) node: on the location homepage only */
export function businessNode(location: Location) {
  const url = absoluteUrl(`/${location.slug}`)
  const social = Object.values(location.socialLinks ?? {}).filter(Boolean)
  const address = publicAddress(location)

  return {
    '@type': 'HousePainter',
    '@id': businessId(location),
    name: location.name,
    url,
    telephone: location.phone,
    email: location.email,
    image: location.heroImage ? urlFor(location.heroImage).width(1200).url() : undefined,
    logo: absoluteUrl('/painter1-logo.svg'),
    slogan: location.tagline,
    founder: location.ownerName ? { '@type': 'Person', name: location.ownerName, jobTitle: 'Owner' } : undefined,
    address: address && {
      '@type': 'PostalAddress',
      streetAddress: address.street,
      addressLocality: address.city,
      addressRegion: address.state,
      postalCode: address.zip,
      addressCountry: 'US',
    },
    openingHoursSpecification: openingHours(location.businessHours),
    areaServed: areaServedCities(location).length ? areaServed(location) : undefined,
    sameAs: social.length ? social : undefined,
  }
}

export function localBusinessSchema(location: Location) {
  return { '@context': 'https://schema.org', ...businessNode(location) }
}

/** schema.org Service offered by the location; the business is a reference, the service area is listed once, here */
export function serviceSchema({ location, name, path, description, image }: { location: Location; name: string; path: string; description?: string; image?: SanityImage }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name,
    serviceType: name,
    url: absoluteUrl(path),
    description,
    image: image ? urlFor(image).width(1200).fit('max').url() : undefined,
    provider: businessRef(location),
    areaServed: areaServed(location),
  }
}

/** A page about the business that isn't a Service or gallery (About, Warranty, Free estimate): refers to the business */
export function webPageSchema({ location, type = 'WebPage', name, path }: { location: Location; type?: 'WebPage' | 'AboutPage'; name: string; path: string }) {
  return { '@context': 'https://schema.org', '@type': type, name, url: absoluteUrl(path), about: businessRef(location) }
}

export function breadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, name: item.name, item: item.url })),
  }
}

export function faqSchema(faqs: { question: string; answer: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({ '@type': 'Question', name: faq.question, acceptedAnswer: { '@type': 'Answer', text: faq.answer } })),
  }
}
