---
name: dcn-chat
description: decentral.ninja (DCN) chat messages. c-chat (Y.Array chat-test-1, TextObj, chat-add incl. key-request / key-answer / share-provider, default-key encryption, chat-delete, yjs-chat-update with getAll / getAdded / getDeleted) and chat views. Use for sending, reading, deleting or encrypting messages.
metadata:
  dcn-version: 2.5.14
---

# DCN chat: c-chat and the chat views

## Card

**Does:** documents DCN's messages: the controller `c-chat` and the chat views.
**Use when:** you change or need to understand how messages are sent, shown, encrypted or deleted.

**Find:**
- Messages, encryption, delete: `references/c-chat.md`.
- Input, replies, uploads: `references/chat-a-input.md`.
- One message: `references/chat-m-message.md`. The list: `references/m-chat.md`.
- Dialogs: `references/chat-m-message-dialog.md`, `references/chat-m-upload-dialog.md`, `references/chat-m-share-dialog.md`, `references/chat-m-jitsi-dialog.md`.

**Key facts:**
- A message is a `TextObj`. Its key is `<timestamp>_<uid>`.
- Send: dispatch `chat-add` from inside `c-chat`. Read: listen to `yjs-chat-update`, then `getAll()`, `getAdded()`, `getDeleted()`.
- Encryption: the room's default key, or `encrypt: <key epoch>`. Without a key the message goes out plain, on purpose.

**Never:** write into `chat-test-1` from a script or an agent (AGENTS.md section 1, rule 2). Use the user skills: `dcn-user-send-message`, `dcn-user-read-messages`.
**Check:** claims against the code.
**More:** the details below.

## Details

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-chat` | `p-chat`, innermost controller; the chat views are its children | Keeps the room's messages in the Y.Array `chat-test-1`, adds (encrypted by default) and deletes messages, dispatches `yjs-chat-update` on every change | `references/c-chat.md` |
| `chat-a-input` | `o-footer` in `c-chat` | The message input: sends (`chat-add`), replies, uploads files (`chat-input-upload` → WebTorrent + IPFS), starts the Jitsi call | `references/chat-a-input.md` |
| `emoji-button` | `chat-a-input` | The 😃 button, shows / hides `emoji-picker` | `references/emoji-button.md` |
| `emoji-picker` | `emoji-button` | Emoji panel; a click dispatches `emoji-clicked`, `chat-a-input` inserts it | `references/emoji-picker.md` |
| `chat-m-message` | `m-chat` (also reply-to in `chat-a-input`, `chat-m-message-dialog`) | One message: nickname, text (links, file, video call, key request / answer, provider), reply-to, opens `chat-m-message-dialog`; decrypts itself | `references/chat-m-message.md` |
| `chat-m-message-dialog` | `chat-m-message` (on click) | The message dialog: reply (`reply-to-message`), delete on close (`chat-delete`), copy, share link with `#t_<ms>` | `references/chat-m-message-dialog.md` |
| `chat-m-upload-dialog` | `chat-a-input` | The upload form: files (choose, drop, paste), encrypt, seed or local only, trackers, message text; `chat-input-upload`, progress on the button, `chat-input-upload-next` resets | `references/chat-m-upload-dialog.md` |
| `chat-m-jitsi-dialog` | `p-chat` (`o-header`) | The room's video call (Jitsi iframe): first opening joins and announces it (`jitsi-video-started` → message with a join button), stop / rejoin / open in a new tab | `references/chat-m-jitsi-dialog.md` |
| `chat-m-share-dialog` | `chat-m-message-dialog`, `chat-m-rooms`, `chat-m-provider` | Shares a room / message / provider link: QR code, editable text, copy, "share in this chat" (`chat-add`), system share; the current room's link takes a snapshot first (`yjs-take-snapshot`) | `references/chat-m-share-dialog.md` |
| `m-chat` | `o-body` in `c-chat` | The message list: renders `chat-m-message`s from `yjs-chat-update`, removes deleted ones, keeps the scroll position per room, digests received keys | `references/m-chat.md` |

Key facts:

- A message is a `TextObj` (typedef in `Chat.js`); key = `<timestamp>_<uid>`.
- Send: dispatch `chat-add` from inside `c-chat` (it listens on itself). Read: listen to `yjs-chat-update` on `globalEventTarget`, then `await detail.getAll()` / `getAdded()` / `getDeleted()`.
- Messages are encrypted with the room's default key, or with `encrypt: <key epoch>`; `noDefaultEncryption` sends them plain (see `dcn-crypto-keys`). No key or an encryption error also sends them plain, on purpose. Encrypted messages carry only `encrypted: <10 chars>...` as `text`, `id`, `src`.
- Every message has `sendNotifications: true`; the y-websocket server pushes it (see `dcn-notifications`).
- No `namespace`: all event names are fixed.

## Further docs

- Source repo: https://github.com/decentral-ninja/chat
- Yjs `Y.Array` (`push`, `delete`, `toArray`, observe `changes.added` / `deleted`): https://docs.yjs.dev/api/shared-types/y.array
