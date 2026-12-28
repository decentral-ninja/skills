# c-chat

| Key | Value |
|---|---|
| Tag | `c-chat` |
| File | `src/es/chat/es/components/controllers/Chat.js` (submodule `chat`) |
| Class | mixin `Chat(ChosenHTMLElement = WebWorker())` |
| Typedefs | `TextObj`, `ChatEventDetail`; `UsersContainer` from `Users.js`, `KEY_CONTAINERS` from `Keys.js`, `ENCRYPTED` / `ENCRYPTED_ERROR` / `JSON_WEB_KEY_TO_CRYPTOKEY_ERROR` from `Crypto.js` |
| Namespace / event names | none; event names are fixed |
| Listens on | itself (`chat-*`, `yjs-get-chat-event-detail`: sent by its child views); `globalEventTarget` (the rest) |
| Dispatches from | itself |
| Answers | resolve only (`chat-find`, `chat-get-text-obj`, `yjs-get-timestamps-of-messages`); resolve or dispatch (`yjs-get-chat-event-detail`) |
| Needs | `c-event-driven-yjs` (`yjs-doc` → Y.Array, `yjs-chat-observe`), `c-users` (`yjs-users`, `yjs-get-nickname`, `yjs-nickname`), `c-keys` (`yjs-get-key`, `yjs-get-active-room-default-key`, `yjs-encrypt`) |
| Lifecycle | connectedCallback: listeners. connectedCallbackOnce: `yjs-doc` `getArray('chat-test-1')` with `observe: 'yjs-chat-observe'`, `yjs-get-nickname`. disconnectedCallback: removes the listeners |

Holds the room's messages in a Y.Array and turns every change into `yjs-chat-update`.

**Attributes:** none.

**The array:** `getArray('chat-test-1')`; `c-event-driven-yjs` prefixes the room, so it is `<room>-chat-test-1`, the name the y-websocket server observes for notifications. The name is fixed for good: once set, renaming it would break all older chats ("So keep it!"). Messages are appended with `push([textObj])`.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer |
|---|---|---|---|---|---|
| `user` | `chat-add` | itself | `type?`, `input?` (an element with `value`), `replyToTextObj?`, `key?` (`{ epoch }`), `noDefaultEncryption?`, `encrypt?` (key epoch), `clear?`, plus fields per type (table below) | Builds a `TextObj`, encrypts it, pushes it. Default type: only if `input.value` is not empty; empties `input.value` unless `clear === false` | none |
| `user` | `chat-delete` | itself | a `TextObj` (`timestamp`, `uid`, `type?`), `forceDelete?` | Deletes the message with this `timestamp` + `uid`, only if it is the own `uid`, `type === 'key-request'`, or `forceDelete`. Deletes run one after the other (queue; Yjs needs that). **`forceDelete` is a developer skill:** only for `key-answer`s sent to me (the derived public key is mine), as `m-chat` does in the key cleanup (also answers for me whose key `c-keys` refused, see `references/m-chat.md`: Keys). User skills and Playwright must not set it: they may only delete messages of their own `uid` | none |
| `user` | `chat-find` | itself | `propNames` (path, e.g. `'key.epoch'`), `value`, `resolve` | All messages where the path resolves and equals `value`. Each step must be truthy; a message without the path is skipped | resolve: enriched `TextObj[]` |
| `user` | `chat-get-text-obj` | itself | `textObj` (`timestamp`, `uid`), `resolve` | Looks it up in `allTextObjsInSync` | resolve: enriched `TextObj` or `undefined` |
| `user` | `yjs-get-chat-event-detail` | itself | `resolve?` | The last `ChatEventDetail` (Promise; waits for the first one) | resolve, else `yjs-chat-event-detail` |
| `dev` | `yjs-chat-observe` | `globalEventTarget` | `ObserveEventDetail` | Builds `ChatEventDetail` | dispatches `yjs-chat-update` |
| `dev` | `yjs-get-timestamps-of-messages` | `globalEventTarget` | `resolve` | Timestamps of `allTextObjsInSync`, in insertion order | resolve: `number[]` |
| `answer` | `yjs-users` | `globalEventTarget` | `UsersEventDetail` | Takes the own `uid` (first time) and keeps `getData` for `allUsers` | none |
| `answer` | `yjs-nickname` | `globalEventTarget` | `{ nickname }` | Updates the nickname for new messages | none |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `answer` | `yjs-chat-update` | Every change of the array, and once when the array arrives (then `added` / `deleted` are `undefined`) | `ChatEventDetail` `{ getAll, getAdded, added, getDeleted, deleted }` |
| `dev` | `chat-deleted` | For each deleted message, when someone calls `getDeleted()` | the deleted `TextObj` (`c-webtorrent` listens) |

