// Todo item 5: compares <DCN_PROBE_OUT>/events/run.json (event-run.mjs) with the skills (doc-events.mjs) and events.md.
// usage: node event-compare.mjs [run.json] [--json]   writes <DCN_PROBE_OUT>/events/report.md
import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'

const skills = new URL('../../', import.meta.url).pathname
const run = JSON.parse(readFileSync(process.argv.slice(2).find(arg => arg.endsWith('.json')) || (process.env.DCN_PROBE_OUT || '/tmp/dcn-probes') + '/events' + '/run.json', 'utf8'))
const { components } = JSON.parse(execFileSync(process.execPath, [new URL('./doc-events.mjs', import.meta.url).pathname, skills], { maxBuffer: 1 << 26 }).toString())

// events.md: event → { cat, by, listened }
const categories = new Map()
let cat = null
for (const line of readFileSync(`${skills}/dcn-core/references/events.md`, 'utf8').split('\n')) {
  const heading = line.match(/^## `(\w+)`/)
  if (heading) { cat = heading[1]; continue }
  const row = line.match(/^\| `([^`]+)` \| ([^|]*) \| ([^|]*) \|/)
  if (cat && row) categories.set(row[1], { cat, by: row[2].trim(), listened: row[3].trim() })
}

// doc names with placeholders (`${timestamp}`, `<infoHash>`) and alternatives (`…-change|update`) → RegExp
const patterns = new Map()
const pattern = name => {
  if (!patterns.has(name)) {
    const source = name.split(/(\$\{[^}]+\}|<[^>]+>|\w+(?:\|\w+)+)/).map((part, i) => i % 2
      ? (part.includes('|') ? `(?:${part})` : '.*')
      : part.replace(/[.*+?^${}()[\]\\]/g, '\\$&')).join('')
    patterns.set(name, new RegExp(`^${source}$`))
  }
  return patterns.get(name)
}
const matches = (name, type) => name === type || pattern(name).test(type)
const categoryOf = type => categories.get(type) || [...categories].find(([name]) => matches(name, type))?.[1]
const fileOf = frame => frame.replace(/:\d+$/, '')
const docByFile = new Map()
components.forEach(c => c.files.forEach(file => docByFile.set(file, c)))
const isController = file => /\/controllers\/|EventDrivenYjs\.js$|\/(FetchHtml|FetchCss|FetchModules|Router)\.js$/.test(file)
// the component file that made the call: first stack frame that is a documented component file
const ownerOf = files => files.map(fileOf).find(file => docByFile.has(file)) || null
const firstFrame = files => files[0] ? fileOf(files[0]) : null

// expected target kinds for a doc "On" cell
function expected (on, c, event) {
  // per-event targets in one cell, e.g. "base `Dialog`: itself … (`click`, `close-dialog`), `document` (`keyup`)"
  for (const [, target, events] of on.matchAll(/(`globalEventTarget`|`document\.body`|`document`|`self`|itself[^(`]*)\s*\(([^)]*)\)/g)) {
    if (event && events.includes(`\`${event}\``)) return expected(target.trim(), c)
  }
  if (/`globalEventTarget`|activeRoute/.test(on)) return ['page', 'body']
  if (/^`self`/.test(on)) return ['window']
  if (/^`document\.body`/.test(on)) return ['body']
  if (/^`document`$/.test(on)) return ['document']
  if (/^itself/.test(on)) return ['host']
  return ['internal'] // child nodes, shadow root, base classes: anywhere in or on the component
}
const kindFor = (add, c) => {
  const t = add.target
  if (t.kind === 'element' && t.tag === c.tag) return 'host'
  if (['window', 'document', 'body', 'page'].includes(t.kind)) return t.kind
  if (t.host === c.tag || t.kind === 'shadow') return 'internal'
  return t.kind === 'element' ? 'element' : t.kind
}

const lines = []
const say = line => lines.push(line)
say(`# Event check (todo item 5), Chromium\n\nRun: ${run.actions.filter(a => a.ok).length}/${run.actions.length} steps ok, page errors ${run.errors.length}. ${run.actions.filter(a => !a.ok).map(a => `${a.name}: ${a.error}`).join('; ')}\n`)

// --- 2: listeners -------------------------------------------------------------
const rows = { ok: [], wrong: [], unseen: [] }
for (const c of components) {
  for (const l of c.listens) {
    // attached from the component's file (anywhere in the stack: base classes run inside its lifecycle), or on / inside its element
    const adds = run.adds.filter(a => matches(l.event, a.type) && (a.files.some(f => c.files.includes(fileOf(f))) || (c.tag && (a.target.tag === c.tag || a.target.host === c.tag))))
    const want = expected(l.on, c, l.event)
    const kinds = [...new Set(adds.map(a => kindFor(a, c)))]
    const entry = { doc: c.doc, tag: c.tag, event: l.event, on: l.on, want: want.join('|'), seen: kinds.join('|') || '–' }
    if (!adds.length) rows.unseen.push(entry)
    else if (kinds.some(kind => want.includes(kind) || (want.includes('internal') && ['host', 'element', 'internal'].includes(kind)))) rows.ok.push(entry)
    else rows.wrong.push(entry)
  }
}
say(`## Listeners: ${rows.ok.length} ok, ${rows.wrong.length} on another target, ${rows.unseen.length} not attached in this run\n`)
say('### On another target than documented\n\n| Doc | Event | Doc "On" | Seen on |\n|---|---|---|---|')
rows.wrong.forEach(r => say(`| ${r.doc} | \`${r.event}\` | ${r.on} | ${r.seen} |`))
say('\n### Not attached in this run\n\n| Doc | Event | Doc "On" |\n|---|---|---|')
rows.unseen.forEach(r => say(`| ${r.doc} | \`${r.event}\` | ${r.on} |`))

