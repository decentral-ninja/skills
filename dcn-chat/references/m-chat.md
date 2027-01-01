# m-chat

| Key | Value |
|---|---|
| Tag | `m-chat` |
| File | `src/es/chat/es/components/molecules/Chat.js` (submodule `chat`) |
| Class | `export default class Chat extends Resize()` |
| Typedefs | none |
| In the DOM | `p-chat` → `c-chat` → `o-body` → `main` → `div.pattern` → `div.content` → `m-chat` |
| Listens on | itself (`message-intersection`), `globalEventTarget` (`chat-scroll`, `chat-scroll-once`, `yjs-chat-update`), `self` (`resize`), the main scroll element (`scroll`) |
| Dispatches from | itself (`bubbles`, `composed`) |
| Needs | `c-chat` (`yjs-chat-update`, `chat-find`, `chat-delete`), `c-rooms` (`yjs-get-active-room`, `yjs-merge-active-room`), `c-users` (`yjs-get-user`, `yjs-update-awareness-epoch`), `c-keys` (`yjs-get-active-room-default-key`, `yjs-receive-key`), `o-body` (`get-main-scroll-el`, `main-scroll`, `scroll-icon-show-event`) |
| Lifecycle | connectedCallback: renders (first time) or scrolls to the room's `scrollEl` (room change), listeners, `resizeObserveStart(ul)`. disconnectedCallback: removes the listeners |

The message list of the chat: renders every message as a `chat-m-message`, removes deleted ones, keeps the scroll position per room, and digests received keys.

**Attributes:** none.

**Renders:** `ul` (first `li` "loading...", replaced on the first `yjs-chat-update`) and `section#empty` (Ninja Bob image with a static `chat-m-message` "Start a conversation by entering your message below!", hidden as soon as there are messages, removed after `removeEmptySectionTimeout` = 300 ms). Each message: `wct-load-template-tag` (lazy, `timestamp`, `uid`, `includes-magnet`) → `template` → `chat-m-message` (`update-on-connected-callback`, `intersection-event-name`, `timestamp`, `uid`, `self`, `includes-magnet`, `was-last-message`, `first-render`, `show-reply-to`) with the `TextObj` as JSON in a `template` (`getMessageHTML`, `Chat.js:446`).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): `Chat.isValidTextObj` (`Chat.js:492`) drops every `TextObj` whose `timestamp` is not a finite number or whose `uid` is not a string of `[\w{}":,-]` (any key order of `{"epoch":…,"uuid":"…"}`), on render (`:66`) and on delete (`:136`). It is the layer that counts: behind it, a `'` in the uid still injects elements through the sink (`b`, `a href`, `img`; no script runs, Trusted Types default policy). Test: `tests/uid-attr.test.mjs`. Both values go raw into attributes (`timestamp="…"`, `uid='…'`, `:470`, `:472`) and `querySelector`s (`:69`, `ulGetScrollElFunc`); a `"` would throw there and stop the render loop, a `\'` is a valid CSS string escape but closes the HTML attribute. The `TextObj` goes to `chat-m-message` as `escapeHTML(JSON.stringify(textObj))` in a `template` (`:473`).

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-chat-update` | `globalEventTarget` | `ChatEventDetail` (see `references/c-chat.md`) | Renders new messages, removes deleted ones, see Rendering |
| `ui` | `chat-scroll` | `globalEventTarget` | `mainScroll?`, `onLoad?`, `scrollEl?` | `mainScroll`: dispatches `main-scroll`. `scrollEl` found in the list: scrolls it into view. Else: scrolls to the last memorized position |
| `ui` | `chat-scroll-once` | `globalEventTarget` (`once`, again on each connect) | `scrollEl` | Same as `chat-scroll`: the `scroll-target` message scrolls into view again after its media loaded (`Chat.js:271`) |
| – | `animationend` | the deleted `chat-m-message` (`once`) | | Removes it (fallback: after 3 s), see Rendering (`Chat.js:136`) |
| `ui` | `message-intersection` | itself | `entry`, `target`, `scrollEl` | Saves the scroll position, see Scroll position. Added 1 s after the first render (and after resize), so the initial intersections are ignored |
| – | `resize` | `self` | | Pauses `message-intersection`, after 200 ms scrolls to the last memorized position and adds it again |
| – | `scroll` | main scroll element | | Remembers the distance to the bottom (`mainScrollFromBottom`) and `isNearBottom` (`o-body` `isScrolledBottom`, 200 px): `resizeCallback` scrolls to the bottom while near it, else keeps the anchor message in place; it does nothing while a `.deleted` message (delete animation) is in the `ul`, and drops a `scrollAnchor` that was removed |

**Dispatches on its own** (from itself)

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-update-awareness-epoch` | A new last message was rendered (not on the first render) | none |
| `user` | `yjs-get-active-room` | connectedCallback on a room change; `scrollLastMemorizedIntoView` without `#t_…` hash | `resolve` |
| `user` | `yjs-merge-active-room` | Scroll position saved; `#t_…` hash in the URL | `{ scrollEl }` |
| `user` | `yjs-get-user`, `yjs-get-active-room-default-key`, `yjs-receive-key`, `yjs-accept-key-from`, `chat-find`, `chat-delete` | A key answer from someone else arrived, see Keys | see Keys |
| `user` | `yjs-accept-key-from` | An own `key-request` message was deleted | `{ command: 'remove', keyEpochs: [[textObj.key.epoch]] }` |
| `ui` | `get-main-scroll-el` | Once (cached Promise) | `resolve` |
| `ui` | `main-scroll` | `chat-scroll` with `mainScroll` | `{ onLoad: true }` or the `chat-scroll` detail |
| `ui` | `scroll-icon-show-event` | Last message is not mine and not in view (also on the first render, if the last message is not mine) | none |
| `ui` | `chat-remove-${timestamp}` | A message was deleted | `{ textObj }` |

