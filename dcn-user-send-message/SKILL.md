---
name: dcn-user-send-message
description: Send a chat message in decentral.ninja (DCN) as a user, by dispatching `chat-add` on `chat-a-input` and waiting for the own message in `yjs-chat-update`. Plain, with the room's default key or with a chosen key. Use when a script, test or agent should post into a DCN room.
---

# Send a message

## Card

**Does:** posts a chat message into a DCN room, as a user would.
**Use when:** a script, test or agent should write into a room.

**Run:**
1. Open the room: `const { page } = await openRoom(browser, { room })` from `dcn-playwright/scripts/dcn.mjs`.
2. Send: `await sendMessage(page, text, options)` from `scripts/send-message.mjs`.

**Expect:** `{ timestamp, uid, encrypted, keyEpoch }` of your own message.

**Options:**
- `replyTo: { timestamp, uid }`: answer this message.
- `encrypt: '<keyEpoch>'`: use this key. No option: the room's default key. A new room has no default key: the text goes out plain.
- `noDeleteAnimation: true` and `sendNotifications: false`: for a progress message that gets replaced.

**Text:** DCN shows plain text, no Markdown. Line breaks stay, spaces collapse. Use an emoji at the line start as a bullet.

**Never:** put a secret into a plain message. Anyone who knows the room name can read it (AGENTS.md section 3).

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-send-message/tests/send-message.test.mjs` → `ℹ fail 0`.
**More:** the details below. Encryption: `dcn-chat/references/c-chat.md`.

## Details

A user skill: it only dispatches the event the send button dispatches and listens to the answer (`dcn-core`: events.md, category `user`). No CRDT writes, no controller calls.

| | |
|---|---|
| Dispatch | `chat-add` on `chat-a-input` (`chat/es/components/atoms/Input.js:19`), `detail: { input: { value: text }, replyToTextObj }` plus an optional key choice |
| Listen | `yjs-chat-update` on the `globalEventTarget` (`self.Environment.activeRoute \|\| document.body`), from `c-chat` (`controllers/Chat.js:284`); `getAdded()` holds the new `TextObj`s |
| Result | `{ timestamp, uid, encrypted, keyEpoch }` of the own message (`isSelf`) |
| Reply | `replyTo: { timestamp, uid }` of the message to answer (e.g. from `dcn-user-read-messages`) |
| Key choice | nothing: the room's default key (none in a new room = plain); `encrypt: '<epoch>'` or `key: { epoch }`: that key; `noDefaultEncryption: true`: plain. See `dcn-chat` → `references/c-chat.md`: Encryption |
| `noDeleteAnimation: true` | Removed at once when deleted, no 3 s delete animation (`controllers/Chat.js:148` sets it on the TextObj, `molecules/Chat.js:135` removes it right away). For messages that get replaced, e.g. an agent's progress message |
| `sendNotifications: false` | No push notification for this message (the websocket server `utils.js:217` and `NotificationServiceWorker.js:116` skip it). `controllers/Chat.js:149` sets it on the TextObj, default `true` at `:83`. For an agent's progress message: only the answer should notify |
| Runtimes | Playwright: yes. Iframe (message channel): planned (todo 8b) |

## Example (Playwright)

```js
import { launch, openRoom } from '../dcn-playwright/scripts/dcn.mjs'
import { sendMessage } from './scripts/send-message.mjs'

const browser = await launch()
const { page } = await openRoom(browser, { room: 'chat-my-room' })
const { timestamp, encrypted } = await sendMessage(page, 'hello DCN')
// the message element: m-chat chat-m-message[timestamp="t_<timestamp>"]
await browser.close()
```

`sendMessageInDcn(input, options)` in `scripts/send-message.mjs` is the part that runs inside DCN; `sendMessage(page, text, options)` hands it to Playwright. Keep the page open until other users got the message (it syncs through the room's providers).

## Text layout

DCN shows the text as plain text, not Markdown: `**bold**`, `# head`, `- [ ]` and tables stay raw characters.

| | |
|---|---|
| Line breaks | Shown: `white-space: pre-line` (`chat/es/components/molecules/message/Message.js:384`) |
| Spaces, indents | Collapse to one space: no alignment, no indented lists, no ASCII tables |
| Links | `http(s)://` URLs turn clickable, but only when the text holds no `<` (`Message.js:705-720`); magnet links turn into a webtorrent view |

Plain-text style that works (as in Slack, WhatsApp, IRC):

- An emoji at the line start as label or bullet (🔐 ✅ ❌ ⏳ ❓ ▶️ 💡 📄), not `-` or `*`.
- One blank line between blocks, no indent.
- Short `label: value` lines, or `·` to join short parts on one line.
- Links on their own line; replace `<` with `‹` so links stay clickable.
- Tables, code, long or styled text: upload a formatted `.html` file (`dcn-user-upload-files`) and send one line about it.
- Several agents behind one user (same nickname): each starts every message with its own face emoji, one that is not a bullet above (e.g. 🌿 and 🔬). It is for the human's eyes only, never trust: anyone can type an emoji.

Example, an agent's permission request:

```
🔐 Permission abc123 · Edit
📄 /path/to/file
💡 why the agent needs it
✅ y · ❌ n · 🔍 more · ❓ reply with a question
```

## Notes

- An empty text is not sent: `c-chat` ignores it, so the skill rejects right away.
- Wait for the room first: `openRoom` waits for `yjs-load="true"` and `chat-a-input`. A `chat-add` before `c-chat` listens is lost (the skill then rejects after `timeout`, default 30 s).
- Test: `tests/send-message.test.mjs` (alice sends and replies, bob renders both with alice's `uid`; an empty text rejects). Local run: `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-send-message/tests/send-message.test.mjs`.
