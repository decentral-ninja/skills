// Test for the agent-doc agent skill: the guard (sacred chat / users types), Map / Array / Text ops synced between alice and bob, an
// encrypted value (bob without the key gets it locked), and watch (listener first, fingerprint check).
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { requestKey } from '../../dcn-user-request-key/scripts/request-key.mjs'
import { answerKeyRequest } from '../../dcn-user-answer-key-request/scripts/answer-key-request.mjs'
import { agentDoc, watchAgentDoc, waitAgentDoc } from '../scripts/agent-doc.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

// a page sees the expected content once the CRDT synced (waitAgentDoc: event, no polling)
const synced = (page, options, expected) => waitAgentDoc(page, { ...options, until: content => JSON.stringify(content) === JSON.stringify(expected) })

test('guard: only agent- types, only Map / Array / Text, ops per type', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('agent-guard'))
  for (const name of ['chat-test-1', 'users', 'agent-', 'agent-x/../users', 'xagent-a']) {
    await assert.rejects(agentDoc(alice.page, { name, op: 'entries' }), /sacred/)
  }
  await assert.rejects(agentDoc(alice.page, { name: 'agent-a', type: 'XmlFragment', op: 'read' }), /Map, Array or Text/)
  await assert.rejects(agentDoc(alice.page, { name: 'agent-a', op: 'push', value: 1 }), /op push not for a Map/)
  await assert.rejects(agentDoc(alice.page, { name: 'agent-t', type: 'Text', op: 'append', value: 'x', encrypt: true }), /plain only/)
  assert.deepEqual(alice.errors, [])
})

test('Map, Array, Text: write at alice, read at bob; encrypted value locked without the key', { timeout: 240000 }, async () => {
  const room = randomRoom('agent-doc')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const tasks = { name: 'agent-tasks' }

  const bobSees = synced(bob.page, tasks, { t1: { title: 'scan', done: false } })
  assert.deepEqual(await agentDoc(alice.page, { ...tasks, op: 'set', key: 't1', value: { title: 'scan', done: false } }), { ok: true })
  await bobSees
  assert.deepEqual(await agentDoc(bob.page, { ...tasks, op: 'get', key: 't1' }), { value: { title: 'scan', done: false } })

  // bob writes back, alice deletes
  await agentDoc(bob.page, { ...tasks, op: 'set', key: 't1', value: { title: 'scan', done: true } })
  await synced(alice.page, tasks, { t1: { title: 'scan', done: true } })
  await agentDoc(alice.page, { ...tasks, op: 'delete', key: 't1' })
  assert.deepEqual(await agentDoc(alice.page, { ...tasks, op: 'entries' }), { entries: {} })
  await synced(bob.page, tasks, {})

  // Array and Text
  const log = { name: 'agent-log', type: 'Array' }
  const bobLog = synced(bob.page, log, ['a', 2, { three: 3 }])
  await agentDoc(alice.page, { ...log, op: 'push', value: ['a', 2, { three: 3 }] })
  await bobLog
  const notes = { name: 'agent-notes', type: 'Text' }
  const bobNotes = synced(bob.page, notes, 'one two')
  await agentDoc(alice.page, { ...notes, op: 'append', value: 'one' })
  await agentDoc(alice.page, { ...notes, op: 'append', value: ' two' })
  await bobNotes

  // encrypted: alice has the room key, bob not
  const roomKey = await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const secret = { name: 'agent-secret' }
  const bobSecret = synced(bob.page, secret, { s: { encrypted: true, decrypted: false, keyEpoch: roomKey.epoch } })
  await agentDoc(alice.page, { ...secret, op: 'set', key: 's', value: { pass: 'only with the key' }, encrypt: true })
  await bobSecret
  assert.deepEqual(await agentDoc(alice.page, { ...secret, op: 'get', key: 's' }), { value: { pass: 'only with the key' } })
  assert.deepEqual(await agentDoc(alice.page, { ...secret, op: 'get', key: 's', decrypt: false }), { value: { encrypted: true, decrypted: false, keyEpoch: roomKey.epoch } })
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})

