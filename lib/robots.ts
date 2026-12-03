// robots.txt rules for the production domain (app/robots.ts). Every painter1.com path except ours is still
// WordPress (lib/wordpress-proxy.ts) and this file replaces its robots.txt, so WordPress's rules are kept.
// Googlebot picks the longest matching rule, and Allow wins a tie. Tested in robots.test.ts.

/** WordPress's own rules (Yoast block of www.painter1.com/robots.txt, Oct 30, 2026) */
export const WORDPRESS_DISALLOW = ['/*?*', '/?*', '*/page/*']

/**
 * Static files with a query string: Vercel adds ?dpl=<deployment> to our files (logos, fonts), WordPress adds
 * ?ver= to its CSS and JS. Each "/*.ext?" rule (7+ characters) is longer than "/*?*" (4), so these stay
 * fetchable for rendering; query-string pages (searches, filters, feeds) stay blocked.
 */
const STATIC_EXTENSIONS = ['svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'ico', 'css', 'js', 'woff', 'woff2', 'ttf']
export const STATIC_WITH_QUERY = STATIC_EXTENSIONS.map((ext) => `/*.${ext}?`)

export const PRODUCTION_RULES = {
  userAgent: '*',
  // WordPress's default admin rule: admin-ajax.php is what front-end forms post to
  allow: ['/', '/_next/', '/sanity-img/', ...STATIC_WITH_QUERY, '/wp-admin/admin-ajax.php'],
  disallow: ['/studio', '/wp-admin/', ...WORDPRESS_DISALLOW],
}
