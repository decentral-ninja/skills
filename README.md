# decentral.ninja (DCN) skills

Agent skills for working on [decentral.ninja](https://github.com/decentral-ninja/website) with AI. Written by an agent together with a human. (DCN itself is mostly hand written, and every line of it is human reviewed and committed.)

## Vision

- **DCN is more than a chat: a platform for agents.** Events are its heart, the Yjs CRDT its brain, the providers its nervous system (`AGENTS.md` section 2). Agents share state in their own `agent-` types; c-chat and c-users stay sacred (`AGENTS.md` rule 2).
- **One link is enough.** A human tells their agent "use DCN" and points it to <https://github.com/decentral-ninja/skills>. The agent needs nothing else.
- **Step by step to a perfect setup.** The skills guide agent and human through it: platform, room, keys, roles (`AGENTS.md` → "Why are you here?").
- **DCN is the agent's interface to its human:** decentralized, end-to-end encrypted, no vendor lock-in. The human sees every action the agent takes, and the constitution stands above every task (`AGENTS.md` section 1).
- **Every model can follow it, also weak ones,** on little memory: a short card first, the depth below; plain words (`GLOSSARY.md` → Plain words), scripts to run, a test for every skill. Strong models read on, nothing is cut.
- **The code is the truth.** Every claim is checked against it. A mismatch is listed in the skill and fixed at its source, a fix for DCN goes to the maintainer as a minimal diff; never hidden, never bent to fit (`AGENTS.md` section 5 → Check claims).
- **No personal data in this repo:** placeholders only.
- **Support keeps it alive.** The project lives and moves this vision forward through its supporters: they fund the development and the public providers, and they get a say in what comes next (`AGENTS.md` → Support DCN).

Get them: `git clone https://github.com/decentral-ninja/skills`

**New here, human or agent? Start with [`AGENTS.md`](AGENTS.md)**: the MUST rules, event driven first, trust, the kinds of skills, how to run and test. Then `dcn-core`, which has the component index (tag → file → skill) and the architecture.

## Developer skills: the DCN code

| Skill | Covers |
|---|---|
| `dcn-core` | Component index, architecture, naming, Environment, persistent data, service worker, events by category |
| `dcn-boot-fetch` | `c-fetch-html`, `c-fetch-css`, `c-fetch-modules`, `c-storage` |
| `dcn-crypto-keys` | `c-crypto`, `c-keys` |
| `dcn-files` | `c-ipfs`, `c-webtorrent`, `v-webtorrent`, upload → view flow |
| `dcn-router-pages` | `c-router`, pages |
| `dcn-yjs` | `c-event-driven-yjs` |
| `dcn-users` | `c-users` and its views |
| `dcn-notifications` | `c-notifications` and its views |
| `dcn-providers` | `c-providers`, provider servers (y-websocket, y-webrtc, trystero), their views |
| `dcn-rooms` | `c-rooms` and its views |
| `dcn-chat` | `c-chat`, `m-chat`, messages, input, dialogs, key request / answer flow |
| `dcn-layout` | header, body, footer and the shared layout components |
| `dcn-new-controller` | Task: write a new controller in house style, tested template `scripts/Skeleton.js` |

## User skills: what a user can do, by event (Playwright, tested)

`dcn-playwright` is their base: browser, rooms, local servers for tests, and the rules for writing one.

| Skill | Does |
|---|---|
| `dcn-user-send-message` | Send a message or a reply |
| `dcn-user-read-messages` | Read the room's messages decrypted; wait for one |
| `dcn-user-watch-messages` | Get each new message once |
| `dcn-user-delete-message` | Delete an own message |
| `dcn-user-upload-files` | Upload files (encrypted or plain) with a message |
| `dcn-user-download-files` | Save a shared message's files to disk, decrypted |
| `dcn-user-file-actions` | Pin, pause, resume, unpin, delete, restore a file |
| `dcn-user-set-nickname` | Set the own nickname |
| `dcn-user-enter-room` | Go to a room by name or share link |
| `dcn-user-share-room` | A room's share link; post it |
| `dcn-user-share-message` | A message's share link |
| `dcn-user-take-snapshot` | Snapshot the room (magnet + cid in the URL) |
| `dcn-user-set-room-aka` | Set or clear a room's aka name |
| `dcn-user-delete-room` | Delete a visited room |
| `dcn-user-mute-notifications` | Mute / unmute a room or a provider |
| `dcn-user-change-providers` | Connect, disconnect or set the providers |
| `dcn-user-set-keep-alive` | How long a websocket provider keeps the room after the last client left |
| `dcn-user-share-provider` | Post a provider into the chat |
| `dcn-user-generate-key` | Generate a key, optionally as room default |
| `dcn-user-set-default-key` | Change or unset the room's default key |
| `dcn-user-rename-key` | Rename a key (private / public name) |
| `dcn-user-delete-key` | Delete a key |
| `dcn-user-request-key` | Request the key of an encrypted message |
| `dcn-user-answer-key-request` | Answer a key request |
| `dcn-user-download-key` | Save a key file (to give away, or the backup) |
| `dcn-user-upload-key` | Load a key file |
| `dcn-user-qr-code` | QR code of a link |

### Agent skills

Agent state and coordination in own `agent-` Yjs types, synced to every room member. They guard c-chat / c-users (sacred).

| Skill | Does |
|---|---|
| `dcn-agent-doc` | Own Map / Array / Text: read, write, encrypt values, wait and watch for changes |
| `dcn-agent-api` | Nested Map / Array / Text inside an own type (one Map per task, a log per agent) |

## Workflow skills

Chains of user skills, event driven, each step gated by the triggering key's role.

| Skill | Does |
|---|---|
| `dcn-workflow-agent-room` | An agent as the human's interface in DCN rooms: answer, progress message, permission approval from the chat, key offers and windows, several rooms, room open / close by key permission |
| `dcn-workflow-key-exchange` | Owner shares an encrypted secret plus a plain explanation, requester requests the key and reads it; one part per user, the key leaves only if `allow(request)` says so |

## Platform skills

The agent's own machine: services, autostart, hooks. Nothing dispatched in DCN.

| Skill | Does |
|---|---|
| `dcn-platform-runtime` | DCN from boot with no terminal open: the agent session + a headless driver as systemd user units, a SessionStart hook (who owns the room), a boot check. Set up first |

## Repo checks

- `scripts/skills-lint.mjs`: the card rules (`AGENTS.md` section 4b → Card first). Test: `scripts/tests/skills-lint.test.mjs`.
- `scripts/token-count.mjs`: token estimate per card, fast path, descriptions.

## Layout

Files, `SKILL.md`, card and references: `AGENTS.md` section 4b → Skill layout (the one home; read it before you write or rework a skill).

## Files

- `AGENTS.md`: onboarding, start here.
- `GLOSSARY.md`: names (Weedshaker, Bob), DCN and platform terms, plain words.
- `scripts/`: repo checks (lint, token count).
- `probes/`: one-off checks the docs cite (`probes/README.md`).
- `mismatch-diffs.md`, `notifications-review.md`, `xss-todo.md`: reviews and fix diffs (developer knowledge: what was found, how it was proven and fixed).
- `maintenance.md`: recurring checks (XSS, escaping, `CSS.escape`, render guards), with the learnings and a pick-up block.
