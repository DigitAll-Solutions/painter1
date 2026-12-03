import { homepageReviews, reviewSchema } from './reviews'
import { areaServedCities, cityOnly, publicAddress } from './nap'
import { cityOrPlace, cityStateOrPlace, marketName } from './place'
import { absoluteUrl } from './site'
import { urlFor } from '@/sanity/lib/image'
import type { Location, Review } from '@/sanity/lib/types'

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

/** Studio rating and review count as schema.org AggregateRating; none unless both are set */
export const aggregateRating = (location: Location) =>
  location.rating && location.reviewsCount ? { '@type': 'AggregateRating', ratingValue: location.rating, reviewCount: location.reviewsCount, bestRating: 5 } : undefined

/**
 * The location's LocalBusiness (HousePainter) node; also the provider of a Service or an ImageGallery.
 * Reviews are marked up only here, and only together with aggregateRating (Search Console "Review
 * snippets", Dec 3): without a Studio rating and count, no Review markup at all.
 */
export function businessNode(location: Location, reviews: Review[] = []) {
  const url = absoluteUrl(`/${location.slug}`)
  const rating = aggregateRating(location)
  const social = Object.values(location.socialLinks ?? {}).filter(Boolean)
  const address = publicAddress(location)

  return {
    '@type': 'HousePainter',
    '@id': `${url}#business`,
    name: location.name,
    url,
    telephone: location.phone,
    email: location.email,
    image: location.heroImage ? urlFor(location.heroImage).width(1200).url() : undefined,
    logo: absoluteUrl('/painter1-logo.svg'),
    slogan: location.tagline,
    founder: location.ownerName ? { '@type': 'Person', name: location.ownerName } : undefined,
    address: address && {
      '@type': 'PostalAddress',
      streetAddress: address.street,
      addressLocality: address.city,
      addressRegion: address.state,
      postalCode: address.zip,
      addressCountry: 'US',
    },
    areaServed: location.serviceCities ? areaServedCities(location).map((name) => ({ '@type': 'City', name })) : undefined,
    aggregateRating: rating,
    sameAs: social.length ? social : undefined,
    review: rating && reviews.length ? reviews.map(reviewSchema) : undefined,
  }
}

export function localBusinessSchema(location: Location) {
  return { '@context': 'https://schema.org', ...businessNode(location, homepageReviews(location)) }
}

/** schema.org Service offered by the location. The reviews tagged for it go on its provider (the business), never on the Service. */
export function serviceSchema({ location, name, path, description, reviews }: { location: Location; name: string; path: string; description?: string; reviews: Review[] }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name,
    serviceType: name,
    url: absoluteUrl(path),
    description,
    areaServed:
      !marketName(location) && location.address?.city?.trim()
        ? { '@type': 'City', name: location.address.city.trim() }
        : { '@type': 'Place', name: cityOrPlace(location) },
    provider: businessNode(location, reviews),
  }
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
