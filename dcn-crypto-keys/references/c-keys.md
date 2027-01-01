# c-keys

| Key | Value |
|---|---|
| Tag | `c-keys` |
| File | `src/es/event-driven-web-components-yjs/src/es/controllers/Keys.js` |
| Class | mixin `Keys(ChosenHTMLElement = HTMLElement)` |
| Typedefs | `options` `{ namespace? }`, `KEY_CONTAINER`, `KEY_ACCEPTS`, `KEY_CONTAINERS`, `RECEIVE_KEY_PARSE_ERROR`; `KEY`, `DECRYPTED` from `Crypto.js` |
| Namespace / event names | `yjs-` |
| Listens on | `globalEventTarget` (its `p-chat` page) |
| Dispatches from | itself |
| Answers | resolve and/or dispatch |
| Needs | `c-crypto` (`crypto-*`), `c-storage` (keys `chat-keys`, `chat-keys-accept-from`), `c-event-driven-yjs` (`yjs-get-room`), `c-rooms` (`yjs-get-active-room`, `yjs-merge-active-room`), `c-users` (`yjs-get-user`) |
| Lifecycle | connectedCallback: listeners; after 2 s (or on the next `yjs-get-keys`) informs about key changes made meanwhile. connectedCallbackOnce: `yjs-get-room` |

Manages all keys used to encrypt messages and files, and shares them between users. The only controller that talks to `c-crypto` (see `dcn-core`: Crypto).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | – | Event name prefix |
| `max-length` | – | History length, default 100 |
| `encrypt-max-length` | – | Default 20 |

**Storage:** all keys of all rooms in one list, `localStorage` key `chat-keys` (prefix `Environment.roomNamePrefix`). A key is only added once per `key.epoch`.

**Adding a key** (`#setKey`, `Keys.js:398`; used by `yjs-set-new-key`, `yjs-set-key`, `yjs-receive-key`), checked in this order:

1. `key.epoch` must be a string matching `^[\w{}":,-]+$`, else `{ error, message: 'Invalid key epoch', jsonWebKey }`.
2. Unless `acceptAnyKey`: the key's `epoch` must be in the whitelist `keyEpochs`, or the sender's `publicKey` in `publicKeys`, else `{ error, message: 'KeyEpoch or publicKey is not listed at chat-keys-accept-from', jsonWebKey }` (`:418`).
3. Unless `acceptAnyKey`: if the whitelist entry has a sample (an `ENCRYPTED` as JSON string), the key must decrypt it (`#decrypt`, the key is not stored yet), else `{ error, message: 'Key does not decrypt the requested message!', jsonWebKey }` (`:419`–`:430`). The requested epoch is public (it is in the `key-request` message), so the sample proves the key is the real one.
4. Already stored (same `epoch`): no change, answers the current list. The first key with an epoch wins.

| Event | `acceptAnyKey` |
|---|---|
| `yjs-set-new-key` | `detail.acceptAnyKey`, default `true` (`#setNewKey`, `:500`): own new keys always pass |
| `yjs-set-key` | `detail.acceptAnyKey`, default `false`. `chat-m-keys-dialog` sends `true` for new and uploaded keys |
| `yjs-receive-key` | always `false` (the listener does not pass it on, `:204`): received keys must be whitelisted |

**Whitelist** (`KEY_ACCEPTS` `{ keyEpochs: [string, string][], publicKeys: [string, string][] }`: map-like `[id, sample]` pairs, sample = an `ENCRYPTED` as JSON string, optional; `localStorage` key `chat-keys-accept-from`, one list for all rooms), changed with `yjs-accept-key-from` (`#acceptKeyFrom`, `:954`):

- `set` (default): `storage-merge` with `arrayFilter: arrayFilterKeyFunction` (`:104`): one entry per id, the first one stays (a second `set` for the same epoch does not replace its sample).
- `remove`: reads the list, removes the entries whose id (`[0]`) matches, `storage-set`. Pass `[[epoch]]`.
- Answers `true` on success, `false` on a storage error, an unknown command, or when both lists are empty.

Who changes it (`dcn-chat`): `chat-a-key-request-button` adds `[epoch, JSON.stringify(encrypted)]` (the message it requests the key for) when the user clicks "request key"; `m-chat` removes it when the key was received (`digestKeyAnswer`) and when the user's own `key-request` message is deleted. So a received key is only stored when it answers an own pending request and decrypts the requested message.

**`KEY_CONTAINER`**

| Field | Meaning |
|---|---|
| `key` | `KEY` from `c-crypto` (`cryptoKey`, `jsonWebKey`, `epoch`, …). `epoch` is its id |
| `disabled` | Reserved for future use |
| `public.name` | Name others see. New keys get a random `no-key-name-…` |
| `private.name` | Own name for the key, never shared |
| `private.origin` | Where it came from: `room`, `timestamp`, `setTimeStamp?`, `self` (own key), and for received keys the sender's `publicKey`, `uid`, `nickname` |
| `private.shared` / `received` | `{ room, publicKey, uid, nickname, timestamp }[]`, newest first, max. `max-length` |
| `private.decrypted` | `{ room, uid?, nickname?, timestamp }[]`, max. `max-length` |
| `private.encrypted` | `{ room, timestamp }[]`, max. `encrypt-max-length` |

