---
name: dcn-user-set-nickname
description: Change the own nickname in decentral.ninja (DCN) as a user, by dispatching `yjs-set-nickname` like chat-m-nick-name-dialog and waiting for c-users' `yjs-nickname`. Use when a script, test or agent should show under a name in a DCN room.
---

# Set the nickname

| | |
|---|---|
| Dispatch | `yjs-set-nickname` { nickname } on `chat-m-nick-name-dialog` (`molecules/dialogs/NickNameDialog.js:29`), **without** `resolve` |
| Listen | `yjs-nickname` on the `globalEventTarget` (c-users), then checks `yjs-get-nickname` (with `resolve`) |
| Result | `{ nickname, attempts }` (`attempts` > 1: the first set got lost and was repeated) |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { setNickname } from './scripts/set-nickname.mjs'

await setNickname(page, '🤖 helper')
// next messages carry the nickname; others see it on the user
```

## Notes

- No `resolve` on purpose: with one, c-users only resolves and never sends `yjs-nickname` (`controllers/Users.js:326`), and c-chat keeps the old nickname for the next messages (`controllers/Chat.js:320`).
- c-users stores the nickname only when the own user entry exists already (`controllers/Users.js:324`), but sends `yjs-nickname` either way. Right after the page load (slow under load) the nickname got lost silently. So the skill checks `yjs-get-nickname` (not `isRandom`, same name) and sets it again every 300 ms until stored (`dcn-users` c-users.md: Mismatches).
- Not covered: "Set as default proposed nickname?" writes localStorage directly in the dialog (`NickNameDialog.js:38`), no event to dispatch.
- Test: `tests/set-nickname.test.mjs` (bob sees alice's new nickname).
