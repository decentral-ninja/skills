# chat-a-nick-name

| Key | Value |
|---|---|
| Tag | `chat-a-nick-name` (registered by `chat-m-message` `Message.js:527`, `chat-m-user` `User.js:374`, `chat-m-connected-users` `ConnectedUsers.js:257`, `chat-m-key` `Key.js:450`) |
| File | `src/es/chat/es/components/atoms/nickName/NickName.js` (submodule `chat`) |
| Class | `export default class NickName extends Shadow()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | the author of every message (`Message.js:634`, `class="user"`), the user cards (`User.js:495`), the connected users (`ConnectedUsers.js:189`), a key's origin and history (`Key.js:357`, `:492`) |
| Listens on | itself (`click`), `self.Environment.activeRoute` or `document.body` (`yjs-users`; `yjs-nickname` only with `self`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-users` (`yjs-get-users-event-detail`) |
| Lifecycle | connectedCallback: renders CSS and HTML (first time), the listeners, then once `yjs-get-users-event-detail`: with `self` and no `uid` it sets `uid` to `selfUser.uid`, then renders like on `yjs-users`. disconnectedCallback: removes the listeners |

A user's nickname with a colored avatar (color from the `uid`, `getHexColor`) and a "connected" icon. A click opens the user dialog, the own nickname dialog, or reports the click, depending on its attributes.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `uid` | parent; itself with `self` | Looks the user up in `allUsers`, avatar color, `detail.uid` of the click events. Without `uid`: grey, `pointer-events: none`, a click does nothing |
| `nickname` | parent (escaped) | Fallback text while the user isn't in `allUsers` (e.g. a gone peer), and when the user has no nickname |
| `self` | parent | Own user: listens to `yjs-nickname`, shows a pencil icon (`#show-modal`), "Loading..." while there is no nickname; a click on the name (not the avatar) dispatches `open-nickname` |
| `user-dialog-show-event` | parent | A click anywhere dispatches `user-dialog-show-event` |
| `user-dialog-show-event-only-on-avatar` | parent | Only a click on the avatar dispatches `user-dialog-show-event` (used with `self`: name → nickname dialog, avatar → user dialog) |
| `h-tag-name` | parent (no parent sets it) | Tag of the name element, default `h4` |
| `is-connected-with-self` | itself | The user is in `usersConnectedWithSelf` (own user: when that map isn't empty): shows the "connected" icon in the avatar |
| `title` | itself | The rendered nickname (escaped, see By design) |

**Renders** (`renderHTML`, `:226`): `<a href="#">` with `span.avatar` (icon `#connected`), `<h4>` with the nickname, plus the pencil icon with `self`. Re-renders only when the nickname changes (`lastNickname`). Text without nickname: "Loading..." (`self`) or "users nickname is unknown".

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): the nickname is escaped at the sink (`:230`) and the parents put it escaped into the `nickname` attribute. Probe: a peer nickname `Tom & <b>Jerry</b> "q" 's` shows as text, no elements. The `uid` attribute only goes into event details, `allUsers.get` and `getHexColor` (the color goes into `style` as a hex value), never into HTML here. How the parents put `uid` into their HTML: see their docs.

Probe `probes/nick-name-check.mjs` (Chromium, Firefox, 2026-12-15; elements built like the parents next to `chat-a-input`, click events caught on `self`): peer nickname shows as text (`title` see By design); click with plain `uid` → `nickname-click`, with `user-dialog-show-event` → that event; `self` → gets the own `uid` and nickname, click on the name → `open-nickname`; no `uid` → no event; no page errors.

**Click** (`:20`), first match wins:

1. no `uid` → nothing.
2. `user-dialog-show-event` → `user-dialog-show-event` `{ uid }`.
3. `user-dialog-show-event-only-on-avatar` and the click is on `.avatar` → `user-dialog-show-event` `{ uid }`.
4. `self` and the click is not on `.avatar` → `open-nickname` `{ command: 'show-modal' }`.
5. else → `nickname-click` `{ uid }`.

**`yjs-users`** (`:60`): debounced by `self.Environment.awarenessEventListenerDelay`; every event restarts the timer, except every 5th, so a steady stream still renders. Then `getData()`: user in `allUsers` → sets / removes `is-connected-with-self`, renders `user.nickname`; not in `allUsers` → renders the `nickname` attribute.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-users` | `globalEventTarget` | `{ getData }` | Nickname and `is-connected-with-self`, see above |
| `answer` | `yjs-nickname` | `globalEventTarget` (only `self`) | `{ nickname }` | Renders the new own nickname |
| – | `click` | itself | | See Click |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-get-users-event-detail` | First connect | `{ resolve }` → the last `yjs-users` detail (`getData`, `selfUser`) |
| `ui` | `user-dialog-show-event` | Click, see Click 2 / 3 | `{ uid }`; `chat-m-users` opens the user dialog |
| `ui` | `open-nickname` | Click on the own name | `{ command: 'show-modal' }`; `chat-m-nick-name-dialog` listens via `show-event-name="open-nickname"` (`Users.js:352`) |
| `ui` | `nickname-click` | Click, see Click 5 | `{ uid }`; `chat-m-users` listens on itself (`Users.js:142`) |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Open a user's dialog | Click a nickname in a message, key or connected users list (or dispatch `user-dialog-show-event` `{ uid }`) | `NickName.js:25`, `:32` |
| Edit the own nickname | Click the own name (pencil), not the avatar (or dispatch `open-nickname` `{ command: 'show-modal' }`) | `NickName.js:39` |

**Mismatches / TODOs in the code**

- None open.

By design (Weedshaker 2026-12-15): `yjs-nickname` only fires for the own nickname, so only `self` listens to it, besides `yjs-users`. `title` gets the escaped nickname (`:231`), so markup or `&` in a nickname shows as entities in the tooltip (probed): no XSS, and display is not optimized for such input (see `dcn-core`: Templates and escaping).

**Accessibility (nice to have, todo item 9)**

- `*:focus { outline: none }` (`:154`): the inner `<a href="#">` is a Tab stop without a visible focus.
- Without `uid` the link is disabled only by `pointer-events: none`; it stays a Tab stop, Enter does nothing (the listener returns).
