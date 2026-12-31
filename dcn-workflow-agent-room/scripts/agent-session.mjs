// An agent's persistent DCN session (skill dcn-workflow-agent-room): one browser with a persistent profile (same uid, keys and
// nickname, also after a reboot), open as long as the agent works. Uploaded files keep seeding while it runs.
// Only DCN user skills (chat-add, chat-input-upload, chat-delete, yjs-set-nickname, yjs-set-new-key, and the key answer flow of
// chat-a-key-request-message: yjs-get-key, yjs-get-user, yjs-share-key, chat-add key-answer).
// Usage: node agent-session.mjs <dcn-room-url>   (start it detached: start.sh next to this file; never two on the same profile)
// Settings (environment):
//   DCN_AGENT_NAME     the agent's name; nickname "🤖{AI}-<name>" (dcn-core: Scripts and AIs in the chat), default "Agent"
//   DCN_AGENT_PROFILE  browser profile dir = the agent's DCN identity and keys: never share or upload it (default ./agent-profile)
//   DCN_AGENT_INBOX    inbox dir for commands (default ./agent-inbox); <inbox>/read/new.jsonl gets every new message
//   DCN_AGENT_ROLES    roles registry (roles.mjs, default ./roles.json next to the profile)
//   DCN_AGENT_HEADLESS "false" shows the browser window (default headless)
// Stop: inbox { "action": "stop" }.
// Commands: drop a JSON file into the inbox (write it as *.tmp, then rename); processed one at a time, oldest first, moved to
// inbox/done.
//   { "action": "post", "files": ["/abs/a.md", …] }                      one chat-add message per file (Markdown as text;
//                                                                        encrypted with the room default key if there is one)
//   { "action": "upload", "items": [{ "file": "/abs/a.jpg", "text": "caption" }, …], "encrypt": true?, "clearProgress": true? }
//                                                                        one chat-input-upload per file (encrypt: room default key)
//   { "action": "key", "context": "admin" }                           generate a key and make it the room default key,
//                                                                        named "<nickname>-<context>", e.g. "🤖{AI}-Agent-admin"
//   { "action": "rename-key", "epoch": "<key epoch>", "context": "admin" }   rename an own key to "<nickname>-<context>"
//   { "action": "answer-key-requests", "publicKey": "<public key as copied in the users list>", "epoch": "<key epoch>", "minutes": 15 }
//                                                                        open a window: answer key requests for this epoch whose
//                                                                        sender publishes this public key, until the time is up
// Deletes: only own messages, plus key-requests for keys the agent originated (private.origin.self === true). Any client may
// delete key-requests (controllers/Chat.js:238, against spam), no forceDelete needed.
// Key guard (always on; one scan at startup, then on yjs-chat-update): every key-request for a key the agent originated gets
// chat-delete'd, unless an open window matches its epoch and the sender's published public key (then it is answered once,
// encrypted for the window's public key).
//   { "action": "delete", "match": "text" }                              chat-delete own messages containing the text
//   { "action": "clean", "keep": ["text", …], "dry": true? }             chat-delete all own messages except the keep ones
//   { "action": "list" }                                                 log all messages (own ones marked)
//   { "action": "stop" }                                                 close the browser, exit
// Rules: DCN shows Markdown as text, so post plain Markdown. Zip folders first; images at web size (< 5 MB).
// Never post secrets; sensitive files only encrypted. forceDelete only in delete-for (a user's own messages on their request,
// encrypted with a key whose role allows delete-for; AGENTS.md 3b).
//   { "action": "read", "since": 0? }                                    all messages decrypted → <inbox>/read/messages.json (full text)
//   { "action": "reply", "text" | "file", "replyTo": { "timestamp", "uid" }?, "encrypt": "<keyEpoch>"?, "clearProgress": true?,
//     "resetTurnKey": true?, "tag": "<id>"?, "at": <ms>? }               send a message (default key), optionally as reply;
//                                                                        clearProgress: the turn's answer (turn key), deletes the
//                                                                        progress message; tag: delete it later with delete-tag
//   { "action": "delete-tag", "tag": "<id>" }                            delete the own message sent with that tag
//   { "action": "key-offer", "epoch": "<keyEpoch>", "text", "prompt" }  entry encrypted with the key + plain "request key" hint
//   { "action": "request-key", "timestamp": <ms> }                       request the key of an encrypted message
//   DCN, encrypted with a key whose role allows `role`: "role <role> <clipboard JSON of a key>" links a key to a role
//   { "action": "progress", "text", "at": <ms> }                         the one live "⏳ …" message per room: post new, delete old (file
//                                                                        name progress-<at>-*.json; older / answered ones are skipped)
//   { "action": "delete-ts", "timestamps": [<number>, …] }               chat-delete own messages by timestamp
//   { "action": "delete-for", "request": { "timestamp" }, "timestamps": [<number>, …] }   another user's own messages, only on their
//                                                                        explicit request message, encrypted with the trusted key
// Watch (always on): every new message from someone else is logged as "NEW <timestamp> <uid>" and its decrypted text
// appended to <inbox>/read/new.jsonl, so the agent's harness can wait on it (or on the log).
// Rooms: the url argument is room "main"; more rooms = more tabs (same identity and keys), each with its own key guard + watch.
// Other rooms' log lines start with "[<name>]", new.jsonl entries carry "room". Room actions take "room": "<name>"; without it
// they go to the turn's room (where the last decrypted message from someone else came from; "main" after resetTurnKey).
//   { "action": "open-room", "name": "<name>", "url": "<DCN room URL, same origin as main>" }   reopened after a restart
//   { "action": "close-room", "name": "<name>" }  { "action": "rooms" }
// DCN, encrypted with a key whose role allows `room`: "room open <name> <url>", "room close <name>", "rooms"
import { chromium } from 'playwright'
import { readMessagesInDcn } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { sendMessageInDcn } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { watchMessages } from '../../dcn-user-watch-messages/scripts/watch-messages.mjs'
import { requestKey } from '../../dcn-user-request-key/scripts/request-key.mjs'
import { allows, setRole } from './roles.mjs'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

