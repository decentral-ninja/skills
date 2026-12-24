// Counts live yjs key listeners (yjs-new-key / yjs-received-key / yjs-key-deleted) per snapshot in <DCN_PROBE_OUT>/events/run.json
import { readFileSync } from 'node:fs'

const { live } = JSON.parse(readFileSync(process.argv[2] || (process.env.DCN_PROBE_OUT || '/tmp/dcn-probes') + '/events/run.json', 'utf8'))
const names = ['yjs-new-key', 'yjs-received-key', 'yjs-key-deleted']
for (const [snapshot, entries] of Object.entries(live)) {
  const list = Array.isArray(entries) ? entries : Object.values(entries)
  const counts = names.map(name => `${name} ${list.filter(entry => JSON.stringify(entry).includes(`"${name}"`)).reduce((sum, entry) => sum + (Number(entry.n) || 1), 0)}`)
  console.log(snapshot, counts.join(', '))
}
