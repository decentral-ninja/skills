// Claude Code PermissionRequest hook (example for any harness with an "ask" signal; skill dcn-workflow-agent-room): asks the human
// in the DCN admin room next to the terminal dialog; whoever decides first wins.
// Posts the request through the agent session's inbox (agent-session.mjs `reply` with a tag, room "main") with a one-time token.
// Then waits on <inbox>/read/new.jsonl (the session's watch writes every new message from others there) with fs.watch (event
// driven) for an answer that is not own, decrypted, not copied, from any room, encrypted with a key whose role allows `approve`
// (roles.mjs), and addressed to this request: a reply to the request message or the token in the text; else the next plain
// answer while only this request is open (newer than the request). replyTo sits outside the encryption, so each answer decides
// one request only (read/approve-used.txt).
// y / yes / ok / 👍 … → allow, n / no / 👎 … → deny (message to Claude); addressed but unclear gets a hint reply.
// Decided in the terminal first → mirror-hook.mjs removes read/pending-<token>.json → this hook stops. Every end deletes the
// request message; the answer stays visible. No short timeout (a vanished request looks unposted): WAIT_MS, the hook's
// timeout in settings.json must be above it. Any error, no session running → no output (the normal dialog decides).
// Settings (environment, e.g. in the hook command): DCN_AGENT_INBOX (as for agent-session.mjs), DCN_AGENT_SESSIONS (optional:
// a file with one harness session id per line; only those ask in DCN), DCN_AGENT_ROLES (roles.mjs).
import { appendFileSync, readFileSync, writeFileSync, renameSync, existsSync, statSync, openSync, readSync, closeSync, rmSync, readdirSync, watch } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { randomBytes } from 'node:crypto'
import { allows } from '../roles.mjs'

const inbox = resolve(process.env.DCN_AGENT_INBOX || 'agent-inbox')
const newFile = join(inbox, 'read', 'new.jsonl')
const WAIT_MS = 3540000

const done = output => {
  if (output) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: output } }))
  process.exit(0)
}

// what is asked, short and readable on a phone
const describe = ({ tool_name: tool, tool_input: input = {} }) => {
  const detail = input.command || input.file_path || input.url || input.pattern || JSON.stringify(input)
  return `${tool}: ${String(detail).slice(0, 1500)}${input.description ? `\n(${input.description})` : ''}`
}