const [url] = process.argv.slice(2)
if (!url) throw new Error('usage: node agent-session.mjs <dcn-room-url>')
const inbox = resolve(process.env.DCN_AGENT_INBOX || 'agent-inbox')
const profile = resolve(process.env.DCN_AGENT_PROFILE || 'agent-profile') // the agent's DCN identity and keys: never share or upload
const nickname = `🤖{AI}-${process.env.DCN_AGENT_NAME || 'Agent'}` // chat rule: scripts / AIs show "🤖{AI}-<agent name>"
const log = (...args) => console.log(new Date().toISOString(), ...args)
const event = (name, detail) => ({ name, detail })
mkdirSync(join(inbox, 'done'), { recursive: true })
const readDir = join(inbox, 'read')
mkdirSync(readDir, { recursive: true })
// one session per profile / inbox: the hooks and start.sh check this pid
const pidFile = join(inbox, 'session.pid')
try {
  // the pid file survives a reboot: a reused pid of another process is no session
  if (readFileSync(`/proc/${Number(readFileSync(pidFile, 'utf8'))}/cmdline`, 'utf8').includes('agent-session.mjs')) throw new Error(`a session runs already (pid in ${pidFile})`)
} catch (error) {
  if (error.message.startsWith('a session')) throw error
}
writeFileSync(pidFile, String(process.pid))

const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: process.env.DCN_AGENT_HEADLESS !== 'false',
  // DCN_AGENT_LOCAL_ONLY=1: no host but localhost (tests against a local DCN, as dcn-playwright launch({ localOnly }))
  args: process.env.DCN_AGENT_LOCAL_ONLY ? ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE *.local'] : []
})

// the live progress message (action progress) per room: a support room's "⏳ answer in progress" and the internal progress in the
// admin room live side by side during a turn (AGENTS.md rule 5); the turn's answer clears them in every room
/** @type {Map<string, { timestamp: number, uid: string }>} room → live progress message */
const progress = new Map()
let progressClearedAt = 0
// key of the request the agent works on: the progress message and the answer are encrypted with it, so the asker (e.g. a chat key
// holder) sees them. Set by a new decrypted, not copied message from someone else; null (room default) after resetTurnKey.
/** @type {string|null} */
let turnKey = null
// room of that request: inbox commands without "room" (mirror-hook replies, progress) go there; "main" after resetTurnKey
let turnRoom = 'main'
/** @type {Map<string, { room: string, timestamp: number }>} tag → own message (reply with tag) */
const tagged = new Map()
/** @type {Set<string>} delete-tag arrived before its reply */
const untag = new Set()
/** @type {Map<string, { name: string, url: string, page: any, actions: Record<string, Function>, closed: boolean }>} open rooms (tabs) */
const rooms = new Map()
// rooms opened with open-room, reopened after a restart (holds room URLs = room secrets: stays next to the profile, never shared)
const openRoomsFile = `${profile}-rooms-open.json`
const mainOrigin = new URL(url).origin

