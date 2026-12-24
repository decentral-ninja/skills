# chat-m-connected-users

| Key | Value |
|---|---|
| Tag | `chat-m-connected-users` (registered by `chat-m-user`, `molecules/User.js:380`) |
| File | `src/es/chat/es/components/molecules/ConnectedUsers.js` (submodule `chat`) |
| Class | `export default class ConnectedUsers extends Shadow()` |
| Typedefs | `ConnectedUsers` (yjs `controllers/Users.js:18`, see Mismatches in `chat-m-user`) (`// @ts-check`) |
| In the DOM | two per user card, in the table: `chat-m-user` → `td#mutuallyConnectedUsers` / `td#connectedUsers` → `chat-m-connected-users` → one `wct-details[uid]` per connected user (+ `#lone-providers`) |
| Listens on | itself (`click`) |
| Dispatches from | – (its children do: `chat-a-nick-name`, `chat-a-provider-name`, `wct-details`) |
| Needs | `chat-m-user` (data and updates) |
| Lifecycle | constructor: reads the data (template or argument). connectedCallback: `hidden`, renders CSS and HTML (first time), shows; the `click` listener. disconnectedCallback: removes it |

A user's connections as a list: one collapsible entry per connected user (nickname, number of providers), its content the providers they share. With `show-lone-providers` also "historical providers": providers the user had no other user on. All data comes from the card's user, i.e. from that peer's entry in the Y.Map `users`.

**Data** (constructor, `:15`): `{ connectedUsers }` from the `template` (JSON, escaped by `chat-m-user`, `User.js:475`), else the constructor argument. `ConnectedUsers` is `{ '<provider name><><origin>': InitialUserValue[] }` (`separator` `<>` from yjs `Users.js`); `chat-m-user` fills the nicknames from `allUsers` first (`User.js:517`).

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `uid` | `chat-m-user`, `User.js:474` | The card's user. Names the accordion group: all `wct-details` of one card share `open-event-name='connected-users-details-open-<uid>'`, so only one opens at a time (`wct-details` listens on `document.body`, `Details.js:186`) |
| `show-lone-providers` | `chat-m-user`, `User.js:474` | Only for `connectedUsers` ("last connected users / providers:"): shows `#lone-providers` below the users |

**Renders** (`renderHTML`, `:112`, also on every `update()`): renders into the existing DOM, it doesn't start over.

1. First time: `#lone-providers` (`wct-details` "historical providers", `empty-hide`) and a placeholder `---` (hidden once there is a `wct-details`).
2. Each provider key with an array value: its `chat-a-provider-name` (`id` = `p_` + host with `-` for `.`, `self.Environment.providerNamespace`; `provider-dialog-show-event`). Per connected user: a new `wct-details[uid]` with `chat-a-nick-name` (`self` if `connectedUser.isSelf`) and this provider, or the provider added to the user's existing entry. A provider with no users goes into `#lone-providers`.
3. Cleanup: removes entries of users no longer listed, and providers no longer listed for that user; sets the counters `(n)` (providers per user, lone providers).

`update(connectedUsers)` (`:278`, called by `chat-m-user` when its card is in view, `User.js:414`, `:422`): new data, then `renderHTML()`.

**Click** (`:25`): stops propagation, so a click inside doesn't select the user card behind it. The nickname and provider links still work (their own events, composed).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): provider keys and connected users' `uid` come from the peer. Escaped: `uid` in the single-quoted attributes (`:184`, `:189`), the card `uid` read back with `getAttribute` (decoded) into `open-event-name` (`:138`, `:184`), provider `id` and name (`:165`), nicknames (`:189`). `chat-a-provider-name` escapes the name it renders (`ProviderName.js:209`). The comparisons (`:171`, `:218`, `:221`) use decoded values (`getAttribute`, `[name]` text), so they match the raw data. Selectors from `providerId` (`:174`, `:204`) use `CSS.escape` (a peer host may contain `'`, valid in `new URL`) and sit in a `try`. `connectedUser.isSelf` (`:189`) is set by `c-users` for every connected user (yjs `Users.js:211`), so a peer can't fake it.

**Render guards:** a provider key without `<>` (`:163`, `?.`) and a provider value that isn't an array (`:156`, `:218`, `:221`, `Array.isArray`) are skipped.

Probe `probes/connected-users-check.mjs` (Chromium, Firefox, 2026-12-16; built like `User.js:474` next to `chat-a-input`): provider key with markup / `<img>`, key without `<>`, connected user `uid` with `'` / `<img>`, card `uid` with `'`, a non-array value, a second / lone provider host with `'` (`secondProviderQuote`, `loneProviderQuote`): nothing injected, no image request, the user stays listed, the quoted provider shows next to the other one, no page errors.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `ui` | `click` | itself | | `stopPropagation()` |

**Dispatches on its own:** none.

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| See whom a user is connected with, and over which providers | Users dialog → card → "connected users:" / "last connected users / providers:" → open a user | `ConnectedUsers.js:183` |
| See a user's providers without other users | Card → "last connected users / providers:" → "historical providers" | `ConnectedUsers.js:198` |
| Open a provider / a connected user | Click the provider name / the nickname (see `chat-a-provider-name`, `chat-a-nick-name`) | `ConnectedUsers.js:165`, `:189` |

**Mismatches / TODOs in the code**

- None open.