try {
  const request = JSON.parse(readFileSync(0, 'utf8'))
  // a driver session (dcn-platform-runtime) asks through canUseTool → this file with --driver; as a hook there it steps aside,
  // so each request is asked once
  if (process.env.DCN_DRIVER && !process.argv.includes('--driver')) done()
  const gate = process.env.DCN_AGENT_SESSIONS
  if (gate && !(existsSync(gate) && readFileSync(gate, 'utf8').split('\n').map(line => line.trim()).includes(request.session_id))) done()
  if (!existsSync(newFile)) done()
  // the session down → nobody would post the request: leave it to the normal dialog right away (agent-session.mjs writes its pid)
  const sessionRuns = (() => {
    try { return process.kill(Number(readFileSync(join(inbox, 'session.pid'), 'utf8')), 0) } catch (error) { return false }
  })()
  if (!sessionRuns) done()

  const token = randomBytes(3).toString('hex')
  const tag = `approve-${token}`
  let offset = statSync(newFile).size // only answers from now on
  const drop = command => {
    const name = `approve-${Date.now()}-${token}-${randomBytes(2).toString('hex')}.json`
    writeFileSync(join(inbox, `${name}.tmp`), JSON.stringify(command))
    renameSync(join(inbox, `${name}.tmp`), join(inbox, name))
  }
  const requestAt = Date.now()
  // posted in the main room, never in the room of the turn (could be a guest's room: guests must not read what will run).
  // The approval itself is bound to the key's role (`approve`), not to a room: an answer counts from any room.
  drop({ action: 'reply', room: 'main', tag, text: `🔐 Permission ${token}\n${describe(request)}\n\nReply y / n (👍 / 👎)` })
  // pending file: mirror-hook removes it when the request got decided elsewhere (terminal dialog): PostToolUse of the same
  // tool call, or the turn ends (Stop / UserPromptSubmit). Gone → this hook stops and its DCN request is deleted.
  const pending = join(dirname(newFile), `pending-${token}.json`)
  writeFileSync(pending, JSON.stringify({ tool_name: request.tool_name, tool_input: request.tool_input }))
  const finish = output => {
    try { rmSync(pending, { force: true }) } catch (error) {}
    try { drop({ action: 'delete-tag', tag }) } catch (error) {}
    done(output)
  }
  process.on('SIGTERM', () => finish())

  // answers (all clear approve wordings, also 👍):
  //   - with the token: an answer word anywhere, any order ("y 3ccd97", "3ccd97 ok 👍"); the token alone gets a hint back;
  //   - without the token: only while this is the one pending request, the message is nothing but answer words ("yes!", "👍"),
  //     and its timestamp (inside the encryption: copied = false checks it) is not older than the request, so an old "y" that
  //     shows up again (re-inserted / copied) can't approve; 30 s allowance for clock skew between devices.
  const YES = new Set(['y', 'yes', 'ok', 'okay', 'allow', 'approve', 'approved', 'sure', 'go', 'yep', 'ja', '👍', '✅', '👌'])
  const NO = new Set(['n', 'no', 'deny', 'denied', 'nope', 'stop', 'nein', '👎', '❌', '🚫', '✋'])
  const words = text => text.toLowerCase().replace(/[️\u{1F3FB}-\u{1F3FF}]/gu, '').replace(/(\p{Extended_Pictographic})/gu, ' $1 ').split(/[\s,.!?:;()"'-]+/).filter(Boolean)
  const verdict = list => {
    const yes = list.some(w => YES.has(w))
    const no = list.some(w => NO.has(w))
    return yes === no ? null : yes ? 'allow' : 'deny'
  }
  // the request message as sent (agent-session.mjs writes read/sent-<tag>.json with its timestamp)
  const sentFile = join(dirname(newFile), `sent-${tag}.json`)
  const sentAs = () => { try { return JSON.parse(readFileSync(sentFile, 'utf8')) } catch (error) { return null } }
  const usedFile = join(dirname(newFile), 'approve-used.txt')
  const useOnce = m => {
    const id = `${m.timestamp} ${m.uid}`
    const used = existsSync(usedFile) ? readFileSync(usedFile, 'utf8').split('\n') : []
    if (used.includes(id)) return false
    appendFileSync(usedFile, `${id}\n`)
    return true
  }
  const onlyPending = () => readdirSync(dirname(newFile)).filter(name => /^pending-[0-9a-f]+\.json$/.test(name)).length === 1
  const check = () => {
    if (!existsSync(pending)) return finish()
    const size = statSync(newFile).size
    if (size <= offset) return
    const buffer = Buffer.alloc(size - offset)
    const fd = openSync(newFile, 'r')
    readSync(fd, buffer, 0, buffer.length, offset)
    closeSync(fd)
    offset = size
    for (const line of buffer.toString('utf8').split('\n')) {
      let m
      try { m = JSON.parse(line) } catch (error) { continue }
      if (m.isSelf || !m.encrypted || !m.decrypted || m.copied || !allows(m.keyEpoch, 'approve')) continue
      const list = words(String(m.text || ''))
      const mine = sentAs()
      const repliesToMine = mine && m.replyTo?.timestamp === mine.timestamp
      let decision = null
      if (list.includes(token) || repliesToMine) {
        // addressed to this request: by the token, or as a reply to its message (keeps several apart)
        decision = verdict(list.filter(w => w !== token))
        if (!decision) {
          drop({ action: 'reply', room: m.room || 'main', encrypt: m.keyEpoch, text: `🔐 ${token}: allow or deny? Answer y or n` })
          continue
        }
      } else {
        // the next plain message: no reply to anything else, nothing but answer words, newer than the request, no other request open
        if (m.replyTo || !list.length || !list.every(w => YES.has(w) || NO.has(w))) continue
        if (!(m.timestamp >= requestAt - 30000) || !onlyPending()) continue
        decision = verdict(list)
        if (!decision) continue
      }
      // replyTo sits outside the encryption: an answer that shows up again (re-inserted with another replyTo) must not decide a
      // second request. Each answer (timestamp + uid, both checked by copied = false) decides one request only.
      if (!useOnce(m)) continue
      if (decision === 'allow') finish({ behavior: 'allow' })
      finish({ behavior: 'deny', message: `Denied by ${m.nickname || 'the key holder'} in DCN (${token}).` })
    }
  }
  watch(dirname(newFile), () => { try { check() } catch (error) {} })
  check() // listener first, then one check
  setTimeout(() => finish(), WAIT_MS)
} catch (error) {
  done()
}