// one room = one tab with its own key guard, watch and actions; the agent's identity and keys are the same in all (same origin storage)
async function openRoom (name, url) {
  const log = (...args) => console.log(new Date().toISOString(), ...(name === 'main' ? [] : [`[${name}]`]), ...args)
  const page = name === 'main' ? context.pages()[0] || await context.newPage() : await context.newPage()
  const room = { name, url, page, actions: {}, closed: false }
  await page.exposeFunction('agentLog', (status, detail) => log('upload:', status, detail || ''))
  await page.goto(url)
  await page.locator('a-icon-reload[is-connected-to-providers=true]').waitFor({ state: 'attached', timeout: 180000 })
  await page.waitForTimeout(5000)

  // dispatch a CustomEvent from chat-a-input (bubbles, composed), like the view components do
  const dispatch = ({ name, detail }) => page.locator('chat-a-input').evaluate((el, { name, detail }) => el.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, cancelable: true, composed: true })), { name, detail })

  // nickname (yjs-set-nickname, c-users answers via resolve)
  await page.locator('chat-a-input').evaluate((el, nickname) => new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-set-nickname', {
    detail: { nickname, resolve },
    bubbles: true,
    cancelable: true,
    composed: true
  }))), nickname)
  log('ready as', nickname, '· inbox:', inbox)

  const waitForMessage = text => page.locator('chat-m-message', { hasText: text.split('\n')[0].slice(0, 40) }).first().waitFor({ timeout: 120000 })
  const messages = () => page.locator('m-chat chat-m-message').evaluateAll(async els => Promise.all(els.map(async el => {
    const t = await el.textObj
    return { timestamp: t.timestamp, uid: t.uid, isSelf: !!t.isSelf, text: (t.text || '').replace(/\s+/g, ' ').slice(0, 300) }
  })))
  const deleteOwn = filter => page.locator('m-chat chat-m-message').evaluateAll(async (els, filter) => {
    let count = 0
    for (const el of els) {
      const t = await el.textObj
      const text = t.text || ''
      if (!t.isSelf) continue // only own messages: no forceDelete
      if (filter.match !== undefined && !text.includes(filter.match)) continue
      if (filter.keep && filter.keep.some(k => text.includes(k))) continue
      if (!filter.dry) el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...t }, bubbles: true, cancelable: true, composed: true }))
      count++
    }
    return count
  }, filter)

  const actions = room.actions
  Object.assign(actions, {
    async post ({ files }) {
      for (const file of files) {
        const value = readFileSync(file, 'utf8')
        await dispatch(event('chat-add', { input: { value }, replyToTextObj: null }))
        await waitForMessage(value)
        log('posted:', file)
      }
    },
    // clearProgress: the upload is the turn's answer (like reply): drop later progress, delete the live one after the last item
    async upload ({ items, encrypt = false, clearProgress = false, at = Date.now() }) {
      if (clearProgress) progressClearedAt = Math.max(progressClearedAt, at)
      for (const { file, text = '' } of items) {
        const input = { base64: readFileSync(file).toString('base64'), name: basename(file) }
        await page.locator('chat-a-input').evaluate((el, { input, text, encrypt }) => {
          const bytes = Uint8Array.from(atob(input.base64), c => c.charCodeAt(0))
          const type = /\.jpe?g$/i.test(input.name) ? 'image/jpeg' : /\.png$/i.test(input.name) ? 'image/png' : /\.zip$/i.test(input.name) ? 'application/zip' : /\.ogg$/i.test(input.name) ? 'audio/ogg' : 'application/octet-stream'
          el.dispatchEvent(new CustomEvent('chat-input-upload', {
            detail: {
              files: [new File([bytes], input.name, { type })],
              encrypt,
              pause: false,
              text,
              send: true,
              callback: (status, detail) => self.agentLog(status, detail?.cid || detail?.error?.toString() || '')
            },
            bubbles: true,
            cancelable: true,
            composed: true
          }))
        }, { input, text, encrypt })
        await waitForMessage(text || input.name)
        log(encrypt ? 'uploaded encrypted (seeding while the session runs):' : 'uploaded (seeding while the session runs):', file)
      }
      if (clearProgress) {
        for (const [roomName, live] of progress) await rooms.get(roomName)?.actions['delete-ts']({ timestamps: [live.timestamp] })
        progress.clear()
      }
    },
    async 'rename-key' ({ epoch, context }) {
      if (!epoch || !context) return log('error: rename-key needs "epoch" and "context"')
      const name = `${nickname}-${context}`
      const result = await page.locator('chat-a-input').evaluate(async (el, { epoch, name }) => {
        const ask = (eventName, detail) => new Promise(resolve => el.dispatchEvent(new CustomEvent(eventName, { detail: { resolve, ...detail }, bubbles: true, cancelable: true, composed: true })))
        const own = await ask('yjs-get-key', { epoch })
        if (!own?.key) return 'key not found'
        if (own.private?.origin?.self !== true) return 'not an own key'
        for (const type of ['private', 'public']) await ask(`yjs-set-key-${type}-name`, { epoch, propertyValue: name })
        return 'renamed'
      }, { epoch, name })
      log('rename-key:', name, result)
    },
    // key name rule: "<nickname>-<short context>", e.g. "🤖{AI}-Agent-admin"; set as private and public name
    async key ({ context, setDefault = true }) {
      if (!context) return log('error: key needs a short "context"')
      const name = `${nickname}-${context}`
      const result = await page.locator('chat-a-input').evaluate((el, { name, setDefault }) => new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-set-new-key', {
        detail: { resolve, dispatch: true, setActiveRoomDefaultKey: setDefault, acceptAnyKey: true },
        bubbles: true,
        cancelable: true,
        composed: true
      }))).then(async result => {
        if (result?.error || !result?.newKey) return { error: result?.message || 'no key' }
        const epoch = result.newKey.key.epoch
        for (const type of ['private', 'public']) await new Promise(resolve => el.dispatchEvent(new CustomEvent(`yjs-set-key-${type}-name`, { detail: { resolve, epoch, propertyValue: name }, bubbles: true, cancelable: true, composed: true })))
        const defaultKey = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-active-room-default-key', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
        return { epoch, isDefault: defaultKey?.key?.epoch === epoch }
      }), { name, setDefault })
      log('key:', name, JSON.stringify(result))
    },
    // request the key of an encrypted message (user skill dcn-user-request-key: whitelists the key, then sends the key-request)
    async 'request-key' ({ timestamp }) {
      const result = await requestKey(page, timestamp)
      log('request-key:', timestamp, JSON.stringify(result))
    },
    // offer a key: an entry message encrypted with it (so holders-to-be can press "request key" on it), plus a plain reply that tells
    // them to (they can't read the encrypted one yet)
    async 'key-offer' ({ epoch, text, prompt }) {
      const entry = await page.locator('chat-a-input').evaluate(sendMessageInDcn, { text, encrypt: epoch })
      log('key-offer entry:', entry.timestamp, entry.keyEpoch === epoch ? 'encrypted with the key' : `WRONG key ${entry.keyEpoch}`)
      const hint = await page.locator('chat-a-input').evaluate(sendMessageInDcn, { text: prompt, noDefaultEncryption: true, replyTo: { timestamp: entry.timestamp, uid: entry.uid } })
      log('key-offer hint:', hint.timestamp)
    },
    // publicKey: as copied in the users list on the human's own device (the safe way); or uid: take the public key published in
    // c-users under that uid now. Anyone can write a c-users entry under any uid, so uid windows only for near-public keys
    async 'answer-key-requests' ({ publicKey, uid, epoch, minutes = 15 }) {
      if (!publicKey && uid) {
        const user = (await ask('yjs-get-user', { uid }))?.user
        publicKey = user?.publicKey
        log('answer-key-requests: public key of', user?.nickname, 'from c-users')
      }
      const key = parseKey(publicKey)
      if (!key || !jwk(key)?.x) return log('error: publicKey is not a key')
      const until = Date.now() + minutes * 60000
      keyWindows.push({ publicKey: key, epoch, until })
      log('key window open for', epoch, 'public key x', jwk(key).x.slice(0, 8), 'until', new Date(until).toISOString())
      // a request may already wait (the guard only rescans on the next added message): scan once now
      const textObjs = await page.locator('m-chat chat-m-message').evaluateAll(els => Promise.all(els.map(el => el.textObj)))
      await runGuard(await page.evaluate(`(${pageFilterOwnKeyRequests})(${JSON.stringify(textObjs)})`))
    },
    // match on the rendered text: with a room default key the TextObj text is the encrypted string
    async delete ({ match }) {
      const count = await page.locator('m-chat chat-m-message', { hasText: match }).evaluateAll(async els => {
        let n = 0
        for (const el of els) {
          const t = await el.textObj
          if (!t.isSelf) continue // only own messages: no forceDelete
          el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...t }, bubbles: true, cancelable: true, composed: true }))
          n++
        }
        return n
      })
      log('chat-delete dispatched:', count)
    },
    async read ({ since = 0 }) {
      const all = await page.locator('m-chat').evaluate(readMessagesInDcn, { since })
      writeFileSync(join(readDir, 'messages.json'), JSON.stringify(all, null, 1))
      log('read:', all.length, 'messages →', join(readDir, 'messages.json'))
    },
    async reply ({ text, file, replyTo, encrypt, clearProgress = false, resetTurnKey = false, at = Date.now(), tag }) {
      if (clearProgress) progressClearedAt = Math.max(progressClearedAt, at)
      if (resetTurnKey) { turnKey = null; turnRoom = 'main' }
    // the turn's answer (mirror-hook Stop) goes with the asker's key, like its progress (else a room without default key gets it plain)
    if (clearProgress && !encrypt && turnKey) encrypt = turnKey
      const value = text || readFileSync(file, 'utf8')
      // encrypt: a key epoch (answer with the key the asker holds); default: the room default key
      const sent = await page.locator('chat-a-input').evaluate(sendMessageInDcn, { text: value, replyTo, ...(encrypt ? { encrypt } : {}) })
      log('sent:', sent.timestamp, replyTo ? `reply to ${replyTo.timestamp}` : '', tag ? `tag ${tag}` : '')
      // tag: remember the message, so a later `delete-tag` removes it (e.g. a permission request once it's decided)
      if (tag) tagged.set(tag, { room: name, timestamp: sent.timestamp })
      // and tell the sender which message it is (approve-hook matches answers that reply to it)
      if (tag) writeFileSync(join(readDir, `sent-${tag}.json`), JSON.stringify({ timestamp: sent.timestamp, uid: sent.uid }))
      if (tag && untag.has(tag)) await actions['delete-tag']({ tag })
      // the asker's answer is out: further progress leads to the next answer (the report with the room default key)
      if (encrypt && encrypt === turnKey) turnKey = null
      // the turn is answered: its progress goes in every room
      if (clearProgress) {
        for (const [roomName, live] of progress) await rooms.get(roomName)?.actions['delete-ts']({ timestamps: [live.timestamp] })
        progress.clear()
      }
    },
    // one live progress message per room (constitution rule 5 without polluting the chat): post the new one, delete the
    // previous one of this room. Skipped when a newer progress file for this room waits in the inbox (coalesce) or the turn's answer
    // already went out. Other rooms' progress messages stay.
    async progress ({ text, at = Date.now(), encrypt }) {
      if (at <= progressClearedAt) return log('progress skipped: turn already answered')
      const newer = readdirSync(inbox).some(file => {
        if (!file.startsWith('progress-') || !(Number(file.split('-')[1]) > at)) return false
        try {
          return (JSON.parse(readFileSync(join(inbox, file), 'utf8')).room || turnRoom) === name
        } catch (error) {
          return false // half written or just moved: the next command decides
        }
      })
      if (newer) return log('progress skipped: newer one queued')
      // replace in one go (delete and add follow each other directly): chat-delete the old one, then chat-add the new one in the same
      // call, so the new one drops into the freed slot (add first paints it below the old one, then the list jumps when the old one
      // goes); the listener only waits for the new one to land
      const sent = await page.locator('chat-a-input').evaluate((el, { text, encrypt, old }) => new Promise((resolve, reject) => {
        const globalEventTarget = self.Environment?.activeRoute || document.body
        const sentAt = Date.now()
        const listener = async event => {
          if (!event.detail?.added) return
          const textObj = (await event.detail.getAdded()).find(t => t.isSelf && t.timestamp >= sentAt && t.noDeleteAnimation)
          if (!textObj) return
          globalEventTarget.removeEventListener('yjs-chat-update', listener)
          clearTimeout(timer)
          resolve({ timestamp: textObj.timestamp, uid: textObj.uid })
        }
        const timer = setTimeout(() => { globalEventTarget.removeEventListener('yjs-chat-update', listener); reject(new Error('progress: not added within 30 s')) }, 30000)
        globalEventTarget.addEventListener('yjs-chat-update', listener)
        if (old) el.dispatchEvent(new CustomEvent('chat-delete', { detail: { timestamp: old.timestamp, uid: old.uid }, bubbles: true, cancelable: true, composed: true }))
        el.dispatchEvent(new CustomEvent('chat-add', {
          // no push notification for a progress message (controllers/Chat.js:149)
          detail: { input: { value: text }, noDeleteAnimation: true, sendNotifications: false, ...(encrypt ? { encrypt } : {}) },
          bubbles: true,
          cancelable: true,
          composed: true
        }))
      }), { text: `⏳ ${text}`, encrypt: encrypt || turnKey, old: progress.get(name) || null })
      progress.set(name, sent)
    },
    // delete an own message sent with `reply` + tag; a delete-tag that comes before its reply waits for it (untag)
    async 'delete-tag' ({ tag }) {
      if (!tagged.has(tag)) return untag.add(tag)
      untag.delete(tag)
      const own = tagged.get(tag)
      await rooms.get(own.room)?.actions['delete-ts']({ timestamps: [own.timestamp] })
      tagged.delete(tag)
      rmSync(join(readDir, `sent-${tag}.json`), { force: true })
    },
    async 'delete-ts' ({ timestamps = [] }) {
      // TextObjs from c-chat (getAll), not from the DOM: lazy messages outside the view have no chat-m-message yet
      const count = await page.locator('chat-a-input').evaluate(async (el, timestamps) => {
        const detail = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
        let n = 0
        for (const t of await detail.getAll()) {
          if (!t.isSelf || !timestamps.includes(t.timestamp)) continue // only own messages: no forceDelete
          el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...t }, bubbles: true, cancelable: true, composed: true }))
          n++
        }
        return n
      }, timestamps)
      log('chat-delete dispatched:', count, 'of', timestamps.length)
    },
    // delete another user's messages on their explicit request.
    // Guard: `request` is that user's message asking for it, and it must decrypt with a key whose role allows delete-for (roles.mjs), not
    // copied; only messages with the requester's uid are deleted (forceDelete only for those, Chat.js:238).
    async 'delete-for' ({ request, timestamps = [] }) {
      const all = await page.locator('m-chat').evaluate(readMessagesInDcn, { since: 0 })
      const asked = all.find(m => m.timestamp === request?.timestamp)
      if (!asked || asked.isSelf) return log('delete-for refused: no request message from another user', request?.timestamp)
      if (!asked.encrypted || !asked.decrypted || asked.copied || !allows(asked.keyEpoch, 'delete-for')) return log('delete-for refused: request not encrypted with a key whose role allows delete-for (or copied)', request.timestamp)
      const owner = asked.uid
      const count = await page.locator('chat-a-input').evaluate(async (el, { owner, timestamps }) => {
        const detail = await new Promise(resolve => el.dispatchEvent(new CustomEvent('yjs-get-chat-event-detail', { detail: { resolve }, bubbles: true, cancelable: true, composed: true })))
        const uidOf = uid => typeof uid === 'string' ? uid : JSON.stringify(uid)
        let n = 0
        for (const t of await detail.getAll()) {
          if (t.isSelf || uidOf(t.uid) !== owner || !timestamps.includes(t.timestamp)) continue // only the requester's own messages
          el.dispatchEvent(new CustomEvent('chat-delete', { detail: { ...t, forceDelete: true }, bubbles: true, cancelable: true, composed: true }))
          n++
        }
        return n
      }, { owner, timestamps })
      log('delete-for', request.timestamp, 'chat-delete dispatched:', count, 'of', timestamps.length)
    },
    async clean ({ keep = [], dry = false }) { log(dry ? 'would delete:' : 'chat-delete dispatched:', await deleteOwn({ keep, dry })) },
    async list () { for (const m of await messages()) log(m.isSelf ? 'OWN  ' : 'OTHER', m.timestamp, m.text.slice(0, 90)) }
  })

  // key guard: answer key-requests that match an open window (once), chat-delete all other requests for the agent's own keys
  const keyWindows = []
  const answered = new Set()
  const deleted = new Set()
  // in the page: keep the key-requests from others for keys the agent generated itself (private.origin.self)
  const pageFilterOwnKeyRequests = async textObjs => {
    const target = self.Environment?.activeRoute || document.body
    const found = []
    for (const t of textObjs) {
      if (t.type !== 'key-request' || t.isSelf || !t.key?.epoch) continue
      const own = await new Promise(resolve => target.dispatchEvent(new CustomEvent('yjs-get-key', { detail: { resolve, epoch: t.key.epoch }, bubbles: true, cancelable: true, composed: true })))
      // own keys: guarded (unmatched requests deleted); received keys: only answered through an open window, else left alone
      if (own?.key) found.push({ ...t, ownKey: own.private?.origin?.self === true })
    }
    return found
  }
  // a copied public key may be JSON in JSON (User.js stringifies the stored JSON string): parse until it is an object
  const parseKey = value => {
    for (let i = 0; i < 3 && typeof value === 'string'; i++) {
      try { value = JSON.parse(value) } catch (error) { return null }
    }
    return value?.jsonWebKey ? value : null
  }
  const jwk = key => {
    try { return typeof key?.jsonWebKey === 'string' ? JSON.parse(key.jsonWebKey) : key?.jsonWebKey } catch (error) { return null }
  }
  const sameKey = (a, b) => !!jwk(a)?.x && jwk(a).x === jwk(b)?.x && jwk(a).y === jwk(b)?.y // same curve point = same key
  const ask = (name, detail) => page.locator('chat-a-input').evaluate((el, { name, detail }) => new Promise(resolve => el.dispatchEvent(new CustomEvent(name, { detail: { resolve, ...detail }, bubbles: true, cancelable: true, composed: true }))), { name, detail })
  const guardKeyRequests = async requests => {
    for (let i = keyWindows.length - 1; i >= 0; i--) {
      if (keyWindows[i].until < Date.now()) log('key window closed for', keyWindows.splice(i, 1)[0].epoch)
    }
    for (const { ownKey, ...request } of requests) {
      const id = `${request.timestamp}${request.uid}`
      if (answered.has(id) || deleted.has(id)) continue
      // Step 1: a key-request for one of the agent's own keys came in. Step 2: open window for this epoch whose public key the sender publishes?
      const user = (await ask('yjs-get-user', { uid: request.uid }))?.user
      const window = keyWindows.find(w => w.epoch === request.key.epoch && [user?.publicKey384, user?.publicKey].some(published => sameKey(parseKey(published), w.publicKey)))
      if (!window) {
        if (!ownKey) continue // a received key's request: its originator decides
        await dispatch(event('chat-delete', { ...request }))
        deleted.add(id)
        log('key request deleted (no matching window):', request.uid, request.key.epoch)
        continue
      }
      answered.add(id)
      // share and send in the page (keeps shared.encrypted, incl. its iv bytes, as the UI has it)
      const result = await page.locator('chat-a-input').evaluate(async (el, { request, publicKey, user }) => {
        const ask = (name, detail) => new Promise(resolve => el.dispatchEvent(new CustomEvent(name, { detail: { resolve, ...detail }, bubbles: true, cancelable: true, composed: true })))
        const keyContainer = await ask('yjs-get-key', { epoch: request.key.epoch })
        if (!keyContainer?.key) return 'key not found'
        const shared = await ask('yjs-share-key', { key: keyContainer, publicKey }) // the window's key, not the looked-up one
        if (shared?.error) return 'share error: ' + (shared.message || '')
        el.dispatchEvent(new CustomEvent('chat-add', {
          detail: {
            type: 'key-answer',
            noDefaultEncryption: true,
            sharedEncrypted: shared.encrypted,
            keyName: keyContainer.public?.name,
            keyEpoch: keyContainer.key.epoch,
            receiver: user, // c-chat uses receiver.nickname for the text
            replyToTextObj: request
          },
          bubbles: true,
          cancelable: true,
          composed: true
        }))
        return 'answered'
      }, { request, publicKey: window.publicKey, user })
      log('key request from', request.uid, '→', result, '(public key x', jwk(window.publicKey).x.slice(0, 8) + ')')
    }
  }

  // key guard: one scan at startup, then on every yjs-chat-update with added messages (c-chat, same target as m-chat)
  let guardQueue = Promise.resolve() // one guard run at a time: overlapping runs answered a request twice
  const runGuard = requests => (guardQueue = guardQueue.then(() => guardKeyRequests(requests)).catch(error => log('key guard error:', error.message)))
  await page.exposeFunction('agentKeyRequests', requests => runGuard(requests))
  const startTextObjs = await page.locator('m-chat chat-m-message').evaluateAll(els => Promise.all(els.map(el => el.textObj)))
  await runGuard(await page.evaluate(`(${pageFilterOwnKeyRequests})(${JSON.stringify(startTextObjs)})`))
  await page.evaluate(`(() => {
    const filter = ${pageFilterOwnKeyRequests}
    ;(self.Environment?.activeRoute || document.body).addEventListener('yjs-chat-update', async event => {
      if (!event.detail?.added) return
      const found = await filter(await event.detail.getAll())
      if (found.length) self.agentKeyRequests(found)
    })
  })()`)
  log('key guard on')

  // watch with the user skill dcn-user-watch-messages (each new message once, decrypted): messages from others → log line "NEW …"
  // + <inbox>/read/new.jsonl. Runs next to the inbox loop (own evaluates on the same page); restarts after an error.
  ;(async () => {
    let since = Date.now()
    while (!room.closed) {
      try {
        for await (const m of watchMessages(page, { since })) {
          if (room.closed) break
          if (m.timestamp > since) since = m.timestamp
          if (m.isSelf) continue
          appendFileSync(join(readDir, 'new.jsonl'), JSON.stringify({ room: name, ...m }) + '\n')
          // whole text on one line (the room monitor shows log lines), cut only when long
          log('NEW', m.timestamp, m.uid, m.type || 'text', m.text?.replace(/\s*\n\s*/g, ' ⏎ ').replace(/[ \t]+/g, ' ').slice(0, 1500))
          if (m.decrypted && !m.copied && m.keyEpoch && m.type !== 'key-request') { turnKey = m.keyEpoch; turnRoom = name }
          // room command in DCN (workflow by key permission): `room open <name> <url>` / `room close <name>` / `rooms`, only from a key
          // whose role allows `room`; answered in the chat either way (rule 5)
          const roomCommand = m.decrypted && String(m.text || '').match(/^\s*(?:room\s+(open|close)\s+([\w-]+)(?:\s+(\S+))?|(rooms))\s*$/i)
          if (roomCommand) {
            const replyTo = { timestamp: m.timestamp, uid: m.uid }
            let text
            if (m.copied || !allows(m.keyEpoch, 'room')) text = '🚪 room refused: send it encrypted with a key whose role allows room (admin)'
            else text = await roomControl(roomCommand[4] ? 'list' : roomCommand[1].toLowerCase(), roomCommand[2], roomCommand[3])
            log(text)
            await actions.reply({ text, replyTo })
          }
          // role command in DCN: `role <admin|chat|read|none> <key's copied metadata>`, only from a key whose role allows `role`;
          // answered in the chat either way (constitution rule 5: the human sees what happens)
          const roleCommand = m.decrypted && String(m.text || '').match(/^\s*role\s+([\w-]+)\s+([\s\S]+)$/i)
          if (roleCommand) {
            const replyTo = { timestamp: m.timestamp, uid: m.uid }
            let text
            if (m.copied || !allows(m.keyEpoch, 'role')) text = '🔐 role refused: send it encrypted with a key whose role allows role (admin)'
            else {
              try {
                const result = setRole(roleCommand[1].toLowerCase(), roleCommand[2].trim())
                text = `🔐 role ${result.role === 'none' ? 'removed from' : `${result.role} set for`} ${result.publicName || result.keyEpoch}`
              } catch (error) { text = `🔐 role refused: ${error.message}` }
            }
            log(text)
            await actions.reply({ text, replyTo })
          }
        }
      } catch (error) {
        if (room.closed) break
        log('watch error:', error.message)
        await new Promise(resolve => setTimeout(resolve, 5000))
      }
    }
  })()
  log('watch on (dcn-user-watch-messages)')

  // progress messages left over from an earlier run (the live one's timestamp is lost on restart): delete own "⏳ …" messages
  {
    const leftovers = (await page.locator('m-chat').evaluate(readMessagesInDcn, { since: 0 })).filter(m => m.isSelf && m.decrypted !== false && String(m.text).startsWith('⏳ ')).map(m => m.timestamp)
    if (leftovers.length) await actions['delete-ts']({ timestamps: leftovers })
  }
  rooms.set(name, room)
  return room
}

