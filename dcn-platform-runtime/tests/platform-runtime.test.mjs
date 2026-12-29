// dcn-platform-runtime: the driver's message filter + batching (driver-core.mjs) and the SessionStart hook (session-hook.mjs).
// No browser, no agent SDK, no systemd: systemctl is a stub that prints what the test wants.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isPrompt, header, batch, catchUpPrompt, command, queuedNotice, resumeId } from '../scripts/driver-core.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const hook = join(here, '../scripts/session-hook.mjs')
const ADMIN = '{"epoch":1,"uuid":"00000000-0000-0000-0000-000000000001"}'
const allows = (keyEpoch, task) => keyEpoch === ADMIN && task === 'prompt'
const msg = extra => ({ room: 'main', timestamp: 5, uid: '{"epoch":2,"uuid":"u"}', nickname: 'human', isSelf: false, encrypted: true, decrypted: true, copied: false, keyEpoch: ADMIN, text: 'hi', ...extra })

test('only keyed, decrypted, not copied messages of others with task prompt become prompts', () => {
  assert.equal(isPrompt(msg(), allows), true)
  assert.equal(isPrompt(msg({ isSelf: true }), allows), false)
  assert.equal(isPrompt(msg({ encrypted: false }), allows), false)
  assert.equal(isPrompt(msg({ decrypted: false }), allows), false)
  assert.equal(isPrompt(msg({ copied: true }), allows), false)
  assert.equal(isPrompt(msg({ keyEpoch: '{"epoch":9,"uuid":"x"}' }), allows), false)
})

test('header carries room, role and the replyTo to answer with', () => {
  assert.equal(header(msg(), 'admin'), '[DCN room main · human · role admin · replyTo { "timestamp": 5, "uid": "{\\"epoch\\":2,\\"uuid\\":\\"u\\"}" }]')
})

test('a burst becomes one prompt, a catch-up says old answers decide nothing', () => {
  assert.equal(batch(['a']), 'a')
  assert.match(batch(['a', 'b']), /^2 messages came in during the last turn \(oldest first\):\n\na\n\nb$/)
  assert.match(catchUpPrompt(['a']), /old y \/ n decides nothing/)
})

test('driver commands are the whole message only', () => {
  assert.equal(command('stop'), 'stop')
  assert.equal(command(' Driver Interrupt '), 'stop')
  assert.equal(command('driver restart'), 'restart')
  assert.equal(command('please stop'), null)
  assert.equal(command('restart'), null)
})

test('a waiting message gets told how long the turn runs and how to stop it', () => {
  assert.equal(queuedNotice(0, 5 * 60000), '📥 queued: a turn runs since 5 min. Your message goes in after it. "stop" ends the turn.')
})

test('resume only in the same boot, after a crash, never after an ended session', () => {
  assert.equal(resumeId({ sessionId: 's', ended: false, bootId: 'b1' }, 'b1'), 's')
  assert.equal(resumeId({ sessionId: 's', ended: false, bootId: 'b1' }, 'b2'), undefined)
  assert.equal(resumeId({ sessionId: 's', ended: true, bootId: 'b1' }, 'b1'), undefined)
  assert.equal(resumeId({ sessionId: 's', ended: false }, 'b1'), undefined)
})

const runHook =({ state, env = {}, id = '11111111-2222-3333-4444-555555555555' }) => {
  const dir = mkdtempSync(join(tmpdir(), 'platform-runtime-'))
  const stub = join(dir, 'systemctl')
  writeFileSync(stub, `#!/bin/sh\necho ${state}\n`)
  chmodSync(stub, 0o755)
  const gate = join(dir, 'sessions')
  const { DCN_DRIVER, ...clean } = process.env
  const result = spawnSync(process.execPath, [hook], { input: JSON.stringify({ session_id: id, cwd: dir }), encoding: 'utf8', env: { ...clean, DCN_SYSTEMCTL: stub, DCN_AGENT_SESSIONS: gate, ...env } })
  let sessions = ''
  try { sessions = readFileSync(gate, 'utf8') } catch (error) {}
  return { out: result.stdout, code: result.status, sessions }
}

test('session hook: driver active → hands the room off, and enrolls the session', () => {
  const { out, code, sessions } = runHook({ state: 'active' })
  assert.equal(code, 0)
  assert.match(JSON.parse(out).hookSpecificOutput.additionalContext, /owns the DCN room\. Do not watch the room/)
  assert.equal(sessions, '11111111-2222-3333-4444-555555555555\n')
})

test('session hook: driver down → run the startup yourself', () => {
  const { out } = runHook({ state: 'inactive' })
  assert.match(JSON.parse(out).hookSpecificOutput.additionalContext, /is down\. Run the DCN startup now/)
})

test('session hook: the driver\'s own session gets no hint, a bad id is ignored', () => {
  assert.equal(runHook({ state: 'active', env: { DCN_DRIVER: '1' } }).out, '')
  const bad = runHook({ state: 'active', id: 'nope' })
  assert.equal(bad.out, '')
  assert.equal(bad.sessions, '')
})
