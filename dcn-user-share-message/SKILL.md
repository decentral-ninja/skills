---
name: dcn-user-share-message
description: Get the share link of a decentral.ninja (DCN) message as a user (the room's link with an anchor `#t_<ms>`: it opens the room scrolled to that message), like the share icon in chat-m-message-dialog, with a fresh snapshot. Use when a script, test or agent should point someone to one message.
---

# Share a message link

## Card

**Does:** makes a link that opens the room scrolled to one message.
**Use when:** a script, test or agent should point someone to one message.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Get the link: `const { link } = await shareMessage(page, timestamp)` from `scripts/share-message.mjs`. The message must be in the active room.
3. Optional image: `dcn-user-qr-code`.

**Expect:** `{ roomName, timestamp, link }`. `link` is the room link plus `#t_<timestamp>`.

**Note:** the skill does not post the link. To post it, send it as text (`dcn-user-send-message`). An encrypted message stays encrypted: the opener needs the key.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-share-message/tests/share-message.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `yjs-get-chat-event-detail` (the message must be in the active room), `yjs-take-snapshot`, `yjs-merge-active-room` { locationHref } on `chat-a-input` (`molecules/dialogs/MessageDialog.js:176` → `ShareDialog.js:243`) |
| Result | `{ roomName, timestamp, link }`; `link` = the room link + `#t_<timestamp>` |
| Options | `takeSnapshot` (default `true`) |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { sendMessage } from '../dcn-user-send-message/scripts/send-message.mjs'
import { shareMessage } from './scripts/share-message.mjs'
import { qrCode } from '../dcn-user-qr-code/scripts/qr-code.mjs'

const { timestamp } = await sendMessage(page, 'meeting at 10')
const { link } = await shareMessage(page, timestamp)
await qrCode(link, { path: 'message.png' })
```

## Notes

- Opening the link: m-chat scrolls to the message (`scroll-target`), saves it as the room's scroll position and removes the anchor from the URL (`dcn-chat` m-chat.md: Scroll position).
- Not posted into the chat: the message dialog's share dialog has `no-share-in-chat`. To post it anyway, send it as text (`dcn-user-send-message`).
- An encrypted message stays encrypted behind the link: the opener needs the key (`dcn-user-request-key`).
- Test: `tests/share-message.test.mjs` (bob opens the link from another room, lands at the message, reads it).