// undocumented: attached by a documented component file, type not in its Listens to
const undocumented = new Map()
for (const a of run.adds) {
  const file = firstFrame(a.files)
  const c = docByFile.get(file)
  if (!c || c.listens.some(l => matches(l.event, a.type))) continue
  const key = `${c.doc}|${a.type}|${kindFor(a, c)}`
  if (!undocumented.has(key)) undocumented.set(key, { doc: c.doc, type: a.type, target: a.target.kind === 'element' ? `${a.target.tag}${a.target.id ? '#' + a.target.id : ''}` : a.target.kind, at: a.files[0] })
}
say(`\n### Attached but not in the doc's Listens to (${undocumented.size})\n\n| Doc | Event | Target | At |\n|---|---|---|---|`)
;[...undocumented.values()].sort((x, y) => x.doc.localeCompare(y.doc)).forEach(u => say(`| ${u.doc} | \`${u.type}\` | ${u.target} | \`${u.at}\` |`))

// --- 3: dispatches ------------------------------------------------------------
// without the probe's own dispatches (Playwright internals, test clicks: no page file in the stack)
const custom = run.dispatches.filter(d => d.ctor === 'CustomEvent' && !d.type.startsWith('__playwright') && d.files.length)
const byType = new Map()
custom.forEach(d => {
  if (!byType.has(d.type)) byType.set(d.type, [])
  byType.get(d.type).push(d)
})
const seen = name => [...byType.keys()].some(type => matches(name, type))
const missing = []
const wrongCat = []
for (const [type, list] of byType) {
  const owners = [...new Set(list.map(d => ownerOf(d.files) || firstFrame(d.files) || '?'))]
  const info = categoryOf(type)
  if (!info) { missing.push({ type, owners }); continue }
  const views = owners.filter(file => !isController(file))
  const controllers = owners.filter(file => isController(file))
  if (['dev', 'answer'].includes(info.cat) && views.length) wrongCat.push({ type, cat: info.cat, note: `dispatched by view ${views.join(', ')}` })
  if (['user', 'ui'].includes(info.cat) && !views.length && controllers.length) wrongCat.push({ type, cat: info.cat, note: `only controllers in this run: ${controllers.join(', ')}` })
}
say(`\n## Dispatches: ${byType.size} distinct CustomEvent types\n\n### Not in events.md (${missing.length})\n\n| Event | Dispatched from |\n|---|---|`)
missing.forEach(m => say(`| \`${m.type}\` | ${m.owners.map(o => `\`${o}\``).join(', ')} |`))
say(`\n### Category vs. dispatching file (${wrongCat.length})\n\n| Event | Cat. | Note |\n|---|---|---|`)
wrongCat.forEach(w => say(`| \`${w.type}\` | \`${w.cat}\` | ${w.note} |`))
const unseen = components.flatMap(c => c.dispatches.filter(d => !seen(d.event)).map(d => ({ doc: c.doc, ...d })))
say(`\n### "Dispatches on its own" not seen in this run (${unseen.length})\n\n| Doc | Event | When |\n|---|---|---|`)
unseen.forEach(u => say(`| ${u.doc} | \`${u.event}\` | ${u.when} |`))
const others = run.dispatches.filter(d => d.ctor !== 'CustomEvent' && d.files.length)
say(`\n### Non-CustomEvent dispatches (${others.length})\n\n| Event | Ctor | Target | At |\n|---|---|---|---|`)
others.forEach(o => say(`| \`${o.type}\` | ${o.ctor} | ${o.target.tag || o.target.kind} | \`${o.files[0] || '–'}\` |`))

// --- 4: lifecycle -------------------------------------------------------------
const sum = snapshot => {
  const out = new Map()
  ;(snapshot || []).forEach(e => out.set(`${e.target} ${e.type}`, (out.get(`${e.target} ${e.type}`) || 0) + e.n))
  return out
}
const grow = []
const [b1, b2] = [sum(run.live.back1), sum(run.live.back2)]
for (const [key, n] of b2) if (n > (b1.get(key) || 0)) grow.push(`${key}: ${b1.get(key) || 0} → ${n}`)
say(`\n## Lifecycle: listeners on window / document / body / pages that grew from the 1st to the 2nd route round trip (${grow.length})\n`)
grow.forEach(g => say(`- ${g}`))
const away = sum(run.live.away2)
const stay = [...away].filter(([key]) => /^p-chat /.test(key))
say(`\nWhile routed away, still live on p-chat: ${stay.map(([key, n]) => `\`${key.slice(7)}\` (${n})`).join(', ') || 'none'}`)
const before = sum(run.live.before)
say(`\nOn window / document / body, removed while routed away: ${[...before.keys()].filter(key => /^(window|body|document) /.test(key) && !away.has(key)).map(key => `\`${key}\``).join(', ') || 'none'}`)

writeFileSync((process.env.DCN_PROBE_OUT || '/tmp/dcn-probes') + '/events' + '/report.md', lines.join('\n') + '\n')
console.log(`listeners ok ${rows.ok.length}, other target ${rows.wrong.length}, unseen ${rows.unseen.length}, undocumented ${undocumented.size}; dispatch types ${byType.size}, not in events.md ${missing.length}, category flags ${wrongCat.length}, own dispatches unseen ${unseen.length}; lifecycle growth ${grow.length}`)
