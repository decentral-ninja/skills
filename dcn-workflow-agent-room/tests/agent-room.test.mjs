// Test for the agent-room workflow: the agent session (scripts/agent-session.mjs, own process and profile) next to a human user in a
// local DCN. Hear, reply, one progress message, key offer + window, role command, permission approval (reply, next plain answer,
// deny), rooms command, upload as the answer (clearProgress).
// usage: DCN_URL=http://localhost:4200 DCN_REPO=/path/to/website node --test dcn-workflow-agent-room/tests/
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, openSync, rmSync, readFileSync, writeFileSync, renameSync, existsSync, watch } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { startLocalDcn, randomRoom, roomUrl } from '../../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage, readMessages } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { requestKey } from '../../dcn-user-request-key/scripts/request-key.mjs'

const scripts = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts')
let dcn, dir, session
// the hooks act as in a terminal session: without DCN_DRIVER, also when the test runs under a driver (approve-hook steps aside there)
const env = () => ({ ...process.env, DCN_DRIVER: '', DCN_AGENT_NAME: 'Tester', DCN_AGENT_PROFILE: join(dir, 'profile'), DCN_AGENT_INBOX: join(dir, 'inbox'), DCN_AGENT_ROLES: join(dir, 'roles.json'), DCN_AGENT_LOCAL_ONLY: '1' })

// resolves when check() returns something truthy: fs.watch on the folder of file, then one check (no polling)
const waitFile = (file, check, timeout = 60000) => new Promise((resolve, reject) => {
  let watcher
  const finish = (error, value) => { watcher?.close(); clearTimeout(timer); error ? reject(error) : resolve(value) }
  const test = () => { try { const value = existsSync(file) && check(readFileSync(file, 'utf8')); if (value) finish(null, value) } catch (error) {} }
  const timer = setTimeout(() => finish(new Error(`${file}: not within ${timeout} ms`)), timeout)
  watcher = watch(dirname(file), test)
  test()
})
const log = () => join(dir, 'inbox', 'session.log')
const waitLog = (pattern, timeout) => waitFile(log(), text => text.match(pattern), timeout)
let n = 0
const command = body => {
  const name = `${String(++n).padStart(3, '0')}-test.json`
  writeFileSync(join(dir, 'inbox', `${name}.tmp`), JSON.stringify(body))
  renameSync(join(dir, 'inbox', `${name}.tmp`), join(dir, 'inbox', name))
  return waitLog(new RegExp(`done: ${name}|error: ${name}.*`))
}
// a Claude Code hook: stdin JSON in, stdout out
const hook = (name, input) => new Promise(resolve => {
  const child = spawn(process.execPath, [join(scripts, 'hooks', name)], { env: env() })
  let out = ''
  child.stdout.on('data', data => (out += data))
  child.on('close', () => resolve(out))
  child.stdin.end(JSON.stringify(input))
})

before(async () => {
  dcn = await startLocalDcn()
  dir = mkdtempSync(join(tmpdir(), 'dcn-agent-room-'))
})
after(async () => {
  if (session && session.exitCode === null) {
    const stopped = new Promise(resolve => session.once('exit', resolve))
    await Promise.race([command({ action: 'stop' }).catch(() => {}), new Promise(resolve => setTimeout(resolve, 15000))])
    session.kill()
    await Promise.race([stopped, new Promise(resolve => setTimeout(resolve, 5000))])
  }
  await dcn?.close()
  rmSync(dir, { recursive: true, force: true })
})

