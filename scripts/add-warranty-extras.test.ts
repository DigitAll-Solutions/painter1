// node --test: prepared warranty extras fit the Studio limits
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { EXTRAS, INTROS, INTRO_MAX, validExtras, validIntro, type Extra } from './add-warranty-extras.ts'

test('every prepared location fits the Studio limits; Columbus has its one approved extra', () => {
  for (const [slug, extras] of Object.entries(EXTRAS)) assert.deepEqual(validExtras(extras), [], slug)
  assert.deepEqual(EXTRAS.columbus.map((extra) => extra.title), ['Columbus touch-up program'])
})

test('limits: max 6, title 1–60, body 1–400, unique keys', () => {
  const extra = (n: number, title = `Perk ${n}`, body = 'Body.'): Extra => ({ _key: `k${n}`, _type: 'warrantyExtra', title, body })
  assert.deepEqual(validExtras([1, 2, 3, 4, 5, 6].map((n) => extra(n))), [])
  assert.equal(validExtras([1, 2, 3, 4, 5, 6, 7].map((n) => extra(n))).length, 1)
  assert.equal(validExtras([extra(1, 'x'.repeat(61))]).length, 1)
  assert.equal(validExtras([extra(1, 'ok', 'x'.repeat(401))]).length, 1)
  assert.equal(validExtras([extra(1, ' ', '')]).length, 2)
  assert.equal(validExtras([extra(1), { ...extra(2), _key: 'k1' }]).length, 1)
})

test('intros: Columbus has its approved intro; 1–220 characters', () => {
  for (const [slug, intro] of Object.entries(INTROS)) assert.deepEqual(validIntro(intro), [], slug)
  assert.equal(INTROS.columbus, "On top of the 2-Year Workmanship Warranty, Patrick's team includes a touch-up program with every Columbus project.")
  assert.deepEqual(validIntro(undefined), [])
  assert.equal(validIntro('x'.repeat(INTRO_MAX)).length, 0)
  assert.equal(validIntro('x'.repeat(INTRO_MAX + 1)).length, 1)
  assert.equal(validIntro('  ').length, 1)
})