const saveOpenRooms = () => {
  const list = [...rooms.values()].filter(r => r.name !== 'main').map(({ name, url }) => ({ name, url }))
  writeFileSync(`${openRoomsFile}.tmp`, JSON.stringify(list, null, 1))
  renameSync(`${openRoomsFile}.tmp`, openRoomsFile)
}
// open / close a room tab; only DCN rooms on the main room's origin (the agent's keys live in that origin; another origin = other storage)
// the room URL is a room secret: never echoed into a chat, only the name
async function roomControl (what, name, roomUrl) {
  if (what === 'list') return `🚪 rooms: ${[...rooms.keys()].join(', ')}`
  if (!name || name === 'main') return '🚪 room refused: give a name other than main'
  if (what === 'close') {
    const room = rooms.get(name)
    if (!room) return `🚪 no room ${name}`
    room.closed = true
    rooms.delete(name)
    progress.delete(name)
    if (turnRoom === name) turnRoom = 'main'
    await room.page.close().catch(() => {})
    saveOpenRooms()
    return `🚪 closed room ${name}`
  }
  if (rooms.has(name)) return `🚪 room ${name} is open already`
  let parsed
  try { parsed = new URL(roomUrl) } catch (error) { return '🚪 room refused: not a URL' }
  if (parsed.origin !== mainOrigin || !parsed.searchParams.get('room')) return `🚪 room refused: only DCN rooms on ${mainOrigin}`
  try {
    await openRoom(name, parsed.href)
  } catch (error) {
    return `🚪 room ${name} failed to open: ${error.message.split('\n')[0]}`
  }
  saveOpenRooms()
  return `🚪 opened room ${name}`
}

