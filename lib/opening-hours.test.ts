// node --test: Studio business hours → schema.org OpeningHoursSpecification
import assert from 'node:assert/strict'
import { test } from 'node:test'

import { openingHours, parseHoursLine } from './opening-hours.ts'

const spec = (dayOfWeek: string[], opens: string, closes: string) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek, opens, closes })
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

test('the footer format, as Studio holds it', () => {
  assert.deepEqual(openingHours(['Monday–Friday: 9:00 AM – 5:00 PM', 'Saturday: Closed', 'Sunday: Closed']), [spec(WEEKDAYS, '09:00', '17:00')])
  assert.deepEqual(parseHoursLine('Monday–Friday: 8:00 AM – 6:00 PM'), spec(WEEKDAYS, '08:00', '18:00'))
})

test('other ways of writing it', () => {
  assert.deepEqual(parseHoursLine('Mon-Fri 8am to 5pm'), spec(WEEKDAYS, '08:00', '17:00'))
  assert.deepEqual(parseHoursLine('Saturday: 9 AM - 12:30 PM'), spec(['Saturday'], '09:00', '12:30'))
  assert.deepEqual(parseHoursLine('Monday, Wednesday & Friday: 7:30 a.m. – 4 p.m.'), spec(['Monday', 'Wednesday', 'Friday'], '07:30', '16:00'))
  assert.deepEqual(parseHoursLine('Tuesday through Thursday: 12 PM – 8 PM'), spec(['Tuesday', 'Wednesday', 'Thursday'], '12:00', '20:00'))
})

test('closed, unreadable or empty: left out', () => {
  assert.equal(parseHoursLine('Sunday: Closed'), undefined)
  assert.equal(parseHoursLine('Monday–Friday: 8:00 AM – 5:00 PM5012 Trembath Ln'), undefined)
  assert.equal(parseHoursLine('By appointment'), undefined)
  assert.equal(parseHoursLine('Friday–Monday: 9 AM – 5 PM'), undefined)
  assert.equal(parseHoursLine('Monday: 5 PM – 9 AM'), undefined)
  assert.equal(openingHours(['Saturday: Closed']), undefined)
  assert.equal(openingHours(undefined), undefined)
})
