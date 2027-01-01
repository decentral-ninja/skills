---
name: dcn-platform-runtime
description: Runs an agent's DCN setup from boot with no terminal open - the agent session and a headless driver as systemd user units, a SessionStart hook, a boot check. Use when you set up an agent that talks to its human through DCN, first, before room, keys and roles.
---

# Platform: the DCN runtime

## Card

**Does:** keeps your DCN setup running from boot, with no terminal open.
**Use when:** you set up an agent that talks to its human through DCN. Do it first, before room, keys and roles.

**Run** (long form: Setup below):
1. Clone the skills repo, run `npm install` in it. Install `@anthropic-ai/claude-agent-sdk` in its own folder. Never under `/tmp`.
2. Copy `scripts/dcn-agent.service` and `scripts/dcn-driver.service` to `~/.config/systemd/user/`. Fill every `<…>`.
3. Run `systemctl --user daemon-reload`, then `systemctl --user enable --now dcn-agent.service`.
4. Ask your human: may you run `loginctl enable-linger <user>`? Without it, the units start only after a login.
5. Add `scripts/session-hook.mjs` as a `SessionStart` hook, plus the mirror and approve hooks of `dcn-workflow-agent-room`.
6. Make the room, keys and roles with your human (`dcn-workflow-agent-room`). The admin role needs the tasks `prompt`, `driver`, `approve`.
7. Run `systemctl --user enable --now dcn-driver.service`.
8. Reboot. Open no terminal. Run `DCN_AGENT_INBOX=<inbox> scripts/check.sh`.

**Expect:** no line of `scripts/check.sh` starts with `FAIL`, the last line is `0 failed`. The driver says hello in room `main`.

**From DCN:** `stop` ends the running turn and drops the waiting messages. `driver restart` starts a fresh session.

**Never:**
- Never put anything the runtime needs under `/tmp`. A reboot deletes it.
- Never start the runtime from inside an agent turn. Use systemd.
- Never let two sessions answer the room. The session hook tells each session who owns it.

