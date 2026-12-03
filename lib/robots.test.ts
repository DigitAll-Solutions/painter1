// node --test: our production robots.txt under Googlebot's rules (longest match wins, Allow wins a tie).
// Googlebot can fetch every static file we serve, with or without Vercel's ?dpl= (Rich Results Test, Dec 3:
// the logos were blocked by WordPress's "/*?*"); query-string pages, wp-admin and the Studio stay blocked.
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { PRODUCTION_RULES } from './robots.ts'
import { isAllowed } from './robots-txt.ts'

/** The robots.txt text Next serves for these rules (app/robots.ts) */
const robotsTxt = (rules: { userAgent: string; allow?: string[]; disallow?: string[] }) =>
  [`User-Agent: ${rules.userAgent}`, ...(rules.allow ?? []).map((p) => `Allow: ${p}`), ...(rules.disallow ?? []).map((p) => `Disallow: ${p}`), '', 'Sitemap: https://www.painter1.com/sitemap.xml'].join('\n')
const TXT = robotsTxt(PRODUCTION_RULES)
const DPL = '?dpl=dpl_8XkYz123'

test('our static files: fetchable with or without ?dpl=', () => {
  for (const path of [
    `/painter1-logo.svg${DPL}`,
    `/painter1-logo-white.svg${DPL}`,
    '/painter1-logo.svg',
    `/favicon.png${DPL}`,
    `/warranty-graphic-B-fandeck.svg${DPL}`,
    `/_next/static/chunks/app/page-abc.js${DPL}`,
    `/_next/static/css/app.css${DPL}`,
    '/_next/static/media/plus-jakarta.woff2',
    '/_next/image?url=%2Fsanity-img%2Fimages%2Fabc.jpg&w=1080&q=75',
    '/sanity-img/images/al9no7gj/production/abc-1600x1200.jpg?w=800&auto=format',
    `/x.svg?v=2&dpl=dpl_abc`,
  ]) {
    assert.ok(isAllowed(TXT, path), path)
  }
})

test('our pages and WordPress pages and assets: fetchable', () => {
  for (const path of ['/knoxville', '/knoxville/exterior-painting', '/atlanta/', '/wp-content/themes/p1/style.css?ver=6.4.2', '/wp-includes/js/jquery/jquery.min.js?ver=3.7.1', '/wp-admin/admin-ajax.php']) {
    assert.ok(isAllowed(TXT, path), path)
  }
})

test('kept blocked: query-string pages, WordPress pagination, wp-admin, the Studio', () => {
  for (const path of [
    '/?s=paint',
    '/?p=123',
    '/atlanta/?s=cabinets',
    '/knoxville/our-work?service=interior',
    '/knoxville/free-estimate?service=exterior',
    '/blog/page/2/',
    '/wp-admin/',
    '/wp-admin/options.php',
    `/wp-admin/${DPL}`,
    '/wp-admin/load-styles.php?c=1&load=dashicons',
    '/wp-admin/css/login.min.css?ver=6.4',
    '/studio',
    '/studio/structure/location',
  ]) {
    assert.equal(isAllowed(TXT, path), false, path)
  }
})

test('the matcher follows Googlebot', () => {
  const txt = ['User-agent: *', 'Disallow: /*?*', 'Allow: /', 'Allow: /p', 'Disallow: /p', 'Disallow: /*.pdf$', '', 'User-agent: Googlebot-Image', 'Disallow: /'].join('\n')
  assert.equal(isAllowed(txt, '/logo.svg?dpl=1'), false, 'longest match: /*?* beats /')
  assert.equal(isAllowed(txt, '/page'), true, 'tie: Allow wins')
  assert.equal(isAllowed(txt, '/files/a.pdf'), false, '$ ends the URL')
  assert.equal(isAllowed(txt, '/files/a.pdf.html'), true)
  assert.equal(isAllowed(txt, 'https://www.painter1.com/x?y'), false, 'full URLs: path and query')
  assert.equal(isAllowed(txt, '/anything', 'Googlebot-Image'), false, 'most specific agent group')
  assert.equal(isAllowed('User-agent: *\nDisallow:', '/x'), true, 'empty Disallow allows')
  assert.equal(isAllowed('User-agent: *\nDisallow: /', '/painter1-logo.svg'), false, 'staging: nothing')
})

test('the Rich Results Test URLs from Dec 3 were blocked by the old rules, and are not now', () => {
  const old = robotsTxt({ userAgent: '*', allow: ['/', '/_next/', '/sanity-img/'], disallow: ['/studio', '/*?*', '/?*', '*/page/*'] })
  for (const url of [`https://www.painter1.com/painter1-logo.svg${DPL}`, `https://www.painter1.com/painter1-logo-white.svg${DPL}`]) {
    assert.equal(isAllowed(old, url), false, `old: ${url}`)
    assert.equal(isAllowed(TXT, url), true, `new: ${url}`)
  }
})
