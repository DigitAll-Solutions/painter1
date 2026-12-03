import type { MetadataRoute } from 'next'
import { headers } from 'next/headers'

import { isProductionHost } from '@/lib/indexing'
import { PRODUCTION_RULES } from '@/lib/robots'
import { absoluteUrl } from '@/lib/site'

// Keyed on the host: the production domain is crawlable (rules in lib/robots.ts); painter1.vercel.app,
// previews and staging hosts disallow everything (lib/indexing.ts), so the staging copy never gets indexed.
export default async function robots(): Promise<MetadataRoute.Robots> {
  if (!isProductionHost((await headers()).get('host'))) return { rules: { userAgent: '*', disallow: '/' } }
  return {
    rules: PRODUCTION_RULES,
    // Ours (live locations) and WordPress's (Xagio SEO's index, as in the live site's Link rel="sitemap" header)
    sitemap: [absoluteUrl('/sitemap.xml'), absoluteUrl('/sitemap-xag.xml')],
  }
}
