import { BadgeCheck } from 'lucide-react'

import type { WarrantyExtra } from '@/sanity/lib/types'

/** Extras that have both a title and a body (both are required in the Studio; drafts may lack one) */
export const filledExtras = (extras?: WarrantyExtra[] | null) => (extras ?? []).filter((extra) => extra.title?.trim() && extra.body?.trim())

/**
 * A location's own perks on top of the Painter1 warranty (Location → Warranty → Local warranty extras).
 * The Painter1 terms above it stay global; nothing renders without extras.
 */
export default function WarrantyExtras({ locationName, extras }: { locationName: string; extras?: WarrantyExtra[] | null }) {
  const items = filledExtras(extras)
  if (!items.length) return null
  return (
    <section aria-labelledby="warranty-extras-heading" className="border-t border-slate-200 bg-white py-16 md:py-20">
      <div className="mx-auto max-w-7xl px-4">
        <h2 id="warranty-extras-heading" className="text-center text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">
          Extra from {locationName}
        </h2>
        <ul className={`mt-10 grid gap-5 ${items.length === 1 ? 'mx-auto max-w-3xl' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
          {items.map((extra, i) => (
            <li key={extra._key ?? i} className="rounded-2xl bg-mist p-6 md:p-7">
              <span className="flex size-12 items-center justify-center rounded-xl bg-brand-blue-dark text-white">
                <BadgeCheck className="size-6" aria-hidden />
              </span>
              <h3 className="mt-5 text-xl leading-tight font-extrabold tracking-tight text-ink">{extra.title!.trim()}</h3>
              <p className="mt-3 whitespace-pre-line text-slate-600">{extra.body!.trim()}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
