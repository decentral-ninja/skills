---
name: dcn-user-answer-key-request
description: Answer a key request in decentral.ninja (DCN) as a user, sending the requested key encrypted for the requester only, like chat-a-key-request-message: `yjs-get-user`, `yjs-share-key`, `chat-add` key-answer. Use when a script, test or agent should give a key to someone who asked for it, after checking who asks.
---

# Answer a key request

| | |
|---|---|
| Dispatch | on the key-request's `chat-m-message`: `yjs-get-key` { epoch }, `yjs-get-user` { uid } (requester's public key), `yjs-share-key` { key, publicKey }, `chat-add` { type: 'key-answer', … } (`atoms/keyRequestMessage/KeyRequestMessage.js:24`) |
| Listen | `yjs-chat-update`: the own key-answer |
| Result | `{ timestamp, keyEpoch, receiverUid }` |
| Runtimes | Playwright: yes. Iframe: not without the user's explicit confirmation per answer (todo 8b) |

## Example (Playwright)

```js
import { waitForMessage } from '../dcn-user-read-messages/scripts/read-messages.mjs'
import { answerKeyRequest } from './scripts/answer-key-request.mjs'

const request = await waitForMessage(alice.page, { timestamp }) // bob's key request (requestKey returned its timestamp); request.type === 'key-request'
// check who bob is first
await answerKeyRequest(alice.page, request.timestamp)
```

## Notes

- **Check the requester first**: whoever gets the key reads everything encrypted with it, past and future (`dcn-core`: Scripts and AIs in the chat). A workflow should never answer automatically, without condition, e.g. a certain public key match.
- The shared key is encrypted with the requester's public key (`publicKey384` if present); the private JWK never leaves DCN unencrypted.
- Test: `tests/answer-key-request.test.mjs` runs the whole exchange: alice encrypts, bob requests, alice answers, bob decrypts.
