// Studio "Business hours" (free text, one line each, as the footer shows them) as schema.org
// OpeningHoursSpecification for the homepage's HousePainter. Understood: "Monday–Friday: 9:00 AM – 5:00 PM",
// "Saturday: 9 AM - 1 PM", "Mon-Fri 8am to 5pm", "Monday, Wednesday: …". "Closed" lines and lines it can't
// read are left out (a day without a specification counts as closed). Tested in opening-hours.test.ts.

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
type Day = (typeof DAYS)[number]

const dayOf = (word: string): Day | undefined => DAYS.find((day) => day.toLowerCase().startsWith(word.toLowerCase().slice(0, 3)) && word.length >= 3)

/** "9:00 AM", "9am", "17:30" → "09:00" / "17:30" */
function time(text: string): string | undefined {
  const match = text.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])?\.?\s*m?\.?$/i)
  if (!match) return undefined
  let hour = Number(match[1])
  const minute = Number(match[2] ?? 0)
  const half = match[3]?.toLowerCase()
  if (half) {
    if (hour < 1 || hour > 12) return undefined
    hour = (hour % 12) + (half === 'p' ? 12 : 0)
  }
  if (hour > 23 || minute > 59) return undefined
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** "Monday–Friday", "Mon - Fri", "Monday, Wednesday", "Saturday" → the days, or undefined */
function days(text: string): Day[] | undefined {
  const result: Day[] = []
  for (const part of text.split(/\s*(?:,|&|\band\b)\s*/i).filter(Boolean)) {
    const [from, to, extra] = part.split(/\s*(?:[–—-]|\bto\b|\bthrough\b|\bthru\b)\s*/i)
    if (extra !== undefined) return undefined
    const first = dayOf(from)
    const last = to === undefined ? first : dayOf(to)
    if (!first || !last) return undefined
    const start = DAYS.indexOf(first)
    const end = DAYS.indexOf(last)
    if (end < start) return undefined
    result.push(...DAYS.slice(start, end + 1))
  }
  return result.length ? result : undefined
}

export type OpeningHoursSpecification = { '@type': 'OpeningHoursSpecification'; dayOfWeek: Day[]; opens: string; closes: string }

/** One line → its specification, or undefined for "Closed" and anything unreadable */
export function parseHoursLine(line: string): OpeningHoursSpecification | undefined {
  const match = line.trim().match(/^([A-Za-z ,&–—-]+?)\s*:?\s+(\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?)\s*(?:[–—-]|\bto\b)\s*(\d{1,2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?)$/i)
  if (!match) return undefined
  const dayOfWeek = days(match[1].replace(/:$/, ''))
  const opens = time(match[2])
  const closes = time(match[3])
  if (!dayOfWeek || !opens || !closes || closes <= opens) return undefined
  return { '@type': 'OpeningHoursSpecification', dayOfWeek, opens, closes }
}

/** All readable lines; undefined when none (no openingHoursSpecification in the markup) */
export function openingHours(lines: string[] | undefined): OpeningHoursSpecification[] | undefined {
  const specs = (lines ?? []).flatMap((line) => parseHoursLine(line) ?? [])
  return specs.length ? specs : undefined
}