**`ChatEventDetail`:** `getAll()`, `getAdded()`, `getDeleted()` each run once per event (cached), in a web worker, and return enriched `TextObj[]`. They also update `allTextObjsInSync` (`Map<'<timestamp>_<uid>', TextObj>`): `getAll` / `getAdded` set, `getDeleted` deletes. So the map is only filled when someone calls them (`c-rooms` calls `getAll()` on every update). `added` / `deleted` are the counts of yjs **Items**, not of messages: Yjs merges consecutive inserts of one client into one Item (`content.arr` with several messages), and a client that gets changes in one update (resync after being away) can get one Item for a whole run of messages. `getAdded` / `getDeleted` read every `arr` entry (`flatMap`, chat `2ce14c2`, 2026-12-28; before, `Object.assign(...arr)` folded a run into one message: the "ghost" after a remote batch delete. Worse, `Object.assign` writes into its first argument, `arr[0]`, the very object Yjs keeps as content: the local `Y.Array` then held a copy of the run's last message instead of the first one, so even `getAll()` (and `dcn-user-read-messages`) showed one message twice and lost one until reload; test `dcn-user-read-messages` "messages that arrive while away come in complete"). Never mutate objects from `toArray()` / `item.content`: copy first (`{ ...textObj }`). Count messages with the returned `TextObj[]`, never with `added` / `deleted`; code against older chat versions should use `getAll()`.

**Enriched** (`Chat.enrichTextObj`): adds `isSelf` (`textObj.uid === ` own `uid`: this client sent the message; a received `key-answer` is never `isSelf`) and `updatedNickname` (current nickname of that `uid` from `allUsers`, else the stored `nickname`).

**`chat-add` types**

Every message starts with `{ uid, nickname, timestamp: Date.now(), sendNotifications: true, text: '', encrypted: false }`.

| `detail.type` | Extra fields in the `TextObj` |
|---|---|
| none (default) | `text` = `input.value`, `includesMagnet`, `replyTo?` `{ timestamp, uid }` |
| `jitsi-video-started` / `jitsi-video-stopped` | `type`, `src` = `detail.iframeSrc`, `text` = the type |
| `share-provider` | `type`, `id` = `detail.id`, `text` = `input.value` |
| `key-request` | `type`, `text: 'Requesting key...'`, `key` = `detail.key`, `replyTo` |
| `key-answer` | `type`, `text` (who / which key), `sharedEncrypted`, `keyName`, `keyEpoch`, `replyTo` |

Senders: `chat-a-input` (default, jitsi), `chat-m-share-dialog` (type from its `chat-add-type` attribute, e.g. `share-provider` inside `chat-m-provider`; `clear: false`), `chat-a-key-request-button` (key-request), `chat-a-key-request-message` (key-answer).

**Encryption** (of the message in the CRDT; a file linked in it by a magnet URI has its own file encryption, same or another key or none, see `dcn-files`: Two encryption layers): the key is picked in this order:

1. `detail.key.epoch` → `yjs-get-key` (the local key with that epoch, if there is one)
2. `noDefaultEncryption` → no encryption
3. `encrypt` (a key epoch string) → `yjs-get-key`
4. else the room's default key (`yjs-get-active-room-default-key`)

With a key, `yjs-encrypt` encrypts `JSON.stringify({ text, id, src })`. On success `text`, `id` and `src` become `encrypted: <first 10 chars of the cipher>...`, `encrypted` = the `ENCRYPTED` result plus `encrypted.key.public` = the key container's `public` (`{ name }`). Without a key, or on an encryption error, the message is pushed **unencrypted**. That is on purpose: the user is responsible for checking that the key works before sending something sensitive.

Never encrypted: `nickname`, `replyTo` and the other metadata (encrypting them is planned), `key`, `keyName`, `keyEpoch`. `sharedEncrypted` is encrypted on its own (ECDH, see `dcn-crypto-keys`: sharing a key).

**Key request / answer:** a `key-request` is a public message (sent with `noDefaultEncryption`; the requester does not have the key, so step 1 finds nothing). Its `key` is `{ public: { name }, epoch, derived? }` of the missing key. The epoch is a fixed id that does not reveal the key. Whether a key-request is shown is up to the views (only to users holding that key); code comment at `chat-delete`: "only people in possession of key can see type=key-request messages and for that are also allowed to delete those". A `key-answer` carries `keyEpoch` and `keyName`, not a `key` object.

**Flow** (user's view, from the page `p-encryption`, `src/es/components/pages/Encryption.js`, route `?page=/encryption`). Sync key = AES-GCM/256 (encrypts messages), async key pair = ECDH/P-384 (only to exchange sync keys); files are encrypted with wormhole-crypto.

1. Foo picks or generates a sync key at the input field (key icon) and sends a message encrypted with it (`encrypt` / default key).
2. Bar cannot read it and sees a button to request the key → `chat-a-key-request-button` sends a `key-request` (public, holds the key epoch) and puts that epoch on Bar's whitelist together with the encrypted message as a sample (`yjs-accept-key-from` `set`, see `dcn-crypto-keys` → `references/c-keys.md`: Whitelist). Without that entry, Bar's `c-keys` refuses any received key, and a key that does not decrypt the sample too.
3. Foo, who holds that key, sees the request and a button to send the key → `chat-a-key-request-message` sends a `key-answer`: the sync key encrypted with a key derived from Foo's private key and Bar's public key (`sharedEncrypted`).
4. Bar derives the same key from Bar's private key and Foo's public key, decrypts and stores the sync key; Foo's messages become readable for Bar (and anyone holding the key).
5. If Bar had no active key, the received key becomes Bar's default key (see `dcn-crypto-keys`).
6. The cleanup below removes the consumed request and answer.

**Key exchange cleanup** (`m-chat`, `digestKeyAnswer`, `Chat.js:541–649` in molecules):
1. with `forceDelete`: the `key-answer` itself, as soon as this client could decrypt it (it was for me), also when `c-keys` refused the key. Answers for others stay for their receiver.

After the key was accepted, it removes the epoch from the whitelist (`yjs-accept-key-from` `remove`) and deletes
2. its own messages with `key.epoch` = the received key's epoch (`chat-find`, only `isSelf`),
3. with `forceDelete`, the messages with `key.epoch` = `keyEpoch` of the answer (`keyAnswerTextObjs`), but only those whose `sharedEncrypted.key.derived.publicKeyEpoch` is the receiver's (= ours, since we could decrypt the answer). Requests of other users (no `sharedEncrypted`) stay open until they get their own answer. Without `derived` on the consumed answer, all found messages are deleted.

`derived` = `{ privateKeyEpoch, publicKeyEpoch }` from `crypto-derive-key`: the sharer's private key and the receiver's public key.

Code vs typedefs (as is, not fixed):

- `TextObj` lacks `key`, `sharedEncrypted`, `keyName`, `keyEpoch` (key-request / key-answer fields).
- JSDoc of the mixin says `ChosenHTMLElement = HTMLElement`; the code defaults to `WebWorker()`.
- `usersData` is typed as a function returning `{ allUsers, users }`; it is `getData` from `yjs-users`, which returns a Promise.
- `ChatEventDetail.added` / `deleted` are typed `number`; `undefined` on the first dispatch.

**Mismatches / TODOs in the code**

- The nickname for new messages is asked once (`yjs-get-nickname`, `:376`) and then only follows `yjs-nickname` events (`:320`). After a reload it can come back as the room's earlier random `no-name-…` (likely asked before the room's data is loaded), and every message of that session stores it in `nickname`. Others see the right name, because the UI shows `updatedNickname` from the users map (`:442`); only the stored name is stale. Seen once with a persistent profile (`dcn-playwright` profile test, 2026-12-21), not reproduced in three probe runs. Minor.
- `noDeleteAnimation`: `chatAddEventListener` sets `textObj.noDeleteAnimation = true` (`:148`, default branch only), but the `TextObj` typedef (`:5-32`) doesn't list it, and `TextObjDeleted` (`molecules/message/Message.js:37`) types it as `false`. Minor (typedef only).
