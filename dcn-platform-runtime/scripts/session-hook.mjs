// Claude Code SessionStart hook (skill dcn-platform-runtime): every new agent session learns at once who owns the DCN room.
//   1. Enrolls the session id in DCN_AGENT_SESSIONS (the gate file of mirror-hook.mjs / approve-hook.mjs), so they cover the session
//      from its first tool call.
//   2. Prints additionalContext (not for the driver's own session, env DCN_DRIVER):
//      driver unit active → the driver owns the room: no own room watch, don't answer room messages from this session;
//      driver unit down   → run the DCN startup now and watch the room yourself.
//   Without the hint a terminal session can't tell: two sessions answer the same message, or (seen) none listens at all.
// Settings (environment, e.g. in the hook command): DCN_AGENT_SESSIONS (gate file; unset = no enrolling), DCN_DRIVER_UNIT
//   (systemd user unit of the driver, default dcn-driver.service), DCN_SYSTEMCTL (default systemctl; tests point it to a stub).
// Never blocks the session: any error → exit 0 silently.
import { readFileSync, appendFileSync, existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

try {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  const id = input.session_id
  if (!/^[0-9a-f-]{36}$/.test(id || '')) process.exit(0)
  const gate = process.env.DCN_AGENT_SESSIONS
  if (gate) {
    const sessions = existsSync(gate) ? readFileSync(gate, 'utf8').split('\n') : []
    if (!sessions.includes(id)) appendFileSync(gate, `${id}\n`)
  }
  if (!process.env.DCN_DRIVER) {
    const unit = process.env.DCN_DRIVER_UNIT || 'dcn-driver.service'
    const result = spawnSync(process.env.DCN_SYSTEMCTL || 'systemctl', ['--user', 'is-active', unit], { encoding: 'utf8', timeout: 3000 })
    const additionalContext = (result.stdout || '').trim() === 'active'
      ? `DCN: ${unit} owns the DCN room. Do not watch the room and do not answer room messages from this session.`
      : `DCN: ${unit} is down. Run the DCN startup now (skill dcn-platform-runtime → Startup by hand) and watch the room yourself.`
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext } }))
  }
} catch (error) {}
process.exit(0)
