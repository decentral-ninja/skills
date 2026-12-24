# c-users

| Key | Value |
|---|---|
| Tag | `c-users` |
| File | `src/es/event-driven-web-components-yjs/src/es/controllers/Users.js` |
| Class | mixin `Users(ChosenHTMLElement = WebWorker())`. Also exports `separator = '<>'` |
| Typedefs | `options` `{ namespace? }`, `User` (`InitialUserValue` + fields below), `UsersContainer` (`Map<uid, User>`), `ConnectedUsers`, `GetDataResult`, `UsersEventDetail`, `SetNicknameDetail`; `InitialUserValue` from `EventDrivenYjs.js` |
| Namespace / event names | `yjs-` |
| Listens on | `globalEventTarget` (awareness events, `yjs-users-observe`, `yjs-get-user`); itself (the other requests) |
| Dispatches from | itself |
| Answers | resolve or dispatch |
| Needs | `c-event-driven-yjs` (`yjs-doc`, awareness events), `c-keys` (`yjs-get-active-room-public-key`), `c-rooms` (`yjs-get-active-room`, `yjs-merge-active-room`) |
| Lifecycle | connectedCallback: listeners. connectedCallbackOnce: `yjs-doc` with `getMap('users')`, `observe: 'yjs-users-observe'`, `observeDeep` |

Keeps every user of the room in the Y.Map `users` (key: `uid`) and works out who is connected with whom.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `namespace` | – | Event name prefix |
| `no-nickname` | – | Writes `nickname: ''` into the own user (`Users.js:128`) |
| `no-public-key` | – | Writes `publicKey: ''` and `publicKey384: ''` into the own user (`Users.js:131`, `:137`) |

**Writing the own user:** on each awareness event, `c-users` writes its own user into the map: the `InitialUserValue` fields (see `dcn-yjs` → `references/c-event-driven-yjs.md`: Own user) plus:

| Field | Value |
|---|---|
| `nickname` | Own nickname, else the room's `randomNickname` (`no-name-<ms> [<browser> - <platform>]`, saved with `yjs-merge-active-room`, awaited; parallel calls share one pending `getRandomNickname`, so one name per room, `Users.js:457`). Empty with `no-nickname` |
| `publicKey` / `publicKey384` | The room's ECDH public key, P-256 (deprecated, fallback before 2.5.6) / P-384, from `c-keys`. Empty with `no-public-key` |
| `locationOrigin`, `ninjaVersion` | `location.origin`, `Environment.stage` + `Environment.version` |
| `connectedUsers` | `{ '<provider name><><origin>': [users] }` (e.g. `websocket<>wss://example.com`): the other users this provider's awareness sees. Empty list when the provider is disconnected |
| `awarenessEpoch` | Taken from awareness change only (update fires too often for the map). Also set by `yjs-update-awareness-epoch` |

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does | Answer |
|---|---|---|---|---|---|
| `dev` | `yjs-websocket-awareness-change\|update`, `yjs-webrtc-awareness-change\|update` | `globalEventTarget` | `AwarenessUpdateChangeEventDetail` | Writes the own user, only when something changed | none (see below) |
| `dev` | `yjs-users-observe` | `globalEventTarget` | `ObserveEventDetail` | Builds `UsersEventDetail` | dispatches `yjs-users` |
| `user` | `yjs-get-user` | `globalEventTarget` | `uid?`, `publicKey?` | By `uid`, else `publicKey`, else the own user | `yjs-user` `{ user }` |
| `user` | `yjs-get-users-event-detail` | itself | | The last `UsersEventDetail` (Promise) | `yjs-users-event-detail` |
| `user` | `yjs-set-nickname` | itself | `SetNicknameDetail` `{ nickname }` | Sets the own nickname | `yjs-nickname` `{ nickname }` |
| `user` | `yjs-get-nickname` | itself | | Gets it. `isRandom`: no nickname in the Y.Map, or it is still the room's `randomNickname` (`Users.js:338`). `isNewlyGenerated`: this call made the `randomNickname` | `yjs-nickname` `{ nickname, isRandom, isNewlyGenerated }` |
| `user` | `yjs-update-awareness-epoch` | itself | | Sets the own `awarenessEpoch` to now | none |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `answer` | `yjs-users` | Every change of the `users` map | `UsersEventDetail` `{ getData, selfUser, keysChanged, separator }` |
| `dev` | `yjs-awareness-change-with-no-user-change` | Awareness event, but the own user did not change | the awareness event detail |

`getData()` runs once per event, in a web worker, and resolves `GetDataResult`:

| Key | Users |
|---|---|
| `allUsers` | Everyone ever written into the map |
| `users` | Mutually connected: both list each other in `connectedUsers` for the same provider (see Mismatches: 24 h) |
| `usersConnectedWithSelf` | Mutually connected with the own user, directly or through others |

Each `User` gets `isSelf`, `connectedUsersCount`, `mutuallyConnectedUsers`, `mutuallyConnectedUsersCount`.

**Render guards:** every map entry comes from a peer. `getData` skips `connectedUsers` values that aren't arrays and entries in them that aren't objects (`Users.js:208`, `:211`), and reads a referenced user's `connectedUsers` and keys with `?.` / `|| {}` (`:216`, `:219`, `:221`, `:225`), so one bad entry can't make the worker throw for everyone. Probe `probes/users-map-poison-check.mjs` (Chromium, Firefox, 2026-12-16): a second client writes `{ connectedUsers: { 'websocket<>wss://…': 'not-an-array' } }`; `getData` still resolves.

**Mismatches / TODOs in the code**

- `yjs-set-nickname` before the own user entry exists is lost silently (minor; found 2026-12-22): `Users.js:324` writes only `if (selfUser && …)`, but `yjs-nickname` is sent anyway, so the dialog and c-chat think it worked. Seen right after a page load under load (profile test, 3 of 4 runs next to another test). `dcn-user-set-nickname` checks `yjs-get-nickname` and repeats.
- Mutually connected users have no time check (`Users.js:224`, the comment says so): `users` also counts mutually connected users not seen for days. A 24 h filter is a possible future feature (Weedshaker 2026-12-20).
