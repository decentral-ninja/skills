// Lists the native (non-custom) event types DCN attached in a recorded run, with targets and files, for the browser compatibility check.
// usage: node native-types.mjs [run.json]
import { readFileSync } from 'node:fs'

const run = JSON.parse(readFileSync(process.argv[2] || (process.env.DCN_PROBE_OUT || '/tmp/dcn-probes') + '/events' + '/run.json', 'utf8'))
// custom event names contain a dash or are known custom names; native DOM event names don't contain a dash
const custom = new Set(['open', 'close', 'route'])
const types = new Map()
for (const add of run.adds) {
  if (add.type.includes('-') || custom.has(add.type)) continue
  const target = add.target.kind === 'element' ? add.target.tag : add.target.kind === 'other' ? add.target.tag : add.target.kind
  if (!types.has(add.type)) types.set(add.type, new Set())
  types.get(add.type).add(`${target} @ ${(add.files[0] || '?').replace(/^src\/es\//, '')}`)
}
for (const [type, where] of [...types].sort()) console.log(`${type}: ${[...where].slice(0, 4).join('; ')}${where.size > 4 ? ` (+${where.size - 4})` : ''}`)