test('agent room: hear, reply, progress, keys, roles, approval, rooms', { timeout: 600000 }, async () => {
  const room = randomRoom('agent')
  const human = await dcn.open(room)
  // as start.sh: the session's output is its log (the test waits on its lines)
  mkdirSync(join(dir, 'inbox'), { recursive: true })
  const out = openSync(log(), 'a')
  session = spawn(process.execPath, [join(scripts, 'agent-session.mjs'), roomUrl({ room, websocketUrl: dcn.websocketUrl })], { env: env(), stdio: ['ignore', out, out] })
  await waitLog(/watch on/, 180000)

  // hear: a plain message from the human lands in read/new.jsonl
  const hello = await sendMessage(human.page, 'hello agent', { noDefaultEncryption: true })
  const newFile = join(dir, 'inbox', 'read', 'new.jsonl')
  const heard = await waitFile(newFile, text => text.trim().split('\n').map(line => JSON.parse(line)).find(m => m.timestamp === hello.timestamp))
  assert.equal(heard.text, 'hello agent')
  assert.equal(heard.room, 'main')

  // reply + one progress message, replaced in place, then removed with the answer
  await command({ action: 'progress', text: 'step one', at: Date.now() })
  await command({ action: 'progress', text: 'step two', at: Date.now() })
  await waitForMessage(human.page, { text: '⏳ step two' })
  const progress = (await readMessages(human.page)).filter(m => m.text?.startsWith('⏳ '))
  assert.deepEqual(progress.map(m => m.text), ['⏳ step two'])
  const el = human.page.locator(`m-chat chat-m-message[timestamp="t_${progress[0].timestamp}"]`)
  assert.equal(await el.evaluate(el => el.hasAttribute('no-delete-animation')), true)
  assert.equal(await el.evaluate(async el => (await el.textObj).sendNotifications), false)
  await command({ action: 'reply', text: 'hi human', replyTo: { timestamp: hello.timestamp, uid: hello.uid }, clearProgress: true, at: Date.now() })
  const reply = await waitForMessage(human.page, { text: 'hi human' })
  assert.deepEqual(reply.replyTo, { timestamp: hello.timestamp, uid: hello.uid })
  await human.page.locator(`m-chat chat-m-message[timestamp="t_${progress[0].timestamp}"]`).waitFor({ state: 'detached', timeout: 30000 })

  // key: the agent makes one, opens a window for the human's uid, offers it; the human requests it and can read the entry
  await command({ action: 'key', context: 'admin', setDefault: false })
  const keyEpoch = JSON.parse(readFileSync(log(), 'utf8').match(/key: 🤖\{AI\}-Tester-admin (.*)/)[1]).epoch
  await command({ action: 'answer-key-requests', uid: hello.uid, epoch: keyEpoch, minutes: 5 })
  await command({ action: 'key-offer', epoch: keyEpoch, text: 'admin key entry', prompt: 'press request key on the message above' })
  const hint = await waitForMessage(human.page, { text: 'press request key' })
  // two requests back to back into the open window: each arrival starts a guard run and every run sees both (checked at the end)
  await Promise.all([requestKey(human.page, hint.replyTo.timestamp), requestKey(human.page, hint.replyTo.timestamp)])
  await waitForMessage(human.page, { timestamp: hint.replyTo.timestamp, decrypted: true }, { timeout: 90000 })

  // roles: the trusted CLI side links the key to admin (the registry file); a role command from the human's key then works in DCN
  writeFileSync(join(dir, 'roles.json'), JSON.stringify({ keys: { [keyEpoch]: { role: 'admin', set: new Date().toISOString() } } }))
  await sendMessage(human.page, 'rooms', { encrypt: keyEpoch })
  await waitForMessage(human.page, { text: '🚪 rooms: main' })
  // a plain "rooms" is untrusted data: no answer (checked at the end: still one "🚪 rooms")
  await sendMessage(human.page, 'rooms', { noDefaultEncryption: true })

  // approval 1: the human replies "yes" to the request → allow
  const asked1 = hook('approve-hook.mjs', { session_id: 't', tool_name: 'Bash', tool_input: { command: 'echo one' } })
  const request1 = await waitForMessage(human.page, { text: 'echo one' })
  await sendMessage(human.page, 'yes', { encrypt: keyEpoch, replyTo: request1 })
  assert.equal(JSON.parse(await asked1).hookSpecificOutput.decision.behavior, 'allow')
  // deleted after the decision (the quote inside the human's reply, part="reply-to-li", is not the message)
  await human.page.locator(`m-chat chat-m-message[timestamp="t_${request1.timestamp}"]:not([part])`).waitFor({ state: 'detached', timeout: 30000 })

  // approval 2: the next plain answer (one request open) → 👎 = deny
  const asked2 = hook('approve-hook.mjs', { session_id: 't', tool_name: 'Bash', tool_input: { command: 'echo two' } })
  await waitForMessage(human.page, { text: 'echo two' })
  await sendMessage(human.page, '👎', { encrypt: keyEpoch })
  assert.equal(JSON.parse(await asked2).hookSpecificOutput.decision.behavior, 'deny')

  // approval 3: an answer with a key that may not approve (no role) is ignored; the terminal decides (mirror-hook PostToolUse)
  const asked3 = hook('approve-hook.mjs', { session_id: 't', tool_name: 'Bash', tool_input: { command: 'echo three' } })
  await waitForMessage(human.page, { text: 'echo three' })
  await sendMessage(human.page, 'yes', { noDefaultEncryption: true })
  await hook('mirror-hook.mjs', { session_id: 't', hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'echo three' } })
  assert.equal(await asked3, '')

  // progress per room: a second room's "⏳" lives next to main's, each room replaces only its own, the turn's answer clears both
  const room2 = randomRoom('agent-second')
  const human2 = await dcn.open(room2)
  await command({ action: 'open-room', name: 'second', url: roomUrl({ room: room2, websocketUrl: dcn.websocketUrl }) })
  await waitLog(/opened room second/)
  const live = async page => (await readMessages(page)).filter(m => m.text?.startsWith('⏳ '))
  // a fresh turn: else the turn key is the admin key of the 👎 above, which the second room's user doesn't hold
  await command({ action: 'reply', text: 'next turn', resetTurnKey: true, at: Date.now() })
  await command({ action: 'progress', text: 'main one', at: Date.now() })
  await command({ action: 'progress', room: 'second', text: 'answer in progress', at: Date.now() })
  await command({ action: 'progress', text: 'main two', at: Date.now() })
  await waitForMessage(human.page, { text: '⏳ main two' })
  await waitForMessage(human2.page, { text: '⏳ answer in progress' })
  const mainLive = await live(human.page)
  const secondLive = await live(human2.page)
  assert.deepEqual(mainLive.map(m => m.text), ['⏳ main two'])
  assert.deepEqual(secondLive.map(m => m.text), ['⏳ answer in progress'])
  await command({ action: 'reply', room: 'second', text: 'the answer', clearProgress: true, at: Date.now() })
  await waitForMessage(human2.page, { text: 'the answer' })
  await human2.page.locator(`m-chat chat-m-message[timestamp="t_${secondLive[0].timestamp}"]`).waitFor({ state: 'detached', timeout: 30000 })
  await human.page.locator(`m-chat chat-m-message[timestamp="t_${mainLive[0].timestamp}"]`).waitFor({ state: 'detached', timeout: 30000 })
  // after the answer, older progress commands are skipped
  await command({ action: 'progress', text: 'too late', at: Date.now() - 60000 })
  assert.match(readFileSync(log(), 'utf8'), /progress skipped: turn already answered/)

  // upload as the turn's answer: clearProgress removes the live progress after the upload, like a reply
  await command({ action: 'progress', text: 'packing the file', at: Date.now() })
  await waitForMessage(human.page, { text: '⏳ packing the file' })
  const packing = (await live(human.page)).find(m => m.text === '⏳ packing the file')
  writeFileSync(join(dir, 'answer.txt'), 'the file answer')
  await command({ action: 'upload', items: [{ file: join(dir, 'answer.txt'), text: 'the upload answer' }], clearProgress: true, at: Date.now() })
  await waitForMessage(human.page, { text: 'the upload answer' })
  await human.page.locator(`m-chat chat-m-message[timestamp="t_${packing.timestamp}"]`).waitFor({ state: 'detached', timeout: 30000 })

  const all = await readMessages(human.page)
  assert.equal(all.filter(m => m.text?.startsWith('🚪 rooms')).length, 1)
  // key window: each of the 2 key-requests answered exactly once (overlapping guard runs once answered one twice). Counted in the
  // agent's log: the human's client renders no key-answer and deletes its requests + answers after digesting (molecules/Chat.js:73, :626)
  assert.equal(readFileSync(log(), 'utf8').match(/→ answered/g)?.length, 2)
  assert.deepEqual([...human.errors, ...human2.errors], [])
})
