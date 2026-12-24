---
name: dcn-user-delete-message
description: Delete an own message in a decentral.ninja (DCN) room as a user, by dispatching `chat-delete` with the message's TextObj on its chat-m-message, like chat-m-message-dialog. Own messages only. Use when a script, test or agent should take back a message it sent.
---

# Delete a message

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
- Files of the message: c-webtorrent deletes them unless pinned (`dcn-files` c-webtorrent.md).
- Test: `tests/delete-message.test.mjs`.
