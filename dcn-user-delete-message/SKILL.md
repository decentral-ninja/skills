---
name: dcn-user-delete-message
description: Delete an own message in a decentral.ninja (DCN) room as a user, by dispatching `chat-delete` with the message's TextObj on its chat-m-message, like chat-m-message-dialog. Own messages only. Use when a script, test or agent should take back a message it sent.
---

# Delete a message

## Card

**Does:** deletes one of your own messages in a room.
**Use when:** a script, test or agent should take back a message it sent.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Delete: `await deleteMessage(page, timestamp)` from `scripts/delete-message.mjs`.

**Expect:** `{ timestamp, uid }` of the deleted message.

**Many or old messages:** the example finds only messages near the view. For a batch, see Notes below.
**Never:** delete someone else's message. The skill rejects it. `forceDelete` is no user skill (AGENTS.md section 1, rule 4).

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-delete-message/tests/delete-message.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | `chat-delete` { ...textObj } on the message's `chat-m-message` (`molecules/dialogs/MessageDialog.js:25`) |
| Listen | `yjs-chat-update` on the `globalEventTarget`; resolves when `getDeleted()` holds the message |
| Result | `{ timestamp, uid }` |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { sendMessage } from '../dcn-user-send-message/scripts/send-message.mjs'
import { deleteMessage } from './scripts/delete-message.mjs'

const { timestamp } = await sendMessage(page, 'oops')
await deleteMessage(page, timestamp) // m-chat chat-m-message[timestamp="t_<timestamp>"]
```

## Notes

- Rejects for someone else's message (`isSelf` false). `forceDelete` (delete any message) is a developer action of c-chat, not a user skill.
- **Many or old messages:** the example finds the message by its rendered `chat-m-message`, which exists only near the view (lazy list, `dcn-user-read-messages`). For a batch, take the TextObjs from `getAll()` (`dcn-user-read-messages`) and dispatch `chat-delete` { ...textObj } on any element inside `c-chat`, e.g. `chat-a-input`: the event bubbles to c-chat's listener (`controllers/Chat.js:357`), which deletes own messages and key requests, any message only with `forceDelete` (`:242`). Tested 2026-12-28: batches of 40 and 59 showed live in an open client (one ghost, `dcn-chat` m-chat.md → Mismatches).
- Files of the message: c-webtorrent deletes them unless pinned (`dcn-files` c-webtorrent.md).
- Test: `tests/delete-message.test.mjs`.
