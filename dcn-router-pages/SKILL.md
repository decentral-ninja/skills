---
name: dcn-router-pages
description: decentral.ninja (DCN) routing and pages. c-router (?page=/chat&room=…, routes, createNew per room, pre-route, Environment.activeRoute) and the pages p-index, p-chat, p-how, p-decentralization, p-encryption, p-privacy. Use for navigation, URLs, adding a page, or opening a chat room.
metadata:
  dcn-version: 2.5.14
---

# DCN router and pages

## Card

**Does:** documents DCN's router `c-router` and the pages (`p-chat` is the app).
**Use when:** you change or need to understand navigation, URLs, a new page, or how a room opens.

**Find:**
- The router: `references/c-router.md`.
- The pages: `references/pages.md`.

**Key facts:**
- URL: `?page=/chat&room=<room>&websocket-url=…&webrtc-url=…`.
- Navigate with `<a href="?page=/how" route>` or `history.pushState`.
- `pre-route` sets `Environment.activeRoute`. It becomes `globalEventTarget` for the components of that page.
- `p-chat` wraps the chat controllers: `c-event-driven-yjs > c-keys > c-notifications > c-providers > c-users > c-rooms > c-chat`.

**Do it as a user:** `dcn-user-enter-room`.
**Check:** claims against the code.
**More:** the details below.

## Details

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-router` | `index.html`, innermost root controller | Imports and renders the page for the URL | `references/c-router.md` |
| `p-*` | only child of `c-router` | Pages; `p-chat` is the app, one instance per `room` | `references/pages.md` |

Key facts:

- URLs: `?page=/chat&room=<room>&websocket-url=…&webrtc-url=…`. Navigate with `<a href="?page=/how" route>` or `history.pushState` (wrapped by the router).
- `pre-route` sets `Environment.activeRoute`, which becomes `globalEventTarget` for components inside that page (see `dcn-core`: Listener targets).
- `p-chat` wraps the chat controllers: `c-event-driven-yjs > c-keys > c-notifications > c-providers > c-users > c-rooms > c-chat`.

## Further docs

- Source repo: https://github.com/Weedshaker/event-driven-web-components-router
- History API (`pushState`, `popstate`): https://developer.mozilla.org/en-US/docs/Web/API/History_API
- View Transitions API: https://developer.mozilla.org/en-US/docs/Web/API/View_Transitions_API