**Per room** (stored on the room object through `c-rooms`):

- `keyPair`: an asymmetric key pair for sharing keys, generated on first use. Other curves than P-256 are stored as `keyPair384`, etc.
- `defaultKey`: epoch of the key every message gets encrypted with. `''` means: explicitly none. When a message is decrypted and the room has no default key yet, that key becomes the default.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer (default name) |
|---|---|---|---|---|---|
| `dev` | `yjs-get-active-room-public-key` | `globalEventTarget` | `algorithm?` | The room's public key | `yjs-active-room-public-key` |
| `user` | `yjs-get-active-room-default-key` / `yjs-set-active-room-default-key` | `globalEventTarget` | `epoch` (set) | Get / set the room's default key | `yjs-default-key` |
| `user` | `yjs-get-key` / `yjs-get-keys` | `globalEventTarget` | `epoch` / none | One key / all keys | `yjs-key` / `yjs-keys` |
| `user` | `yjs-set-new-key` | `globalEventTarget` | `setActiveRoomDefaultKey?`, `acceptAnyKey?` (default `true`) | Generates a new key, see Adding a key | `yjs-new-key` `{ newKey, keyContainers }` |
| `user` | `yjs-set-key` | `globalEventTarget` | `keyContainer` (object or JSON), `publicKey?`, `setActiveRoomDefaultKey?`, `acceptAnyKey?` (default `false`) | Adds it. Checks the `jsonWebKey` first, then see Adding a key | `yjs-new-key` |
| `user` | `yjs-accept-key-from` | `globalEventTarget` | `command` (`'set'` default / `'remove'`), `keyEpochs?`, `publicKeys?` (both `[id, sample?][]`) | Changes the whitelist, see Whitelist | `yjs-accepted-key-from` (`true` / `false`) |
| `user` | `yjs-set-key-disabled` / `yjs-set-key-private-name` / `yjs-set-key-public-name` | `globalEventTarget` | `epoch`, `propertyValue`, `adjustRandomNames?` | Sets the property. Public name with `adjustRandomNames`: also sets a still random private name | `yjs-key-property-modified` |
| `user` | `yjs-delete-key` | `globalEventTarget` | `epoch` or `epochs` | Deletes | `yjs-key-deleted` `{ epoch, deleted, keyContainers }` |
| `user` | `yjs-encrypt` / `yjs-decrypt` | `globalEventTarget` | `text` / `encrypted`, `key` | Encrypts / decrypts. Adds to the key's history | `yjs-encrypted` / `yjs-decrypted` |
| `user` | `yjs-share-key` | `globalEventTarget` | `key`, the other user | Encrypts the key for one user, see below | `yjs-shared-key` `{ encrypted, keyContainers }` |
| `user` | `yjs-receive-key` | `globalEventTarget` | the shared key | Decrypts and adds it (whitelist required), see below | `yjs-received-key` `{ decrypted, keyContainers }` |

Errors are answered as `{ error: true, message, … }`.

**Dispatches on its own** (plus its requests listed under Needs)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `answer` | `yjs-new-key` | On connect, for each key added since it was last connected (keys may have changed in other rooms meanwhile) (`Keys.js:544`) | `{ newKey, keyContainers }` |
| `answer` | `yjs-key-deleted` | On connect, for each key deleted since it was last connected (`:539`) | `{ epoch, deleted, keyContainers }` |

**Sharing a key:** derive a shared key from the own room `privateKey` and the other user's `publicKey` (`crypto-derive-key`), then encrypt the key container with it. The `private` object is left out: that data stays with its owner. The receiver derives the same key from its own `privateKey` and the sender's `publicKey`, decrypts and adds the key with `private.origin` set to the sender (looked up with `yjs-get-user`). Adding needs the key's epoch (or the sender's public key) in the whitelist, see Adding a key. `yjs-received-key` answers with `decrypted` = the stored key container (with `private`), looked up after `#setKey` (`Keys.js:927`); if a parallel receive of the same key is still storing it, the answer is `{ error: true, message: 'Key is already being set' }` (listeners ignore errors) and the parallel receive answers itself. Before yjs `16bd063`, `decrypted` was the received wire copy without `private` whenever the epoch was already known (`#setKey` returns early and only completes the container when it stores it), so a key received twice gave `Message.js` a key container without `private` (page error "reading 'name'"; test `dcn-user-answer-key-request/tests/double-answer.test.mjs`).

**Mismatches / TODOs in the code**

- `publicKeys` is "not tested nor anywhere implemented yet" (typedef TODO). The check compares `JSON.stringify(publicKey)` with the stored id (`:418`), so the id must be the exact same JSON string (key order). The sample lookup still uses the `KEY` object as `Map` key (`:421`, object identity), so a `publicKeys` entry never gets its sample checked.
- The whitelist is one list for all rooms, not stored on the room.
- The `namespace` attribute is ignored. `Keys.js:118-120` sets `this.namespace` as a plain property (no getter / setter on the attribute, unlike `c-users`), so only the constructor option changes the prefix. No DCN markup sets the attribute.
