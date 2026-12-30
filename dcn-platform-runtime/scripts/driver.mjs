// The driver (skill dcn-platform-runtime): hosts the agent's Claude session headless, driven only from DCN. No terminal, no CLI
// session needed: run it as a systemd user unit (dcn-driver.service next to this file), so DCN works right after a reboot.
//   Input:   <inbox>/read/new.jsonl (agent-session.mjs watch; fs.watch, event driven). A message becomes a prompt when
//            driver-core.mjs isPrompt says so (keyed, its role allows `prompt`). Queued while a turn runs, then ONE batch prompt.
//            Messages that answered a permission request (read/approve-used.txt, written by approve-hook.mjs) are skipped.
//   Catch-up: the last handled timestamp per room sits in the state file; on start an inbox `read` per room feeds what came in
//            while the machine was down as ONE prompt.
//   Output:  the agent answers through the inbox (`reply` + the header's replyTo); the hooks in settings.json (mirror-hook.mjs)
//            post progress and the turn's answer, like in a terminal session (settingSources below loads them).
//   Permissions: canUseTool → approve-hook.mjs --driver (the same DCN request + answer logic as the hook). The hook steps aside
//            when DCN_DRIVER is set, so each request is asked once. No answer → deny (headless: nobody else could answer).
//   Commands (key role with task `driver`, the whole message): "stop" / "interrupt" (ends the running turn at once, drops the
//            queue: the escape hatch without a terminal), "driver restart" (handover in the turn, then a fresh session).
// Settings (environment, e.g. in the unit): DCN_AGENT_INBOX, DCN_AGENT_ROLES (as for agent-session.mjs / roles.mjs),
//   DCN_AGENT_ADMIN_KEY (keyEpoch: the driver's own replies go to room main with it), DCN_DRIVER_CWD (the agent's working dir),
//   DCN_DRIVER_SDK (path to the Agent SDK's sdk.mjs, default the package name; never under /tmp: a reboot wipes it),
//   DCN_DRIVER_CLAUDE (optional: path to the claude executable), DCN_AGENT_BOOT (optional: your personal boot file, read after
//   references/boot.md), DCN_DRIVER_STARTUP (optional: replaces the whole prompt of a fresh session).
// Log: <inbox>/driver.log. Crash → systemd restarts it; the session resumes from <inbox>/driver-state.json, but only in the same
// boot (boot id in the state): after a reboot a fresh session starts with the startup prompt.
import { appendFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, closeSync, renameSync, statSync, watch, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID, randomBytes } from 'node:crypto'
import { allows, roleOf } from '../../dcn-workflow-agent-room/scripts/roles.mjs'
import { isPrompt, header, batch, catchUpPrompt, command, queuedNotice, resumeId } from './driver-core.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const inbox = resolve(process.env.DCN_AGENT_INBOX || 'agent-inbox')
const readDir = join(inbox, 'read')
const newFile = join(readDir, 'new.jsonl')
const stateFile = join(inbox, 'driver-state.json')
const logFile = join(inbox, 'driver.log')
const cwd = resolve(process.env.DCN_DRIVER_CWD || process.cwd())
const adminKey = process.env.DCN_AGENT_ADMIN_KEY
const approveHook = join(here, '../../dcn-workflow-agent-room/scripts/hooks/approve-hook.mjs')
const bootFiles = [join(here, '../references/boot.md'), process.env.DCN_AGENT_BOOT].filter(Boolean).join(', then ')
const startupPrompt = process.env.DCN_DRIVER_STARTUP || `Session start (driver): you run headless, DCN is your only interface. Read ${bootFiles}, and do them. Nothing else first.`
const { query } = await import(process.env.DCN_DRIVER_SDK || '@anthropic-ai/claude-agent-sdk')

mkdirSync(readDir, { recursive: true })
const log = (...parts) => appendFileSync(logFile, `${new Date().toISOString()} ${parts.join(' ')}\n`)
const drop = cmd => {
  const name = `driver-${Date.now()}-${randomBytes(2).toString('hex')}.json`
  writeFileSync(join(inbox, `${name}.tmp`), JSON.stringify(cmd))
  renameSync(join(inbox, `${name}.tmp`), join(inbox, name)) // rename: the session never reads a half written file
  return name
}
const say = (text, replyTo) => drop({ action: 'reply', room: 'main', ...(adminKey ? { encrypt: adminKey } : {}), text, ...(replyTo ? { replyTo } : {}) })

