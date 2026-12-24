// Parses the DCN skills' component references: header (Tag, File, Listens on) plus the "Listens to" and
// "Dispatches on its own" tables, one entry per event name.
// usage: node doc-events.mjs [skills dir] [--on]   (--on: print the distinct "On" values only)
// output: JSON { components: [{ doc, tag, file, listensOn, listens: [{ cat, event, on, row }], dispatches: [{ cat, event, when }] }] }
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, relative } from 'node:path'

const skills = process.argv.slice(2).find(arg => !arg.startsWith('--')) || new URL('../../', import.meta.url).pathname
const ticks = cell => [...cell.matchAll(/`([^`]+)`/g)].map(match => match[1].replace(/\\\|/g, '|'))
const cells = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(cell => cell.trim())

// first table after the line that starts with `**<title>**`
function table (lines, title) {
  const start = lines.findIndex(line => line.startsWith(`**${title}**`))
  if (start === -1) return { missing: true, rows: [] }
  if (/^\*\*[^*]+:\*\*/.test(lines[start])) return { none: lines[start], rows: [] }
  let i = start + 1
  while (i < lines.length && !lines[i].startsWith('|')) {
    if (lines[i].startsWith('**')) return { missing: true, rows: [] }
    i++
  }
  const head = cells(lines[i]).map(cell => cell.replace(/\[([^\]]+)\]\([^)]*\)/, '$1').replace(/`/g, ''))
  const rows = []
  for (i += 2; i < lines.length && lines[i].startsWith('|'); i++) {
    const row = cells(lines[i])
    rows.push(Object.fromEntries(head.map((key, n) => [key, row[n] || ''])))
  }
  return { rows }
}

const components = []
for (const skill of readdirSync(skills)) {
  const dir = join(skills, skill, 'references')
  if (skill === 'dcn-core' || !existsSync(dir)) continue
  for (const name of readdirSync(dir).filter(name => name.endsWith('.md'))) {
    const path = join(dir, name)
    const lines = readFileSync(path, 'utf8').split('\n')
    const header = Object.fromEntries(table(['**h**', ...lines.slice(1)], 'h').rows.map(row => [row.Key, row.Value]))
    const listens = table(lines, 'Listens to')
    const dispatches = table(lines, 'Dispatches on its own')
    components.push({
      doc: relative(skills, path),
      tag: ticks(header.Tag || '')[0] || null,
      files: ticks(header.File || ''),
      listensOn: header['Listens on'] || '',
      listensNone: listens.none || (listens.missing ? 'missing' : null),
      listens: listens.rows.flatMap(row => ticks(row.Event).map(event => ({ cat: row['Cat.'], event, on: row.On, row: row.Event }))),
      dispatches: dispatches.rows.flatMap(row => ticks(row.Event).map(event => ({ cat: row['Cat.'], event, when: row.When })))
    })
  }
}

if (process.argv.includes('--on')) {
  const count = {}
  components.forEach(c => c.listens.forEach(l => { count[l.on] = (count[l.on] || 0) + 1 }))
  Object.entries(count).sort((a, b) => b[1] - a[1]).forEach(([on, n]) => console.log(String(n).padStart(4), on))
  console.log('no file:', components.filter(c => !c.files.length).map(c => c.doc).join(', '))
} else {
  console.log(JSON.stringify({ components }, null, 2))
}
