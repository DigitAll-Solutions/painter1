import { BadgeCheck } from 'lucide-react'

import Rich from '@/components/warranty/Rich'
import type { WarrantyExtra } from '@/sanity/lib/types'

/** Extras that have both a title and a body (both are required in the Studio; drafts may lack one) */
export const filledExtras = (extras?: WarrantyExtra[] | null) => (extras ?? []).filter((extra) => extra.title?.trim() && extra.body?.trim())

/** The line under the heading: the location's own intro, or the default (no owner name, no "team") */
export const extrasIntro = (locationName: string, intro?: string | null) =>
  intro?.trim() || `On top of the 2-Year Workmanship Warranty, ${locationName} includes these extras with every project.`

export const EXTRAS_HEADING = 'Your warranty, **and then some**'

// Same grid as the page's other cards, sized to the count: 1 full width, 2 and 4 in pairs, 3, 5 and 6 in threes
const GRID: Record<number, string> = { 1: '', 2: 'sm:grid-cols-2', 4: 'sm:grid-cols-2' }

/**
 * A location's own perks on top of the Painter1 warranty (Location → Warranty → Local warranty extras),
 * between "How covered repairs work" and the exclusions. Header like the exclusions section (orange
 * eyebrow, two-tone heading, intro), cards like the stat cards. Nothing at all renders without extras,
 * even when the intro is filled.
 */
export default function WarrantyExtras({
  locationName,
  intro,
  extras,
  beforeWhiteSection = false,
}: {
  locationName: string
  intro?: string | null
  extras?: WarrantyExtra[] | null
  /** The next section is white too (the exclusions): its own top padding is the gap, so none here */
  beforeWhiteSection?: boolean
}) {
  const items = filledExtras(extras)
  if (!items.length) return null
  const single = items.length === 1
  return (
    <section aria-labelledby="warranty-extras-heading" className={`bg-white pt-16 md:pt-24 ${beforeWhiteSection ? '' : 'pb-16 md:pb-24'}`}>
      <div className="mx-auto max-w-7xl px-4">
        <div className="mx-auto max-w-3xl text-center">
          <p className="text-sm font-bold tracking-[0.2em] text-cta uppercase">Only at {locationName}</p>
          <h2 id="warranty-extras-heading" className="mt-2 text-3xl font-extrabold tracking-tight text-balance sm:text-4xl md:text-5xl">
            <Rich text={EXTRAS_HEADING} accentClass="text-brand-blue-dark" />
          </h2>
          <p className="mt-4 text-lg text-slate-600">{extrasIntro(locationName, intro)}</p>
        </div>
        <ul className={`mt-10 grid gap-5 ${GRID[items.length] ?? 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {items.map((extra, i) => (
            <li key={extra._key ?? i} className={`rounded-2xl bg-mist p-6 md:p-7 ${single ? 'sm:flex sm:items-start sm:gap-6' : ''}`}>
              <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-blue-dark text-white">
                <BadgeCheck className="size-6" aria-hidden />
              </span>
              <div className={single ? 'mt-5 sm:mt-0' : 'mt-5'}>
                <h3 className="text-xl leading-tight font-extrabold tracking-tight text-ink">{extra.title!.trim()}</h3>
                <p className="mt-3 text-lg whitespace-pre-line text-slate-600">{extra.body!.trim()}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
