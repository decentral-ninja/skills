// Test for the agent-api agent skill: the guard, a nested Map in a Map key and a Text pushed into an Array, written with dcn-agent-doc
// via the returned path, read at bob; the same type again is kept, something else needs replace.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { startLocalDcn, randomRoom } from '../../dcn-playwright/scripts/dcn.mjs'
import { agentDoc, waitAgentDoc } from '../../dcn-agent-doc/scripts/agent-doc.mjs'
import { agentApi } from '../scripts/agent-api.mjs'

let dcn
before(async () => { dcn = await startLocalDcn() })
after(async () => { await dcn?.close() })

test('guard: only below agent- types, only Map / Array / Text', { timeout: 180000 }, async () => {
  const alice = await dcn.open(randomRoom('agent-api-guard'))
  await assert.rejects(agentApi(alice.page, { name: 'chat-test-1', type: 'Array', create: 'Map' }), /sacred/)
  await assert.rejects(agentApi(alice.page, { name: 'users', create: 'Map', key: 'x' }), /sacred/)
  await assert.rejects(agentApi(alice.page, { name: 'agent-a', create: 'Doc', key: 'x' }), /create is Map, Array or Text/)
  await assert.rejects(agentApi(alice.page, { name: 'agent-a', type: 'Text', create: 'Map' }), /top type/)
  await assert.rejects(agentApi(alice.page, { name: 'agent-a', create: 'Map' }), /needs a key/)
  assert.deepEqual(alice.errors, [])
})

test('nested Map and Text: made at alice, written via path, read at bob', { timeout: 240000 }, async () => {
  const room = randomRoom('agent-api')
  const alice = await dcn.open(room)
  const bob = await dcn.open(room)
  const tasks = { name: 'agent-tasks' }

  const task = await agentApi(alice.page, { ...tasks, create: 'Map', key: 't1' })
  assert.deepEqual(task, { created: true, path: ['t1'], kind: 'Map' })
  await agentDoc(alice.page, { ...tasks, path: task.path, op: 'set', key: 'title', value: 'scan' })
  const log = await agentApi(alice.page, { ...tasks, path: task.path, create: 'Array', key: 'log' })
  assert.deepEqual(log.path, ['t1', 'log'])
  const note = await agentApi(alice.page, { ...tasks, path: log.path, create: 'Text' })
  assert.deepEqual(note, { created: true, path: ['t1', 'log', 0], kind: 'Text' })
  await agentDoc(alice.page, { ...tasks, path: note.path, op: 'append', value: 'started' })
  assert.deepEqual(await agentDoc(alice.page, { ...tasks, op: 'entries' }), { entries: { t1: { title: 'scan', log: ['started'] } } })

  // same type again: kept; something else: only with replace
  assert.deepEqual(await agentApi(alice.page, { ...tasks, create: 'Map', key: 't1' }), { created: false, path: ['t1'], kind: 'Map' })
  await assert.rejects(agentApi(alice.page, { ...tasks, path: task.path, create: 'Map', key: 'title' }), /holds something else/)
  await assert.rejects(agentApi(alice.page, { ...tasks, path: note.path, create: 'Map', key: 'x' }), /parent is a Text/)

  // bob: the nested types synced; he writes into them
  await waitAgentDoc(bob.page, { ...tasks, until: entries => JSON.stringify(entries) === JSON.stringify({ t1: { title: 'scan', log: ['started'] } }) })
  await agentDoc(bob.page, { ...tasks, path: ['t1', 'log', 0], op: 'append', value: ', done by bob' })
  assert.deepEqual(await agentDoc(bob.page, { ...tasks, path: ['t1', 'log'], op: 'read' }), { value: ['started, done by bob'] })
  // alice waits on the nested log only (path)
  await waitAgentDoc(alice.page, { ...tasks, path: log.path, until: value => value[0] === 'started, done by bob' })
  assert.deepEqual([...alice.errors, ...bob.errors], [])
})
