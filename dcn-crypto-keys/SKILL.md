---
name: dcn-crypto-keys
description: decentral.ninja (DCN) encryption and keys. c-keys (yjs-encrypt / decrypt, yjs-get-key, yjs-set-new-key, yjs-share-key, key request whitelist, default key per room, chat-keys) and c-crypto (AES-GCM, ECDH, wormhole-crypto). Use for encrypting messages or files, sharing keys, or any crypto question.
metadata:
  dcn-version: 2.5.14
---

# DCN crypto and keys

## Card

**Does:** documents DCN's encryption and key management: the controllers `c-keys` and `c-crypto`, and the key views.
**Use when:** you change or need to understand encryption, key sharing, key requests or the default key.

**Find:**
- Keys, encrypt / decrypt, sharing, default key: `references/c-keys.md`.
- Web Crypto (AES-GCM, ECDH, file streams): `references/c-crypto.md`.
- Keys dialog and key card: `references/chat-m-keys-dialog.md`, `references/chat-m-key.md`.
- Key requests: `references/chat-a-key-request-button.md`, `references/chat-a-key-request-message.md`.

**Key facts:**
- Only `c-keys` talks to `c-crypto`. Everything else uses `c-keys` events (`yjs-*`).
- A key's id is its `epoch`: a JSON string `{ epoch, uuid }`.
- `chat-keys` in `localStorage` holds every key as a plain JWK.
- A received key is stored only if it was requested (whitelist `chat-keys-accept-from`).

**Never:** return a key container to your code, log it or post it (AGENTS.md section 1, rules 1 and 3). The user skills return only epochs and names.
**Check:** claims against the code.
**More:** the details below.

## Details

**Rule:** only `c-keys` talks to `c-crypto`. Everything else encrypts, decrypts and manages keys through `c-keys` (`yjs-*` events). See `dcn-core`: Crypto.

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-crypto` | `index.html` (root) | Web Crypto: generate (AES-GCM 256, ECDH pairs), derive, encrypt, decrypt (text and file streams) | `references/c-crypto.md` |
| `c-keys` | `p-chat` | Stores all keys (`localStorage` `chat-keys`), per-room key pair and default key, encrypt/decrypt with history, share/receive keys between users | `references/c-keys.md` |
| `chat-m-keys-dialog` | `p-chat` header (opened by `chat-a-key-status`) | Lists my keys: generate, upload (`acceptAnyKey: true`), download, delete on close; with `checkbox` picks the room's default key (`set` / `unset`) | `references/chat-m-keys-dialog.md` |
| `chat-m-key-name-dialog` | `chat-a-key-name[is-editable]` (in `chat-m-key`) | Renames a key: private name always, public name on own keys (`adjustRandomNames: true`) | `references/chat-m-key-name-dialog.md` |
| `chat-m-key` | `chat-m-keys-dialog` (one per key) | Key card: names, origin, history, `jsonWebKey`; select (`key-checked`), download (backup with `private` + public file), mark for deletion | `references/chat-m-key.md` |
| `chat-a-key-name` | `chat-m-key`, `chat-a-key-status`, `chat-m-message` (`key-answer`) | Key name with color dot; follows renames (`yjs-key-property-modified`); with `is-editable` opens `chat-m-key-name-dialog` | `references/chat-a-key-name.md` |
| `chat-a-key-status` | `chat-a-input`, `chat-m-upload-dialog`, `chat-m-message` | Lock icon + key name: room default key (live) or a message's / file's key (`epoch`); click opens the keys dialog | `references/chat-a-key-status.md` |
| `chat-a-key-request-button` | `chat-m-message` (undecryptable message, file `request-key` slot) | "Click here to request key": sends a public `key-request` and whitelists the epoch (`yjs-accept-key-from`) | `references/chat-a-key-request-button.md` |
| `chat-a-key-request-message` | `chat-m-message` (`key-request` messages) | Key holder's side: "Click here to send the requested key" → `yjs-share-key` for the requester's public key + `chat-add` `key-answer`; requests for unknown keys are hidden | `references/chat-a-key-request-message.md` |

Key facts:

- A key's id is its `epoch`: JSON string `{ epoch: Date.now(), uuid }`.
- `KEY_CONTAINER`: `key`, `disabled` (reserved), `public.name` (shared), `private` (never shared: name, origin, history).
- Sharing: ECDH-derived key from own room `privateKey` + other user's `publicKey` (`c-users` user field `publicKey384` / `publicKey`).
- Received keys are only stored if requested: the requested epoch is on the whitelist `chat-keys-accept-from` (`yjs-accept-key-from`). Own new keys and keys added in the keys dialog pass with `acceptAnyKey`.
- `c-keys` answers resolve and/or dispatch (`detail.dispatch`, `detail.name`).

## Further docs

- Source repos: `c-crypto` https://github.com/Weedshaker/event-driven-web-components-prototypes, `c-keys` https://github.com/Weedshaker/event-driven-web-components-yjs
- Web Crypto API (algorithms, `generateKey`, `deriveKey`, `encrypt`, `decrypt`, JWK): https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API
- ECDH derive key example the code follows: https://github.com/mdn/dom-examples/blob/main/web-crypto/derive-key/ecdh.js
- wormhole-crypto (file stream encryption, `Keychain`): https://github.com/webtorrent/wormhole-crypto
