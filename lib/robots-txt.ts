// A robots.txt matcher with Googlebot's rules (RFC 9309 and Google's documentation): the group for the most
// specific user agent ("*" otherwise); of the rules matching the path and query, the longest wins, and Allow
// wins a tie; "*" matches any characters, a trailing "$" ends the URL; no matching rule: allowed.
// Used by robots.test.ts on our own robots.txt.

type Rule = { allow: boolean; pattern: string; test: RegExp }

const toRegExp = (pattern: string) => {
  const anchored = pattern.endsWith('$')
  const body = (anchored ? pattern.slice(0, -1) : pattern).split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')
  return new RegExp(`^${body}${anchored ? '$' : ''}`)
}

/** The rules of the group that applies to `agent` */
function groupFor(text: string, agent: string): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = []
  let current: { agents: string[]; rules: Rule[] } | undefined
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim()
    const match = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/)
    if (!match) continue
    const key = match[1].toLowerCase()
    const value = match[2].trim()
    if (key === 'user-agent') {
      if (!current || current.rules.length) groups.push((current = { agents: [], rules: [] }))
      current.agents.push(value.toLowerCase())
    } else if ((key === 'allow' || key === 'disallow') && current) {
      if (value) current.rules.push({ allow: key === 'allow', pattern: value, test: toRegExp(value) })
    }
  }
  const name = agent.toLowerCase()
  const named = groups.filter((group) => group.agents.some((a) => a !== '*' && name.startsWith(a)))
  return (named.length ? named : groups.filter((group) => group.agents.includes('*'))).flatMap((group) => group.rules)
}

/** Whether `agent` may fetch `url` (a path with its query, or a full URL) under the robots.txt `text` */
export function isAllowed(text: string, url: string, agent = 'Googlebot'): boolean {
  const target = url.startsWith('http') ? (({ pathname, search }) => pathname + search)(new URL(url)) : url
  let best: Rule | undefined
  for (const rule of groupFor(text, agent)) {
    if (!rule.test.test(target)) continue
    if (!best || rule.pattern.length > best.pattern.length || (rule.pattern.length === best.pattern.length && rule.allow && !best.allow)) best = rule
  }
  return best?.allow ?? true
}