// state: { sessionId, ended, lastHandled: { <room>: <timestamp> } }
const state = (() => { try { return JSON.parse(readFileSync(stateFile, 'utf8')) } catch (error) { return { lastHandled: {} } } })()
const saveState = () => { writeFileSync(`${stateFile}.tmp`, JSON.stringify(state, null, 1)); renameSync(`${stateFile}.tmp`, stateFile) }
const handled = m => { if (m.timestamp > (state.lastHandled[m.room || 'main'] || 0)) state.lastHandled[m.room || 'main'] = m.timestamp; saveState() }
const usedByApproval = m => { try { return readFileSync(join(readDir, 'approve-used.txt'), 'utf8').split('\n').includes(`${m.timestamp} ${m.uid}`) } catch (error) { return false } }
const prompt = m => `${header(m, roleOf(m.keyEpoch))}\n${String(m.text || '').trim()}`

// --- the prompt queue: the next prompt goes in only when the turn before ended (result message)
const queue = []
let wake = null
let busy = false
let turnStartedAt = 0
let noticed = false // the queued notice went out in this turn
const push = (text, m) => { queue.push({ text, m }); if (wake) { wake(); wake = null } }
async function * prompts (sessionId) {
  while (true) {
    while (busy || !queue.length) await new Promise(resolve => { wake = resolve })
    busy = true
    turnStartedAt = Date.now()
    noticed = false
    const items = queue.splice(0)
    for (const item of items) if (item.m) handled(item.m) // handled when it goes in: a stop with a full queue loses nothing
    yield { type: 'user', message: { role: 'user', content: batch(items.map(item => item.text)) }, parent_tool_use_id: null, session_id: sessionId }
  }
}
const idle = () => { busy = false; if (wake) { wake(); wake = null } }

// --- permissions: approve-hook.mjs in driver mode posts the request in DCN and waits for the keyed y / n
const askInDcn = (sessionId, toolName, input, signal) => new Promise(resolve => {
  const child = spawn(process.execPath, [approveHook, '--driver'], { stdio: ['pipe', 'pipe', 'ignore'], env: process.env })
  let out = ''
  child.stdout.on('data', chunk => { out += chunk })
  child.on('close', () => { try { resolve(JSON.parse(out).hookSpecificOutput.decision) } catch (error) { resolve(null) } })
  signal?.addEventListener('abort', () => child.kill('SIGTERM'))
  child.stdin.end(JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: sessionId, cwd, tool_name: toolName, tool_input: input }))
})

// --- one session
let session = null
let restarting = false
const start = ({ resume } = {}) => {
  const id = resume || randomUUID()
  state.sessionId = id
  state.ended = false
  saveState()
  const q = query({
    prompt: prompts(id),
    options: {
      cwd,
      ...(process.env.DCN_DRIVER_CLAUDE ? { pathToClaudeCodeExecutable: process.env.DCN_DRIVER_CLAUDE } : {}),
      ...(resume ? { resume } : { sessionId: id }),
      settingSources: ['user', 'project', 'local'], // the hooks (mirror, SessionStart) and CLAUDE.md, like a terminal session
      systemPrompt: { type: 'preset', preset: 'claude_code' },
      env: { ...process.env, DCN_DRIVER: '1' }, // approve-hook.mjs and session-hook.mjs read it
      canUseTool: async (toolName, input, { signal }) => {
        const decision = await askInDcn(id, toolName, input, signal)
        log('permission', toolName, decision?.behavior || 'no answer')
        return decision?.behavior === 'allow' ? { behavior: 'allow', updatedInput: input } : { behavior: 'deny', message: decision?.message || 'No answer in DCN.' }
      }
    }
  })
  session = { id, query: q }
  log('session', resume ? 'resumed' : 'started', id)
  const startedAt = Date.now()
  let wasRestart = false
  ;(async () => {
    try {
      for await (const message of q) {
        if (message.type !== 'result') continue
        log('turn', message.subtype)
        idle()
        if (restarting) { restarting = false; wasRestart = true; q.close() }
      }
    } catch (error) { log('session error', error.message) }
    log('session ended', id)
    busy = false
    // ended right after it started (not logged in, SDK missing, …): exit, no restart loop that burns turns; the unit's
    // StartLimitBurst decides how often systemd tries again
    if (Date.now() - startedAt < 60000 && !wasRestart) { log('ended within 60 s, exit'); process.exit(1) }
    state.ended = true
    saveState()
    start()
    push(startupPrompt)
  })()
}

