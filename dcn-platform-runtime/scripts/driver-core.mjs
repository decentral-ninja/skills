// The driver's pure parts (skill dcn-platform-runtime), no I/O: which DCN messages become prompts, the prompt header, the batch.
// Kept apart from driver.mjs so tests can check them without an agent SDK.

/**
 * A message from <inbox>/read/new.jsonl (agent-session.mjs watch) or messages.json (inbox `read`).
 * @typedef {{ room?: string, timestamp: number, uid: string, nickname?: string, isSelf: boolean, encrypted: boolean, decrypted: boolean, copied: boolean, keyEpoch?: string, text?: string }} DcnMessage
 */

/** The registry task a key's role needs so its messages become prompts (AGENTS.md 3b: roles are your construct). */
export const PROMPT_TASK = 'prompt'

/**
 * Only trusted content steers the agent (AGENTS.md 3): from someone else, encrypted, decrypted, not a copy, and the key's role
 * allows the task `prompt`.
 * @param {DcnMessage} m
 * @param {(keyEpoch: string|undefined, task: string) => boolean} allows roles.mjs allows
 * @return {boolean}
 */
export const isPrompt = (m, allows) => !m.isSelf && m.encrypted && m.decrypted && !m.copied && allows(m.keyEpoch, PROMPT_TASK)

/**
 * The line the agent sees above each message: room, sender, and the replyTo it answers with (inbox `reply`).
 * @param {DcnMessage} m
 * @param {string|null} role
 * @return {string}
 */
export const header = (m, role) => `[DCN room ${m.room || 'main'} · ${m.nickname || '?'} · role ${role} · replyTo { "timestamp": ${m.timestamp}, "uid": ${JSON.stringify(m.uid)} }]`

/**
 * Everything that came in during a turn goes in as ONE prompt: one turn per message lets a spam burst queue dozens of turns and
 * hold back the human's messages.
 * @param {string[]} texts oldest first
 * @return {string}
 */
export const batch = texts => texts.length === 1 ? texts[0] : `${texts.length} messages came in during the last turn (oldest first):\n\n${texts.join('\n\n')}`

/**
 * Messages written while the driver was down: one batch prompt, so an old "y" decides nothing.
 * @param {string[]} texts oldest first
 * @return {string}
 */
export const catchUpPrompt = texts => `Messages while you were down (catch-up, oldest first; an old y / n decides nothing, ask again if unclear):\n\n${texts.join('\n\n')}`

/**
 * Resume the last session only after a crash in the same boot. After a reboot a fresh session starts: the old one's context is
 * stale, and the startup prompt (todo, "ready" message) never runs in a resumed session.
 * @param {{ sessionId?: string, ended?: boolean, bootId?: string }} state the driver state file
 * @param {string} bootId this boot's id (/proc/sys/kernel/random/boot_id)
 * @return {string|undefined} the session id to resume, or undefined for a fresh session
 */
export const resumeId = (state, bootId) => state.sessionId && !state.ended && state.bootId === bootId ? state.sessionId : undefined

/**
 * The notice for a message that has to wait: a running turn holds the queue (a long turn, or one waiting on a permission answer),
 * and without a word the human thinks the agent hangs. Sent once per turn.
 * @param {number} startedAt the running turn's start (ms)
 * @param {number} [now]
 * @return {string}
 */
export const queuedNotice = (startedAt, now = Date.now()) => `📥 queued: a turn runs since ${Math.max(0, Math.round((now - startedAt) / 60000))} min. Your message goes in after it. "stop" ends the turn.`

/**
 * Driver commands, the whole message text (admin only, see driver.mjs): handled by the driver itself, never queued behind the turn.
 * @param {string} text
 * @return {'stop'|'restart'|null}
 */
export const command = text => {
  const t = String(text || '').trim()
  if (/^(driver )?(stop|interrupt)$/i.test(t)) return 'stop'
  if (/^driver restart$/i.test(t)) return 'restart'
  return null
}
