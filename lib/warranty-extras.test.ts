// node --test: the warranty page's local extras section ("Only at {location}") renders only with extras
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import WarrantyExtras from '@/components/warranty/WarrantyExtras'
import type { WarrantyExtra } from '@/sanity/lib/types'

const NAME = 'Painter1 of Columbus'
const render = (extras?: WarrantyExtra[] | null, intro?: string | null) => renderToStaticMarkup(createElement(WarrantyExtras, { locationName: NAME, intro, extras }))
const perk = (n: number): WarrantyExtra => ({ _key: `k${n}`, title: `Perk ${n}`, body: `Body ${n}.` })
const text = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}[^>]*>(.*?)</${tag}>`, 'gs'))].map((m) => m[1].replace(/<[^>]+>/g, ''))

test('empty: renders nothing (no eyebrow, heading, intro or wrapper)', () => {
  assert.equal(render(undefined), '')
  assert.equal(render(null), '')
  assert.equal(render([]), '')
  // Half-filled items (a draft) don't count either
  assert.equal(render([{ _key: 'a', title: 'Touch-ups', body: '  ' }, { _key: 'b', body: 'No title' }]), '')
})

test('intro filled but no extras: still renders nothing', () => {
  assert.equal(render([], 'On top of the 2-Year Workmanship Warranty, our crew adds more.'), '')
  assert.equal(render(undefined, 'Some intro'), '')
})

test('filled, default intro: eyebrow, two-tone heading, default line, then each extra', () => {
  const html = render([
    { _key: 'a', title: 'Columbus touch-up program', body: 'Two one-hour touch-up appointments per calendar year.' },
    { _key: 'b', title: 'Second perk', body: 'Line one\nLine two' },
    { _key: 'c', title: 'Skipped', body: '' },
  ])
  assert.match(html, /<section aria-labelledby="warranty-extras-heading"/)
  // Eyebrow: the name as written (it already says "Painter1 of"); CSS uppercases it like the other eyebrows
  assert.match(html, /<p class="text-sm font-bold tracking-\[0\.2em\] text-cta uppercase">Only at Painter1 of Columbus<\/p>/)
  // Heading: "and then some" in the accent tone, like "Warranty **exclusions**"
  assert.match(html, /<h2 id="warranty-extras-heading"[^>]*>Your warranty, <span class="text-brand-blue-dark">and then some<\/span><\/h2>/)
  assert.ok(html.includes('<p class="mt-4 text-lg text-slate-600">On top of the 2-Year Workmanship Warranty, Painter1 of Columbus includes these extras with every project.</p>'))
  assert.deepEqual(text(html, 'h3'), ['Columbus touch-up program', 'Second perk'])
  assert.ok(html.includes('Line one\nLine two'))
  assert.ok(!html.includes('Skipped'))
  // Default intro: no owner name, no "team"
  assert.ok(!/team|Patrick/i.test(html))
})

test('filled, custom intro: the location intro replaces the default', () => {
  const intro = "On top of the 2-Year Workmanship Warranty, Patrick's team includes a touch-up program with every Columbus project."
  const html = render([perk(1)], `  ${intro}  `)
  assert.ok(html.includes(`<p class="mt-4 text-lg text-slate-600">${intro.replace("'", '&#x27;')}</p>`))
  assert.ok(!html.includes('includes these extras with every project'))
})

test('grid: full width for 1, pairs for 2 and 4, threes for 3, 5 and 6', () => {
  const grid = (n: number) => render(Array.from({ length: n }, (_, i) => perk(i + 1))).match(/<ul class="([^"]*)"/)![1].trim()
  assert.equal(grid(1), 'mt-10 grid gap-5')
  assert.equal(grid(2), 'mt-10 grid gap-5 sm:grid-cols-2')
  assert.equal(grid(4), 'mt-10 grid gap-5 sm:grid-cols-2')
  for (const n of [3, 5, 6]) assert.equal(grid(n), 'mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3')
  assert.equal(text(render(Array.from({ length: 6 }, (_, i) => perk(i + 1))), 'h3').length, 6)
})

test('padding: no bottom padding before another white section (the exclusions), full padding otherwise', () => {
  const section = (beforeWhiteSection: boolean) =>
    renderToStaticMarkup(createElement(WarrantyExtras, { locationName: NAME, extras: [perk(1)], beforeWhiteSection })).match(/<section[^>]*class="([^"]*)"/)![1].trim()
  assert.equal(section(true), 'bg-white pt-16 md:pt-24')
  assert.equal(section(false), 'bg-white pt-16 md:pt-24 pb-16 md:pb-24')
})

test('text is escaped, never HTML', () => {
  const html = render([{ _key: 'a', title: '<b>Bold</b>', body: 'a & b' }], '<i>x</i>')
  assert.ok(html.includes('&lt;b&gt;Bold&lt;/b&gt;') && html.includes('a &amp; b') && html.includes('&lt;i&gt;x&lt;/i&gt;'))
})