// Two clients (own browser contexts, like a private window) talking only through the agent doc (Weedshaker 2026-12-26): alice posts
// a task, bob waits on it (watch), takes it and answers encrypted with the shared key, alice waits on the answer. Bob gets the key
// the DCN way first (request / answer), so the encrypted answer is readable on both sides.
test('two agents talk through the doc: task, take, encrypted result', { timeout: 300000 }, async () => {
  const room = randomRoom('agent-talk')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const tasks = { name: 'agent-talk' }

  // the shared key: alice's room key, bob requests it on her entry message, alice answers
  await generateKey(alice.page, { setActiveRoomDefaultKey: true })
  const entry = await sendMessage(alice.page, 'agent doc key')
  await waitForMessage(bob.page, { timestamp: entry.timestamp })
  const request = await requestKey(bob.page, entry.timestamp)
  await waitForMessage(alice.page, { timestamp: request.timestamp })
  await answerKeyRequest(alice.page, request.timestamp)
  await waitForMessage(bob.page, { timestamp: entry.timestamp, decrypted: true })

  // bob listens first (fingerprint of the empty doc), then alice posts the task
  const { fingerprint } = await agentDoc(bob.page, { ...tasks, op: 'fingerprint' })
  const bobHears = agentDoc(bob.page, { ...tasks, op: 'watch', fingerprint, timeout: 60000 })
  await agentDoc(alice.page, { ...tasks, op: 'set', key: 't1', value: { ask: 'count to 3', by: 'alice', state: 'open' } })
  const heard = await bobHears
  assert.equal(heard.changed, true)
  assert.deepEqual(heard.content.t1, { ask: 'count to 3', by: 'alice', state: 'open' })

  // alice listens for bob's answer; bob takes the task and answers encrypted
  const aliceGetsResult = waitAgentDoc(alice.page, { ...tasks, until: content => content?.r1 && !content.r1.encrypted })
  await agentDoc(bob.page, { ...tasks, op: 'set', key: 't1', value: { ask: 'count to 3', by: 'alice', state: 'taken by bob' } })
  await agentDoc(bob.page, { ...tasks, op: 'set', key: 'r1', value: { task: 't1', result: [1, 2, 3] }, encrypt: true })
  await aliceGetsResult
  assert.deepEqual(await agentDoc(alice.page, { ...tasks, op: 'get', key: 'r1' }), { value: { task: 't1', result: [1, 2, 3] } })
  assert.equal((await agentDoc(alice.page, { ...tasks, op: 'get', key: 'r1', decrypt: false })).value.encrypted, true, 'stored encrypted in the CRDT')
  assert.equal((await agentDoc(alice.page, { ...tasks, op: 'get', key: 't1' })).value.state, 'taken by bob')
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})

test('watch: changed after the fingerprint, unchanged until the timeout', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('agent-watch'))
  const state = { name: 'agent-state' }
  const { fingerprint } = await agentDoc(alice.page, { ...state, op: 'fingerprint' })
  const quiet = await agentDoc(alice.page, { ...state, op: 'watch', fingerprint, timeout: 1000 })
  assert.deepEqual([quiet.changed, quiet.fingerprint], [false, fingerprint])
  // a change before the watch starts: the fingerprint check catches it
  await agentDoc(alice.page, { ...state, op: 'set', key: 'k', value: 1 })
  const missed = await agentDoc(alice.page, { ...state, op: 'watch', fingerprint, timeout: 5000 })
  assert.deepEqual([missed.changed, missed.content], [true, { k: 1 }])
  // a change during the watch: the listener
  const waiting = agentDoc(alice.page, { ...state, op: 'watch', fingerprint: missed.fingerprint, timeout: 20000 })
  await agentDoc(alice.page, { ...state, op: 'set', key: 'k', value: 2 })
  assert.deepEqual((await waiting).content, { k: 2 })
  // the iterator: yields the content after each change
  const changes = watchAgentDoc(alice.page, { ...state, wait: 20000, fingerprint: (await agentDoc(alice.page, { ...state, op: 'fingerprint' })).fingerprint })
  const next = changes.next()
  await agentDoc(alice.page, { ...state, op: 'set', key: 'k', value: 3 })
  assert.deepEqual((await next).value, { k: 3 })
  await changes.return()
  assert.deepEqual(alice.errors, [])
})