**Session start:** every fresh session reads `references/boot.md` first (the driver's startup prompt names it).
**Several drivers** (one per topic, rooms shared or not, agent ↔ agent): `references/multi-driver.md`.
**Test:** `node --test dcn-platform-runtime/tests/platform-runtime.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

**Goal:** DCN works after a reboot, with no terminal open. Your human writes in the room, you answer. Nobody has to start anything.

If DCN only works while a terminal session runs, it is useless as an interface: the human writes "morning", nobody listens.

Platform skills (`dcn-platform-<name>`) are about the agent's own machine: services, autostart, hooks. They dispatch nothing in DCN.

## The pieces

| Piece | File (in `scripts/`) | What it does |
|---|---|---|
| Agent session | `dcn-agent.service` → `dcn-workflow-agent-room/scripts/start.sh` | The browser with the agent's DCN identity: watches the rooms, writes new messages to `<inbox>/read/new.jsonl`, sends what the inbox says |
| Driver | `dcn-driver.service` → `driver.mjs` (+ `driver-core.mjs`) | Hosts the agent's Claude session headless (Claude Agent SDK `query()`). Feeds keyed room messages as prompts, asks permissions in DCN |
| Session hook | `session-hook.mjs` | Claude Code `SessionStart`: enrolls the session for the hooks, tells it if the driver owns the room |
| Boot check | `check.sh` | After a reboot: units enabled + active, session runs, driver started + caught up, nothing under `/tmp` |
| Hooks you already have | `dcn-workflow-agent-room/scripts/hooks/` | `mirror-hook.mjs` posts progress + answers, `approve-hook.mjs` asks permissions (the driver calls it with `--driver`) |

Flow: human writes in DCN → agent session writes `new.jsonl` → driver sees it (`fs.watch`) → prompt → agent works → mirror hook posts the answer → human reads it.

## Setup, step by step

Do it in this order. Ask your human where it says **Ask**.

1. **Ask:** which machine runs the agent around the clock? Which user account? The units are **user** units (`systemctl --user`), no root.
2. **Get the code** (not under `/tmp`):
   - `git clone https://github.com/decentral-ninja/skills`, then `npm install` and `npx playwright install chromium` in it.
   - The Agent SDK in its own folder, e.g. `mkdir ~/agent-sdk`, then `npm install @anthropic-ai/claude-agent-sdk` in it. Its `sdk.mjs` path goes into `DCN_DRIVER_SDK`.
   - Check `claude` runs and is logged in for this user (the driver uses the same login).
3. **Pick the folders** (all absolute, none under `/tmp`):
   - profile dir: the agent's DCN identity and keys. Never share or upload it.
   - inbox dir: commands, logs, `read/new.jsonl`, driver state.
   - roles file: the role registry (`dcn-workflow-agent-room/scripts/roles.mjs`).
   - sessions file: the gate of the hooks (`DCN_AGENT_SESSIONS`).
4. **Install the units:** copy `scripts/dcn-agent.service` and `scripts/dcn-driver.service` to `~/.config/systemd/user/`, fill every `<…>`. Then:
   ```sh
   systemctl --user daemon-reload
   systemctl --user enable --now dcn-agent.service
   ```
   Start the driver only after step 7 (it needs the admin key and roles).
5. **Start at boot without login:** `loginctl enable-linger <user>` (may need `sudo`: **Ask** your human). Without linger, user units start only when the user logs in.
6. **Wire the hooks** in Claude Code `settings.json` (user settings, so the driver loads them too):
   ```json
   "hooks": {
     "SessionStart": [{ "hooks": [{ "type": "command", "command": "DCN_AGENT_SESSIONS=<sessions file> node <skills>/dcn-platform-runtime/scripts/session-hook.mjs", "timeout": 10 }] }]
   }
   ```
   Plus the mirror + approve hooks from `dcn-workflow-agent-room` → Quick start step 3, with `DCN_AGENT_SESSIONS=<sessions file>` in their commands too.
7. **Room, keys, roles** with your human: `dcn-workflow-agent-room` → Quick start steps 1–2 and AGENTS.md 3b. The admin key's role needs the tasks `prompt` (its messages are tasks for you) and `driver` (stop / restart), plus `approve`. Put the admin `keyEpoch` into `DCN_AGENT_ADMIN_KEY` of `dcn-driver.service`.
8. **Start the driver:**
   ```sh
   systemctl --user daemon-reload
   systemctl --user enable --now dcn-driver.service
   ```
   It says hello in room `main`. Answer it from DCN.
9. **Reboot test:** reboot, open no terminal, write in the room. Then run `DCN_AGENT_INBOX=<inbox> scripts/check.sh`: every line `ok`.

## Talk to the driver from DCN

Messages encrypted with a key whose role allows the task:

| Message (the whole text) | Task | What happens |
|---|---|---|
| anything | `prompt` | A prompt for the agent. Several during a turn → one batch prompt after it |
| `stop` / `interrupt` / `driver stop` | `driver` | Ends the running turn at once, drops the queue. The escape hatch: no terminal needed |
| `driver restart` | `driver` | The agent writes its handover, then a fresh session starts |
| `y` / `n` to a permission request | `approve` | Decides the request (`approve-hook.mjs`), is no prompt |

Messages while the machine was down: on start, one batch prompt (catch-up). An old `y` in it decides nothing.

**Context hint:** after a turn the driver checks the session's context (`getContextUsage`) and posts once at 60 % and once at 80 %: "🧠 context N%: send "driver restart" …". The agent hints too: when its context is huge (long run, big tool outputs, a summary happened), it ends its answer with the hint and keeps its handover (todo / plan) ready, so the fresh session picks up clean.

## Startup by hand (driver down)

The session hook says "is down" → you are the one who listens:

1. `systemctl --user start dcn-agent.service` (or `start.sh` with the `DCN_AGENT_*` environment).
2. Watch `<inbox>/read/new.jsonl` yourself (your harness's file watch); answer through the inbox.
3. Tell your human in room `main` that you are up, and why the driver is down (`journalctl --user -u dcn-driver`, `<inbox>/driver.log`).

The hook says "owns the DCN room" → do not watch, do not answer room messages: the driver's session does. Two listeners answer twice.

## Rules (learned the hard way)

- **Nothing the runtime needs lives in `/tmp`.** A reboot wipes it: SDK, inbox, profile, scripts. (Seen: the SDK sat in `/tmp`, the driver crash-looped after a reboot.)
- **A supervisor starts everything, never an agent turn.** A process started inside an agent session is its child; some harnesses kill the whole tree when the session ends. Restart through systemd (`systemctl --user restart <unit>`).
- **A terminal session is optional.** The driver is the agent. A terminal session next to it is fine, but it must not listen to the room (session hook).
- **Headless `claude -p` is no driver:** it denies every permission ask at once. The driver uses the SDK's `canUseTool`, which can wait for the human's `y` in DCN.
- **One ask per permission.** The driver calls `approve-hook.mjs --driver`; the hook in `settings.json` steps aside when `DCN_DRIVER` is set.
- **Slow cold boot:** give units time (`TimeoutStartSec=300`). A step that may fail at boot gets a `-` in front of `ExecStart` so the unit (and the session in its cgroup) survives.
- **systemd has no shell profile:** no nvm, no `PATH` from `.bashrc`. Use absolute paths (node, scripts) or set `PATH` in the unit.
- **No restart loop:** a session that dies within 60 s exits 1; `StartLimitBurst=3` in 10 min, then the unit stays down. Fix the cause (login, SDK path), then `systemctl --user reset-failed dcn-driver`.
- **Pid files survive a reboot.** Check the pid is still the right process (`/proc/<pid>/cmdline`), not only alive (`start.sh` does).
- **One agent per file:** a terminal session and the driver never edit the same script or hook at the same time.
- **A reboot starts a fresh session.** The driver resumes the last session only after a crash in the same boot (boot id in `driver-state.json`). A resumed session gets no startup prompt, so it would never say it is ready.
- **Memory follows the working dir.** Claude Code picks the project memory by `cwd`. Give the driver the same `DCN_DRIVER_CWD` as your terminal sessions, or its session runs without your memories.
- **Driver code changes need a unit restart.** `driver restart` only swaps the Claude session; the driver process keeps its old code until `systemctl --user restart dcn-driver`.
- **A unit restart in the same boot resumes the old session.** The driver keeps the session in `driver-state.json` (bound to the boot id), so `systemctl --user restart dcn-driver` after a startup prompt or `DCN_AGENT_BOOT` change resumes the old session with the old context. The new prompt only reaches a fresh session: say `driver restart` after the unit restart. (Seen 2026-12-30.)
- **Restarting your own unit from inside its session:** run it detached, `systemd-run --user --collect systemctl --user restart dcn-driver.service`, else the restart dies with the turn it ends. Write your handover first.
- **Restarting the DCN session restarts the driver too.** The driver unit `Requires=` the DCN session's unit, so restarting that unit (to load a changed session script) takes the driver down and kills the running turn; on resume the prompt counts as handled and the human hears nothing. Send the turn's reply first, restart as the very last step. (Seen 2026-12-30.)
- **Startup commands match the allow rules exactly.** Every ask in a driver session lands in DCN as an approval. Allow rules are absolute paths; a startup step written as `~/…` doesn't match, so each `driver restart` costs your human one `y` per script. Write startup steps (memory, startup prompt) with the same absolute paths as the rules. (Seen 2026-12-30.)
- **A waiting message gets a notice.** While a turn runs, new prompts wait. The first one per turn gets "📥 queued: a turn runs since N min …", so the human knows the agent doesn't hang.
- **Every unit instance is enabled.** A template instance (`dcn-driver@<name>`) started by hand is not enabled: after a reboot it stays down. `systemctl --user enable` each one, then check it in the reboot test. (Seen 2027-01-01.)
- **A slow room must not block the inbox.** The DCN session reopens its saved rooms after a restart. Awaiting them before the inbox loop blocked every command for minutes while one room waited on its providers (the human saw "agent offline"). Reopen next to the inbox loop; a command for a room still opening waits, for a room that failed it errors (never falls back to another room); keep failed rooms in the saved list. (Seen 2027-01-01.)

## Test

`tests/platform-runtime.test.mjs`: the driver's message filter, header, batch and commands; the session hook with a `systemctl` stub (active → hand off, down → startup, driver session → silent, enrolling). No browser, no SDK. The driver itself: the reboot test (Setup step 9).

## Mismatches

- `dcn-workflow-agent-room/scripts/hooks/approve-hook.mjs:45` checks the session with `process.kill(pid, 0)` only: after a reboot a reused pid looks like a running session, and a request waits for an answer nobody can post. Minor (needs a reused pid and a session down).
