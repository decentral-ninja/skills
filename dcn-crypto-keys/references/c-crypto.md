# c-crypto

| Key | Value |
|---|---|
| Tag | `c-crypto` |
| File | `src/es/event-driven-web-components-prototypes/src/controllers/Crypto.js` |
| Class | `export default class Crypto extends WebWorker()` |
| Typedefs | `KEY` `{ cryptoKey, jsonWebKey?, epoch, derived? }`, `KEY_PAIR` `{ publicKey, privateKey }`, `KEY_EPOCH`, `DERIVED_KEY`, `JSONWEBKEY_STRING`, `ENCRYPTED`, `DECRYPTED`, error types `*_ERROR` (all `{ error: true, message, … }`) |
| Namespace / event names | per-event attribute |
| Listens on | itself |
| Dispatches from | itself |
| Answers | resolve or dispatch; `detail.name` overrides the answer name. The answer is a Promise |
| Needs | nothing |
| Lifecycle | constructor: defines listeners. connectedCallback / disconnectedCallback: add / remove listeners |

Web Crypto API: generates keys (AES-GCM 256 sync keys, ECDH key pairs on P-384 by default, `Crypto.js:338`; imported JWKs without `crv` also get P-384, `:838`), derives shared keys, encrypts and decrypts text and file streams (wormhole-crypto `Keychain`, in a web worker, not in Safari/macOS/iOS). Only `c-keys` uses it (see `dcn-core`: Crypto). Every key has an `epoch` (`{ epoch: Date.now(), uuid }` as JSON string) as its id.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `separator` | – | Separator, default `<>` |
| one per event (its name) | – | Renames that event |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer (default name) |
|---|---|---|---|---|---|
| `dev` | `crypto-generate-key` | itself | `synchronous`, `jsonWebKey`, `algorithm?` | `synchronous`: one symmetric key, else an asymmetric key pair. `jsonWebKey`: also export as JWK | `crypto-generated-key` |
| `dev` | `crypto-derive-key` | itself | `jsonWebKey`, `privateKey`, `publicKey`, `keyUsages` | Derives a symmetric key from a private and a public key (cached) | `crypto-derived-key` |
| `dev` | `crypto-encrypt` | itself | `jsonWebKey`, `text` (string, `ReadableStream` or `File`), `key`, `iv?`, `useCache?` | Encrypts | `crypto-encrypted` (`ENCRYPTED`) |
| `dev` | `crypto-decrypt` | itself | `jsonWebKey`, `encrypted` (`ENCRYPTED`), `key`, `useCache?` | Decrypts | `crypto-decrypted` (`DECRYPTED`) |
| `dev` | `crypto-get-json-web-key-to-crypto-key` | itself | `jsonWebKey` | Imports a JWK, also used to check its validity | `crypto-json-web-key-to-crypto-key` |

**Mismatches / TODOs in the code**

- None open.
