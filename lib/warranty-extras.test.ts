// node --test: the warranty page's "Extra from {location}" section renders only with extras
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import WarrantyExtras from '@/components/warranty/WarrantyExtras'

const render = (extras: Parameters<typeof WarrantyExtras>[0]['extras']) => renderToStaticMarkup(createElement(WarrantyExtras, { locationName: 'Painter1 of Columbus', extras }))

test('no extras: renders nothing (no heading, no wrapper)', () => {
  assert.equal(render(undefined), '')
  assert.equal(render(null), '')
  assert.equal(render([]), '')
  // Half-filled items (a draft) don't count either
  assert.equal(render([{ _key: 'a', title: 'Touch-ups', body: '  ' }, { _key: 'b', body: 'No title' }]), '')
})

test('with extras: heading with the location name, then each title and body', () => {
  const html = render([
    { _key: 'a', title: 'Columbus touch-up program', body: 'Two one-hour touch-up appointments per calendar year.' },
    { _key: 'b', title: 'Second perk', body: 'Line one\nLine two' },
    { _key: 'c', title: 'Skipped', body: '' },
  ])
  assert.match(html, /<section aria-labelledby="warranty-extras-heading"/)
  assert.match(html, /<h2 id="warranty-extras-heading"[^>]*>Extra from Painter1 of Columbus<\/h2>/)
  assert.deepEqual([...html.matchAll(/<h3[^>]*>([^<]*)<\/h3>/g)].map((m) => m[1]), ['Columbus touch-up program', 'Second perk'])
  assert.match(html, /<p class="mt-3 whitespace-pre-line text-slate-600">Two one-hour touch-up appointments per calendar year\.<\/p>/)
  assert.ok(html.includes('Line one\nLine two'))
  assert.ok(!html.includes('Skipped'))
})

test('text is escaped, never HTML', () => {
  const html = render([{ _key: 'a', title: '<b>Bold</b>', body: 'a & b' }])
  assert.ok(html.includes('&lt;b&gt;Bold&lt;/b&gt;') && html.includes('a &amp; b'))
})
