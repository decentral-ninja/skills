// The agent's role registry (AGENTS.md 3b): DCN knows keys, not roles; roles are the agent's construct, agreed with its human in
// the onboarding, not part of DCN. A role binds to a key's keyEpoch; the registry is a JSON file in the trusted environment (never
// in the CRDT): { "tasks": { <role>: [<task>, …] }?, "keys": { <keyEpoch>: { role, publicName, set } } }. Set by the authorized
// user: CLI (role-cli.mjs, paste the key's copied metadata from the keys dialog, chat Key.js:333: { keyEpoch, publicName }) or in
// DCN with `role <role> <copied metadata>` encrypted with a key whose role allows `role`.
// Above every role: the constitution (AGENTS.md); no role reaches c-chat / c-users types, doc-wide commands, origin storage.
// File: DCN_AGENT_ROLES, default roles.json next to the agent's profile (DCN_AGENT_PROFILE).
import { existsSync, readFileSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'

export const ROLES_FILE = resolve(process.env.DCN_AGENT_ROLES || `${process.env.DCN_AGENT_PROFILE || 'agent-profile'}-roles.json`)

/**
 * Example roles: what each allows (tasks the agent runs for a message encrypted with a key of that role). Replace them with your own
 * in the registry's "tasks". Tasks the scripts check: approve, delete-for, role, room, and for the driver (dcn-platform-runtime)
 * prompt, driver; the rest is up to the agent (e.g. internet-search).
 */
export const EXAMPLE_TASKS = {
  // room: open / close room tabs; prompt: the message is a task for the agent's main session (driver), so only for roles you and
  // your human gave full access (AGENTS.md 3b, step 6); driver: stop / restart the driver
  admin: ['approve', 'delete-for', 'role', 'answer-key-requests', 'key', 'room', 'prompt', 'driver'],
  chat: [], // chat only: write and read messages, no tasks
  'chat-internet': ['internet-search'], // chat, plus let the agent search the internet
  read: [] // read only
}

const load = () => {
  try { return existsSync(ROLES_FILE) ? JSON.parse(readFileSync(ROLES_FILE, 'utf8')) : {} } catch (error) { return {} }
}
/** @return {Record<string, string[]>} role → tasks */
export const tasks = () => load().tasks || EXAMPLE_TASKS

/** @return {Record<string, { role: string, publicName?: string, set: string }>} keyEpoch → role */
export const loadRoles = () => load().keys || {}

export const roleOf = keyEpoch => loadRoles()[keyEpoch]?.role || null
export const allows = (keyEpoch, task) => !!(tasks()[roleOf(keyEpoch)] || []).includes(task)

/**
 * @param {string} role a role of tasks(), or 'none' to remove
 * @param {string|{ keyEpoch: string, publicName?: string }} key the clipboard JSON (string or object) or a bare keyEpoch
 * @return {{ keyEpoch: string, role: string, publicName?: string }}
 */
export function setRole (role, key) {
  const known = tasks()
  if (role !== 'none' && !known[role]) throw new Error(`unknown role ${role}, known: ${Object.keys(known).join(', ')}, none`)
  let parsed = key
  if (typeof key === 'string') {
    try { parsed = JSON.parse(key) } catch (error) { parsed = { keyEpoch: key } }
  }
  // the clipboard JSON holds keyEpoch as a string; a bare epoch object (from c-keys) is accepted too
  if (parsed && !parsed.keyEpoch && parsed.epoch) parsed = { keyEpoch: JSON.stringify(parsed) }
  const keyEpoch = typeof parsed?.keyEpoch === 'string' ? parsed.keyEpoch : JSON.stringify(parsed?.keyEpoch)
  if (!/^\{"epoch":\d+,"uuid":"[0-9a-f-]{36}"\}$/.test(keyEpoch || '')) throw new Error('no valid keyEpoch: paste the key\'s copied metadata')
  const registry = load()
  const keys = registry.keys || {}
  if (role === 'none') delete keys[keyEpoch]
  else keys[keyEpoch] = { role, publicName: parsed.publicName, set: new Date().toISOString() }
  writeFileSync(`${ROLES_FILE}.tmp`, JSON.stringify({ ...registry, keys }, null, 2) + '\n')
  renameSync(`${ROLES_FILE}.tmp`, ROLES_FILE)
  return { keyEpoch, role, publicName: parsed.publicName }
}
