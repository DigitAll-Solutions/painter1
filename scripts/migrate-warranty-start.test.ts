// node --test: the warranty's start date moves from "agreement signed and dated" to "project completed"
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { OLD_MEANING, REWRITES, leftovers, warrantyStartPatch } from './migrate-warranty-start.ts'

const today = {
  covered: [
    'Our warranty is for a period of **2 years, or 24 months**, from the date that the original agreement was signed and dated.',
    'Peeling, blistering or flaking of paint we applied.',
  ],
  stats: [
    { _key: 'stat01', title: '24 months', body: 'From the date your original agreement was signed and dated.' },
    { _key: 'stat02', title: 'Labor', body: 'Covered repairs at no labor charge.' },
  ],
}

test('rewrites both old sentences to the exact new wording, nothing else', () => {
  assert.deepEqual(warrantyStartPatch(today), {
    'covered[0]': 'The warranty offered at Painter1 is for a period of **2 years, or 24 months**, from the date the project is completed.',
    'stats[_key=="stat01"].body': 'From the date the project is completed.',
  })
})

test('the new wording, without the bold markup, is exactly what Rick asked for', () => {
  const plain = Object.values(REWRITES).map((text) => text.replaceAll('**', ''))
  assert.deepEqual(plain, ['The warranty offered at Painter1 is for a period of 2 years, or 24 months, from the date the project is completed.', 'From the date the project is completed.'])
  for (const text of plain) assert.ok(!OLD_MEANING.test(text), text)
})

test('a re-run changes nothing; edited old wording is reported, not rewritten', () => {
  const after = { covered: [REWRITES[today.covered[0]], today.covered[1]], stats: [{ ...today.stats[0], body: REWRITES[today.stats[0].body] }, today.stats[1]] }
  assert.deepEqual(warrantyStartPatch(after), {})
  assert.deepEqual(leftovers(after, {}), [])
  const edited = { covered: ['Our warranty lasts 24 months from the date the original agreement was signed.'], stats: [] }
  assert.deepEqual(warrantyStartPatch(edited), {})
  assert.deepEqual(leftovers(edited, {}), ['covered[0]'])
  assert.deepEqual(warrantyStartPatch({}), {})
})
