// Trusted CLI for key roles. Paste the key's copied metadata (keys dialog → copy icon) and name the role.
// Usage: node role-cli.mjs list
//        node role-cli.mjs <role|none> '<{"keyEpoch":"…","publicName":"…"}>'
// Registry file: DCN_AGENT_ROLES (see roles.mjs).
import { loadRoles, setRole, tasks } from './roles.mjs'

const [role, key] = process.argv.slice(2)
if (!role || role === 'list') {
  const keys = loadRoles()
  const known = tasks()
  for (const [keyEpoch, entry] of Object.entries(keys)) console.log(entry.role.padEnd(6), entry.publicName || '', keyEpoch, `(tasks: ${known[entry.role]?.join(', ') || 'none'})`)
  if (!Object.keys(keys).length) console.log('no roles set')
} else {
  try {
    const result = setRole(role, key)
    console.log(role === 'none' ? 'removed' : 'set', result.role, result.publicName || '', result.keyEpoch)
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}
