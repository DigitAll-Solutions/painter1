// node --test: the homepage owner card shows "Owner background" then "Owner personal line", exactly as written,
// with no generated "how they work" sentences (Rick, Dec 8). The process strip's on-site step uses the Studio
// pronoun, or the owner's first name when none is set, never a guessed "his".
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { backgroundParagraphs, onSiteStep, ownerBody } from './owner-copy.ts'

const GENERATED = /every estimate|every job|walks it with you|project leads|personally review/i

test('owner card: background, then the personal line, as written; nothing generated', () => {
  const background = 'Keith opened Painter1 of Knoxville in 2020 after 23 years in home improvement. He walks every estimate himself.'
  const personal = 'Keith has lived in the Knoxville area his whole life.'
  assert.deepEqual(ownerBody({ ownerBackground: background, ownerPersonalLine: personal }), [background, personal])
  assert.deepEqual(ownerBody({ ownerBackground: 'First paragraph.\r\n\r\nSecond one.', ownerPersonalLine: undefined }), ['First paragraph.', 'Second one.'])
  assert.deepEqual(ownerBody({ ownerBackground: undefined, ownerPersonalLine: ` ${personal} ` }), [personal])
})

test('owner card: empty fields show nothing, never a stock sentence', () => {
  for (const body of [ownerBody({ ownerBackground: undefined, ownerPersonalLine: undefined }), ownerBody({ ownerBackground: ' \n\n ', ownerPersonalLine: '  ' })]) {
    assert.deepEqual(body, [])
  }
  assert.doesNotMatch(ownerBody({ ownerBackground: 'Owner story.', ownerPersonalLine: 'Lives nearby.' }).join(' '), GENERATED)
})

test('background paragraphs: split at blank lines, trimmed, empty → none', () => {
  assert.deepEqual(backgroundParagraphs(undefined), [])
  assert.deepEqual(backgroundParagraphs(' \n \n '), [])
  assert.deepEqual(backgroundParagraphs('One line\nsame paragraph.\n\n\nNext.'), ['One line\nsame paragraph.', 'Next.'])
})

test('process strip on-site step: the pronoun when set, the first name when not', () => {
  assert.equal(onSiteStep('he', 'Keith'), 'Keith checks in with you and the crew — you have his direct number.')
  assert.equal(onSiteStep('she', 'Ann'), 'Ann checks in with you and the crew — you have her direct number.')
  assert.equal(onSiteStep('they', 'Sam'), 'Sam checks in with you and the crew — you have their direct number.')
  assert.equal(onSiteStep(undefined, 'Keith'), "Keith checks in with you and the crew — you have Keith's direct number.")
})
