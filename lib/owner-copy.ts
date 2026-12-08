// The homepage owner section's text about the owner. The owner card shows Studio text as written. The
// process strip's on-site step uses the Studio pronoun, or the owner's first name when none is set (the
// default for new locations), never a guessed "his". Tested in owner-copy.test.ts.
import type { Location } from '@/sanity/lib/types'

/** "his" / "her" / "their", or "Keith's" without a pronoun */
export function ownerPossessive(pronoun: Location['ownerPronoun'], first: string): string {
  switch (pronoun) {
    case 'he':
      return 'his'
    case 'she':
      return 'her'
    case 'they':
      return 'their'
    default:
      return `${first}'s`
  }
}

/** Studio "Owner background" exactly as written, split into paragraphs at blank lines; [] when empty */
export const backgroundParagraphs = (background?: string) =>
  (background ?? '')
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)

/**
 * The paragraphs on the homepage owner card: "Owner background", then "Owner personal line", each exactly as
 * written. No generated sentences about how the owner works (Rick, Dec 8): the background says that.
 */
export function ownerBody(location: Pick<Location, 'ownerBackground' | 'ownerPersonalLine'>): string[] {
  const personal = location.ownerPersonalLine?.trim()
  return [...backgroundParagraphs(location.ownerBackground), ...(personal ? [personal] : [])]
}

/** Step 3 of the owner-led process strip */
export const onSiteStep = (pronoun: Location['ownerPronoun'], first: string) =>
  `${first} checks in with you and the crew — you have ${ownerPossessive(pronoun, first)} direct number.`