// --- input: new.jsonl, read from the last offset on every change
let offset = existsSync(newFile) ? statSync(newFile).size : 0
const onMessage = async m => {
  m.room = m.room || 'main'
  if (m.timestamp <= (state.lastHandled[m.room] || 0)) return
  const cmd = !m.isSelf && m.encrypted && m.decrypted && !m.copied && allows(m.keyEpoch, 'driver') ? command(m.text) : null
  const replyTo = { timestamp: m.timestamp, uid: m.uid }
  if (cmd === 'stop') {
    handled(m)
    const dropped = queue.splice(0)
    for (const item of dropped) if (item.m) handled(item.m)
    if (busy) await session?.query.interrupt().catch(error => log('interrupt error', error.message))
    log('interrupt', `queue dropped ${dropped.length}`)
    return say(`🛑 stopped${busy ? ' the running turn' : ' (no turn ran)'}, dropped ${dropped.length} queued message(s).`, replyTo)
  }
  if (cmd === 'restart') {
    handled(m)
    restarting = true
    say('🧭 restart: handover first, then a fresh session starts.', replyTo)
    return push('Restart requested (driver): write down where you are (your todo / plan file), reply "handover done" in room main, then stop. A fresh session picks up after this turn.')
  }
  if (!isPrompt(m, allows)) return
  // an approval answer is marked in approve-used.txt by approve-hook.mjs a moment after it lands: wait for that, so a lone "y" is
  // never fed as a task (the failure guard of a race between two watchers on the same file, not a polling loop)
  await new Promise(resolve => setTimeout(resolve, 1500))
  if (usedByApproval(m)) return handled(m)
  push(prompt(m), m)
  if (busy && !noticed) { noticed = true; say(queuedNotice(turnStartedAt), { timestamp: m.timestamp, uid: m.uid }) }
}
const check = () => {
  if (!existsSync(newFile)) return
  const size = statSync(newFile).size
  if (size < offset) offset = 0 // truncated
  if (size <= offset) return
  const buffer = Buffer.alloc(size - offset)
  const fd = openSync(newFile, 'r')
  readSync(fd, buffer, 0, buffer.length, offset)
  closeSync(fd)
  offset = size
  for (const line of buffer.toString('utf8').split('\n')) {
    let m
    try { m = JSON.parse(line) } catch (error) { continue }
    onMessage(m).catch(error => log('message error', error.message))
  }
}

// --- catch-up: inbox `read` per room → read/messages.json. The session moves a command to done/ BEFORE it runs, so done/ only
// says "started": wait until messages.json is rewritten after the drop (else the previous room's file is read)
const messagesFile = join(readDir, 'messages.json')
const readRoom = room => new Promise(resolve => {
  const mtime = () => { try { return statSync(messagesFile).mtimeMs } catch (error) { return 0 } }
  const before = mtime()
  const doneFile = join(inbox, 'done', drop({ action: 'read', room }))
  const finish = value => { watcher.close(); clearTimeout(timer); resolve(value) }
  const watcher = watch(readDir, () => {
    if (!existsSync(doneFile) || mtime() <= before) return
    try { finish(JSON.parse(readFileSync(messagesFile, 'utf8'))) } catch (error) {} // half written: the next change retries
  })
  const timer = setTimeout(() => finish([]), 120000) // the failure guard: session down → no catch-up
})
// only rooms the session has open: a `read` for a closed room falls back to main, and main's messages would come in twice
const openRooms = () => {
  const file = `${resolve(process.env.DCN_AGENT_PROFILE || 'agent-profile')}-rooms-open.json`
  try { return ['main', ...JSON.parse(readFileSync(file, 'utf8')).map(r => r.name)] } catch (error) { return ['main'] }
}
const catchUp = async () => {
  const open = openRooms()
  for (const room of Object.keys(state.lastHandled)) if (!open.includes(room)) delete state.lastHandled[room]
  saveState()
  const missed = []
  for (const room of Object.keys(state.lastHandled)) {
    for (const m of await readRoom(room)) {
      const entry = { ...m, room }
      if (isPrompt(entry, allows) && entry.timestamp > state.lastHandled[room] && !usedByApproval(entry)) missed.push(entry)
    }
  }
  missed.sort((a, b) => a.timestamp - b.timestamp)
  for (const m of missed) handled(m)
  if (missed.length) push(catchUpPrompt(missed.map(prompt)))
  log('catch-up', missed.length, 'messages')
}

if (!Object.keys(state.lastHandled).length) { state.lastHandled.main = Date.now(); saveState() } // first run: nothing to catch up
log('driver start')
const bootId = (() => { try { return readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim() } catch (error) { return '' } })()
const resume = resumeId(state, bootId)
state.bootId = bootId
start({ resume })
if (!resume) push(startupPrompt)
await catchUp()
watch(readDir, () => { try { check() } catch (error) { log('check error', error.message) } }) // listener first, then one check
check()
process.on('SIGTERM', () => { log('driver stop'); session?.query.close(); process.exit(0) })
