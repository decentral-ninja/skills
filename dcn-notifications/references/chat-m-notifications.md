# chat-m-notifications

| Key | Value |
|---|---|
| Tag | `chat-m-notifications` (registered by `p-chat` website `src/es/components/pages/Chat.js:180`, `chat-m-rooms` `Rooms.js:369`, `chat-m-provider` `Provider.js:644`) |
| File | `src/es/chat/es/components/molecules/Notifications.js` (submodule `chat`) |
| Class | `export default class Notifications extends Hover()` |
| Typedefs | none (`// @ts-check`) |
| In the DOM | header (`Chat.js:55`, all rooms), rooms list (one per room), provider cards (one per provider): `chat-m-notifications` → `a-icon-states#icon-states` (bell icons) + `span#message` |
| Listens on | `globalEventTarget` (`yjs-notifications`), itself (`click`, without `no-click`), the bell icons (`click`, with `allow-mute`) |
| Dispatches from | itself |
| Needs | `c-notifications` (`yjs-notifications`, `yjs-request-notifications`, `yjs-mute-notifications`, `yjs-unmute-notifications`), `chat-m-rooms` (`open-room`) |
| Lifecycle | connectedCallback: `hidden` (without `allow-mute`), renders CSS and HTML (first time), the listeners; once: icon `updating`, `yjs-request-notifications` if `on-connected-request-notifications`. disconnectedCallback: removes the listeners |

A bell with the number of unread notifications (messages in other rooms, fetched from the providers or pushed). Without `room`: all rooms, with app badge and `(n)` in the page title; with `room`: one room (optionally one provider), the newest message as text, and mute / unmute.

**Attributes**

| Attribute | Set by | Does |
|---|---|---|
| `room` | the producers | Only this room's notifications; message line; mute key |
| `hostname` | the producers | Only notifications from this provider host; mute key (`chat-m-provider`) |
| `allow-mute` | the producers | Bell-off / bell-plus icons to mute / unmute; stays visible without notifications |
| `no-click` | the producers | No `open-room` on click |
| `click-event-name` | the producers | Event name of the click (default `open-room`) |
| `on-connected-request-notifications` | the producers | `yjs-request-notifications` on first connect |
| `scroll` | the producers | Scrolls its parent into view when notifications arrive |
| `no-hover`, `span-cursor` | the producers | Icon hover off; CSS cursor of the message |
| `has-notifications`, `muted` | the producers | Set by itself (red / muted state) |

**Renders** (`renderHTML`, `:237`): `a-icon-states` with `bell-off` (`allow-mute`, hover), `bell-plus` (state `muted`), `bell` (default), and `span#message` (shown with `has-notifications`).

**`yjs-notifications`** (`:24` with `room`, `:52` without): `detail` `{ notifications: { [room]: notification[] }, notificationMutes: { roomNames?, hostnames? }, origins, rooms }`. Muted = room or host in the mutes, or a host not in `origins`.

- With `room`: the room's notifications (not muted; with `hostname` only that host); counter (max `9+`), `has-notifications`, message `<nickname>: <text>` of the first (`textContent`); `muted` state if the room (or the host) is muted.
- Without `room`: counts the notifications of all known rooms (`rooms.value`), unique timestamps, not muted; counter, `has-notifications`, `navigator.setAppBadge(n)`, page title `(n) <title>`. With none (`:74`): hides itself (unless `allow-mute`), removes counter and `has-notifications`, `navigator.clearAppBadge()` where the Badging API exists (not in Firefox), and strips `(n) ` / `(9+) ` from the title.

**Click / mute** (`:85`, `:94`, `:108`): click → `open-room` (or `click-event-name`). Bell-off / bell-plus → `yjs-mute-notifications` / `yjs-unmute-notifications` `{ roomName, hostname }` (stops propagation).

**Escaping (XSS)** (see `dcn-core`: Templates and escaping): notifications come from provider servers and other users (nickname, text). They only go into `textContent` (`:34`) and attributes via `setAttribute`. The `span-cursor` attribute (`:206`, CSS) is set by `chat-m-rooms` (`pointer`). `c-notifications` checks that each room's notifications are arrays (yjs `Notifications.js:708`, `:713`).

Probe `probes/notifications-check.mjs` (Chromium, Firefox, 2026-12-15; a global and a room instance next to `chat-a-input`, one `yjs-notifications` with a markup nickname / text, then one without): message as text, nothing injected, no page errors; after the second event both instances are reset (no counter, no `has-notifications`, hidden) and the title is clean, in Firefox (no Badging API) too.

**Listens to**

| [Cat.](../../dcn-core/references/events.md) | Event | On | `detail` | Does |
|---|---|---|---|---|
| `answer` | `yjs-notifications` | `globalEventTarget` | `{ notifications, notificationMutes, origins, rooms }` | Counter, message, muted state (see above) |
| – | `click` | itself (without `no-click`) | | `open-room` / `click-event-name` |
| – | `click` | `#bell-off` / `#bell-plus` (with `allow-mute`) | | Mute / unmute |

**Dispatches on its own**

| [Cat.](../../dcn-core/references/events.md) | Event | When | `detail` |
|---|---|---|---|
| `user` | `yjs-request-notifications` | First connect, with `on-connected-request-notifications` | |
| `user` | `yjs-mute-notifications` / `yjs-unmute-notifications` | Bell-off / bell-plus click | `{ roomName, hostname }` |
| `ui` | `open-room` (or `click-event-name`) | Click | |

**User skills** (see `dcn-core/references/events.md`)

| Action | How | Code |
|---|---|---|
| See unread notifications of all rooms | Header bell, counter; app badge; `(n)` in the title | `Notifications.js:52` |
| See a room's newest notification | Rooms dialog, the room's bell and message | `Notifications.js:24` |
| Mute / unmute a room or a provider | Bell icon with `allow-mute` (rooms list, provider card); or `yjs-mute-notifications` / `yjs-unmute-notifications` `{ roomName, hostname }` | `Notifications.js:94`, `:108` |
| Open the rooms dialog | Click the header bell | `Notifications.js:85` |

**Mismatches / TODOs in the code**

- None open.