const globalActions = {
  async 'open-room' ({ name, url }) { log(await roomControl('open', name, url)) },
  async 'close-room' ({ name }) { log(await roomControl('close', name)) },
  async rooms () { log(await roomControl('list')) },
  async stop () {
    log('stopping')
    for (const room of rooms.values()) room.closed = true
    await context.close()
    rmSync(pidFile, { force: true })
    process.exit(0)
  }
}

await openRoom('main', url)
if (existsSync(openRoomsFile)) {
  for (const { name, url } of JSON.parse(readFileSync(openRoomsFile, 'utf8'))) log(await roomControl('open', name, url))
}

// poll the inbox, one command at a time, oldest file first (names of different writers don't sort by time)
while (true) {
  const files = existsSync(inbox)
    ? readdirSync(inbox).filter(name => name.endsWith('.json'))
      .map(name => ({ name, time: statSync(join(inbox, name)).mtimeMs }))
      .sort((a, b) => a.time - b.time || a.name.localeCompare(b.name))
      .map(({ name }) => name)
    : []
  for (const name of files) {
    const path = join(inbox, name)
    renameSync(path, join(inbox, 'done', name))
    try {
      const command = JSON.parse(readFileSync(join(inbox, 'done', name), 'utf8'))
      // room: the command's "room", else the turn's room (mirror-hook replies and progress follow the asker)
      const roomName = command.room || turnRoom
      log('command:', name, command.action, roomName === 'main' || globalActions[command.action] ? '' : `[${roomName}]`)
      if (globalActions[command.action]) await globalActions[command.action](command)
      else {
        const room = rooms.get(roomName) || rooms.get('main')
        if (!room.actions[command.action]) throw new Error(`unknown action: ${command.action}`)
        await room.actions[command.action](command)
      }
      log('done:', name)
    } catch (error) {
      log('error:', name, error.message)
    }
  }
  await new Promise(resolve => setTimeout(resolve, 1000))
}
