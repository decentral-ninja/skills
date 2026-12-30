// Claude Code hook (example for any harness; skill dcn-workflow-agent-room): mirrors the terminal conversation into the DCN room
// through the agent session's inbox (agent-session.mjs), so the human sees everything in DCN.
// UserPromptSubmit → the human's prompt, Stop → the agent's last reply (with the context size); each one `reply` inbox file.
// PreToolUse → one live "⏳ <agent>: <tool> · <what>" progress message (`progress`), removed with the Stop reply.
// PostToolUse / Stop / UserPromptSubmit → settle DCN permission requests decided in the terminal first (approve-hook.mjs).
// The way back (DCN → agent) is the session's watch: <inbox>/read/new.jsonl, which the harness waits on.
// Settings (environment, e.g. in the hook command): DCN_AGENT_INBOX, DCN_AGENT_NAME (as for agent-session.mjs), DCN_AGENT_SESSIONS
// (optional: a file with one harness session id per line; only those are mirrored), DCN_HUMAN_NAME (label of the prompts).
// Never blocks the agent: any error → exit 0 silently.
import { readFileSync, writeFileSync, renameSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'

const inbox = resolve(process.env.DCN_AGENT_INBOX || 'agent-inbox')
const agent = process.env.DCN_AGENT_NAME || 'Agent'
const human = process.env.DCN_HUMAN_NAME || 'Human'
const MAX = 6000 // DCN messages stay readable; longer ones are cut with a note
// the harness conversation and tool details are internal: always room "main" (the admin's room), never the turn's room (a support
// room with outsiders must only see answers in context); encrypted with the admin key if set (DCN_AGENT_ADMIN_KEY: its keyEpoch)
const ADMIN = { room: 'main', ...(process.env.DCN_AGENT_ADMIN_KEY ? { encrypt: process.env.DCN_AGENT_ADMIN_KEY } : {}) }

const lastAssistantText = transcriptPath => {
  const lines = readFileSync(transcriptPath, 'utf8').trim().split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    let entry
    try { entry = JSON.parse(lines[i]) } catch (error) { continue }
    if (entry.type !== 'assistant' || !Array.isArray(entry.message?.content)) continue
    const text = entry.message.content.filter(part => part.type === 'text').map(part => part.text).join('\n').trim()
    if (text) return text
  }
  return ''
}

// tokens the model saw in the last turn = the session's context size (input + cache read + cache write)
const contextTokens = transcriptPath => {
  try {
    const lines = readFileSync(transcriptPath, 'utf8').trim().split('\n')
    for (let i = lines.length - 1; i >= 0; i--) {
      let entry
      try { entry = JSON.parse(lines[i]) } catch (error) { continue }
      const usage = entry.type === 'assistant' && entry.message?.usage
      if (usage) return (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0)
    }
  } catch (error) {}
  return 0
}

try {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const gate = process.env.DCN_AGENT_SESSIONS
  if (gate && !(existsSync(gate) && readFileSync(gate, 'utf8').split('\n').map(line => line.trim()).includes(input.session_id))) process.exit(0)
  const drop = (prefix, command) => {
    const name = `${prefix}-${command.at}-${Math.random().toString(36).slice(2, 8)}.json`
    writeFileSync(join(inbox, `${name}.tmp`), JSON.stringify(command))
    renameSync(join(inbox, `${name}.tmp`), join(inbox, name))
  }
  // a pending DCN permission request (approve-hook) that got decided in the terminal: remove its pending file, the approve hook stops.
  // PostToolUse → the one for this tool call (same tool + input); Stop / UserPromptSubmit → all (the turn moved on).
  const readDir = join(inbox, 'read')
  const settle = match => {
    for (const name of readdirSync(readDir)) {
      if (!/^pending-[0-9a-f]+\.json$/.test(name)) continue
      try {
        if (!match || match(JSON.parse(readFileSync(join(readDir, name), 'utf8')))) rmSync(join(readDir, name), { force: true })
      } catch (error) {}
    }
  }
  if (input.hook_event_name === 'PostToolUse') {
    const same = JSON.stringify([input.tool_name, input.tool_input])
    settle(p => JSON.stringify([p.tool_name, p.tool_input]) === same)
    process.exit(0)
  }
  if (input.hook_event_name === 'Stop' || input.hook_event_name === 'UserPromptSubmit') settle()
  // PreToolUse → the one live progress message (the session coalesces and replaces it), e.g. "⏳ Agent: Bash · Run the tests"
  if (input.hook_event_name === 'PreToolUse') {
    const toolInput = input.tool_input || {}
    const what = toolInput.description || toolInput.command || toolInput.file_path || toolInput.pattern || toolInput.query || ''
    drop('progress', { action: 'progress', at: Date.now(), ...ADMIN, text: `${agent}: ${input.tool_name}${what ? ` · ${String(what).replace(/\s+/g, ' ').slice(0, 140)}` : ''}` })
    process.exit(0)
  }
  let text = ''
  let who = ''
  if (input.hook_event_name === 'UserPromptSubmit') {
    text = String(input.prompt || '').trim()
    // task notifications, system and command messages are not the human's words; DCN messages came from DCN anyway
    if (!text || text.startsWith('<')) process.exit(0)
    // progress right away, before the agent thinks: a long think without tool calls would show nothing (SKILL.md: Progress message)
    drop('progress', { action: 'progress', at: Date.now(), ...ADMIN, text: `${agent}: got your message, thinking…` })
    who = `👤 ${human} (terminal)`
  } else if (input.hook_event_name === 'Stop') {
    text = (input.last_assistant_message || lastAssistantText(input.transcript_path)).trim()
    if (!text) process.exit(0)
    who = `🤖 ${agent} (terminal)`
  } else process.exit(0)
  if (text.length > MAX) text = `${text.slice(0, MAX)}\n… (cut, ${text.length} chars in the terminal)`
  // Stop: how full the session is: the last assistant turn's input tokens
  if (input.hook_event_name === 'Stop') {
    const tokens = contextTokens(input.transcript_path)
    if (tokens) text += `\n\n🧠 context ~${Math.round(tokens / 1000)}k tokens`
  }
  // the turn's answer (Stop) also removes the progress message
  // a terminal prompt: progress back to the room default key and room main (agent-session turnKey)
  drop('mirror', { action: 'reply', at: Date.now(), ...ADMIN, clearProgress: input.hook_event_name === 'Stop', resetTurnKey: input.hook_event_name === 'UserPromptSubmit', text: `${who}:\n${text}` })
} catch (error) {}
process.exit(0)
