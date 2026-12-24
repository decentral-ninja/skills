---
name: dcn-users
description: decentral.ninja (DCN) users of a room. c-users (Y.Map users, yjs-users event with getData → allUsers / users / usersConnectedWithSelf, mutually connected users, connectedUsers per provider, yjs-get-user, yjs-set-nickname, yjs-get-nickname, randomNickname, publicKey / publicKey384, separator '<>'). Use for user lists, nicknames, who is online or connected, or a user's public key in DCN.
metadata:
  dcn-version: 2.5.14
---

# DCN users: c-users

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-users` | `p-chat` | Writes the own user into the Y.Map `users` on every awareness event; dispatches `yjs-users` on every change | `references/c-users.md` |
| `chat-a-nick-name` | messages, user cards, connected users, keys | Nickname with avatar; click → user dialog, own nickname dialog or `nickname-click` | `references/chat-a-nick-name.md` |
| `chat-m-users` | header (`p-chat`) | Users icon with counter and the users dialog: graph (active / historical), connected and not connected user cards, selection | `references/chat-m-users.md` |
| `chat-m-user` | `chat-m-users` | A user's card: nickname, up to date, the user's fields from the Y.Map | `references/chat-m-user.md` |
| `chat-m-connected-users` | `chat-m-user` (two per card) | A user's connected users and their shared providers, plus "historical providers" | `references/chat-m-connected-users.md` |
| `chat-m-nick-name-dialog` | `chat-m-users` | Sets the own nickname, optional default nickname for new rooms (`localStorage`) | `references/chat-m-nick-name-dialog.md` |
| `chat-a-p2p-graph` | users and providers dialogs | Force graph of users and providers from its template; node click → `p2p-graph-click` | `references/chat-a-p2p-graph.md` |

Key facts:

- Listen to `yjs-users` (on `globalEventTarget` / `document.body`), then `await detail.getData()` (web worker, once per event).
- "Mutually connected" = both users list each other in `connectedUsers` for the same provider key `<provider name><><origin>`.
- `c-providers` reads providers from `yjs-users` (see `dcn-providers`).

## Further docs

- Source repo: https://github.com/Weedshaker/event-driven-web-components-yjs
- Yjs `Y.Map` and observe: https://docs.yjs.dev, repo https://github.com/yjs/yjs
- Awareness (`stateValues`, local state `user`): https://docs.yjs.dev/api/about-awareness