**Rendering** (`yjs-chat-update`): always uses `getAll()` (`getAdded` "was not reliable", `Chat.js:27`), sorted by `timestamp`. A message is only added if no element with the same `timestamp` and `uid` exists, inserted after the last older one (or prepended). `TextObj`s of `type: 'key-answer'` with `sharedEncrypted` from others get no element; they are digested (only when `added` is set, not on the first dispatch). Scrolling: first render → last memorized position; later, my own message or the last message in view → scroll to the new last message (after 200 ms; the newest message (own or others') still packed then is unpacked directly via the tag's `intersecting()`, `Chat.js:121`, safety net for an IntersectionObserver that never reports; test `tests/own-send-unpacks.test.mjs`); else `scroll-icon-show-event`. Deleted (`deleted > 0`, `getDeleted()`): the element gets class `deleted` and the `deleted` attribute (CSS animation, 3 s; `key-request` 0.1 s), `chat-remove-${timestamp}` is dispatched, the element is removed on `animationend` or after 3 s. A deleted own `key-request` (`isSelf`) also removes its epoch from the key whitelist (`yjs-accept-key-from` `remove`, `:148`).

**Scroll position:** `message-intersection` from a message in the upper half of the screen → after 1 s: the last message if it intersects or the list is scrolled to the bottom, else the first message whose bottom is more than 50 px below the top border → `yjs-merge-active-room` `{ scrollEl }` (the `timestamp` attribute, e.g. `t_1796989954990`). Messages in the lower half get the attribute `anchor` (CSS `overflow-anchor`). `scrollLastMemorizedIntoView`: a `#t_…` hash in the URL wins (saved, then removed from the URL), else the room's `scrollEl` (`yjs-get-active-room`), else the last message; the target gets `scroll-target`.

**Keys** (`digestKeyAnswer`, `Chat.js:541`): a key shared with me arrives as a `key-answer` message. Runs for every `key-answer` from someone else:

1. `yjs-get-user` (sender's `publicKey` / `publicKey384`), `yjs-get-active-room-default-key` (is there one already?), `yjs-receive-key` (decrypt; `setActiveRoomDefaultKey` if there is no default key yet). `c-keys` only stores the key if I requested it and it decrypts the requested message (see `dcn-crypto-keys` → `references/c-keys.md`: Whitelist).
2. `decryptionError` (the answer is for someone else): stop, leave the message for its receiver (`:588`).
3. Else `chat-delete` the answer with `forceDelete` (`:590`), also when `c-keys` refused the key (not requested, fake, invalid epoch): in the worst case the user requests the key again (maintainer).
4. Refused (`received.error`): stop (`:599`). Else `yjs-accept-key-from` `remove` with the received epoch (`:600`).
5. Cleanup with `chat-find` (`propNames: 'key.epoch'`) and `chat-delete`: my own key requests for that key, and the other answers to my `publicKeyEpoch` (`forceDelete`).

`forceDelete` is a developer skill, see `references/c-chat.md`.

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| Read the messages | Listen to `yjs-chat-update` on `globalEventTarget` and call `getAll()`; or read the DOM: `m-chat chat-m-message`, `await el.textObj` (Playwright pierces the shadow roots) | `Chat.js:25`, `:258` |
| Scroll to a message | Dispatch `chat-scroll` `{ scrollEl: <timestamp> }` (the `#reply-to` message in `chat-a-input` does this); or open the URL with `#t_<timestamp>` | `Chat.js:198`, `:485` |
| Jump to the bottom | Scroll icon of `o-body` (shown by `scroll-icon-show-event`) | `Chat.js:105`, `:119` |

`m-chat` itself has no buttons. Deleting, replying and the other message actions are in `chat-m-message` / `chat-m-message-dialog`.

**Mismatches / TODOs in the code**

- A remote delete can leave one ghost in an open client's list: seen 2026-12-28 in a fresh test room, a batch of 40 own `chat-delete`s (from `getAll()`, one event each) and then 59 with `forceDelete`; the CRDT had all gone and the open tab removed every message live except the oldest of the first batch, which went away only on reload. **Cause found 2026-12-28** (`probes/ghost-delete-check.mjs` with `RESYNC=1`, plus a Node test with the page's yjs bundle): Yjs merges consecutive inserts of one client into one Item (`content.arr` with several messages). When a client gets the deletions in one update (it missed them and resynced, e.g. it was in another room), the controller's `getDeleted` (`controllers/Chat.js:270`) maps each Item with `Object.assign(...item.content.arr)`, which folds the messages into one textObj. Only one of them gets removed (live: messages 1 + 2 in one Item, 1 stayed). `getAdded` (`:259`) has the same pattern. Fixed in chat `2ce14c2` (`flatMap(item => item.content?.arr || [])`): no ghost with resync, Chromium + Firefox, re-checked on the pushed file; live deletes unchanged. The old fold also wrote into the Yjs content object (`Object.assign` target `arr[0]`), so after a resync even `getAll` had one message twice and one missing (c-chat.md). The "getAdded was not reliable" comment (`Chat.js:27`) has most likely the same cause; m-chat could use `getAdded` again (not changed).

