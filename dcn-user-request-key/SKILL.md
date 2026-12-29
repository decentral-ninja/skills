---
name: dcn-user-request-key
description: Request the key of an encrypted decentral.ninja (DCN) message from its sender as a user, like chat-a-key-request-button: whitelists the key (`yjs-accept-key-from`) and sends a `key-request` message. Use when a script, test or agent can't read an encrypted message and should ask for its key.
---

# Request a key

## Card

**Does:** asks the sender of an encrypted message for its key. The request is a visible message in the room.
**Use when:** you can't read an encrypted message (`decrypted: false`).

**Run:**
1. Open the room: `openRoom` or `openProfile` from `dcn-playwright/scripts/dcn.mjs`.
2. Find the message: `waitForMessage(page, { timestamp })` from `dcn-user-read-messages/scripts/read-messages.mjs`.
3. Request: `await requestKey(page, message.timestamp)` from `scripts/request-key.mjs`.
4. The holder answers (`dcn-user-answer-key-request`). Then `readMessages` decrypts the message.

**Expect:** `{ timestamp, uid, keyEpoch }` of your key request.

**Fails when:** the message is your own, not encrypted, or you already hold its key.
**Never spam:** request a key once per key epoch, not once per message. An open request counts. The holder deleted your request: don't ask again without a new reason.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-request-key/tests/request-key.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Dispatch | on the encrypted message's `chat-m-message`: `yjs-accept-key-from` { command: 'set', keyEpochs: [[epoch, sample]] }, then `chat-add` { type: 'key-request', noDefaultEncryption: true, key: { public, ...encrypted.key }, replyToTextObj } (`atoms/keyRequestButton/KeyRequestButton.js:27`) |
| Listen | `yjs-chat-update`: the own key-request message |
| Result | `{ timestamp, uid, keyEpoch }` of the key request |
| Runtimes | Playwright: yes. Iframe: planned (todo 8b) |

## Example (Playwright)

```js
import { waitForMessage } from '../dcn-user-read-messages/scripts/read-messages.mjs'
import { requestKey } from './scripts/request-key.mjs'

const secret = await waitForMessage(bob.page, { timestamp }) // alice's encrypted message; secret.decrypted === false
await requestKey(bob.page, secret.timestamp)
// alice: dcn-user-answer-key-request; then bob's readMessages decrypts it
```

## Notes

- Rejects for an own message, an unencrypted one, or a key the user already holds.
- The whitelist makes c-keys accept exactly this key from the answer; m-chat digests the key-answer by itself.
- **Never spam:** request a key once per key epoch, not once per message encrypted with it; a request that is still open counts. The holder deleted your request (declined or cleaned up): don't request it again without a new reason (e.g. the human asks you to). Every request is a visible message in the room.
- Test: covered by `dcn-user-answer-key-request/tests/` (full exchange) and `tests/request-key.test.mjs`.
