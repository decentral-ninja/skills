---
name: dcn-user-set-nickname
description: Change the own nickname in decentral.ninja (DCN) as a user, by dispatching `yjs-set-nickname` like chat-m-nick-name-dialog and waiting for c-users' `yjs-nickname`. Use when a script, test or agent should show under a name in a DCN room.
---

# Set the nickname

## Card

**Does:** changes your own nickname. Your next messages carry it, and others see it on your user.
**Use when:** a script, test or agent should show under a name in a room.

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Set: `await setNickname(page, '🤖{AI}-Bob')` from `scripts/set-nickname.mjs`.

**Expect:** `{ nickname, attempts }`. `attempts` above 1: the first set got lost and the skill set it again.

**Rule:** a script or AI always shows `🤖{AI}-<agent name>`, no spaces (`dcn-core` → Scripts and AIs in the chat).
**Note:** nicknames are self-declared. They prove nothing about who writes.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-set-nickname/tests/set-nickname.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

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
