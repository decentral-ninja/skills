# Pages

| Tag | URL | File |
|---|---|---|
| `p-index` | `?page=/` | `src/es/components/pages/Index.js` |
| `p-chat` | `?page=/chat&room=…` | `src/es/components/pages/Chat.js` |
| `p-how` | `?page=/how` | `src/es/components/pages/How.js` |
| `p-decentralization` | `?page=/decentralization` | `src/es/components/pages/Decentralization.js` |
| `p-encryption` | `?page=/encryption` | `src/es/components/pages/Encryption.js` |
| `p-privacy` | `?page=/privacy` | `src/es/components/pages/Privacy.js` |

Route `path`s in `index.html` are relative to `Router.js`.

`Index.js` exports a mixin, `export const Index = (ChosenHTMLElement = Mutation()) => class Index …`, and as default `Index()` for `p-index`. Only `p-index` needs the mutation observer (it watches the header's `open` attribute). All other pages extend `Index(Shadow())` and bring their own `connectedCallback`. Each page overrides `renderHTML()` and registers its children with `fetchModules`. A page is hidden until its CSS and HTML are rendered.

- **Info pages** (`p-how`, `p-decentralization`, `p-encryption`, `p-privacy`): static content in `o-header` / `o-body` / `o-footer`, with `wct-grid`, `wct-picture` (images, `docs/*.svg`) and `wct-icon-mdx`. `p-privacy` embeds a third-party video (`wct-iframe`, neat.tube), which loads on page open.
- **`p-index`**: start page. Also offers the PWA install button (`get-beforeinstallprompt-deferred-prompt`; on iOS it shows the "Add to Home Screen" hint instead). Links: "Start Chat" (`?page=/chat&<providerQuery>`, no `room`, so a new random room) and "Chat With Us" (`room=chat-Questions-And-Feedback` plus a room snapshot as `magnet` + `cid`, see `dcn-yjs` → `references/c-event-driven-yjs.md`), and the info pages.
- **`p-chat`**: the app. One instance per `room` (`createNew: 'room'`). Wraps the chat in the chat controllers (see `dcn-core`: Component index), from the `event-driven-web-components-yjs` and `chat` submodules. In `Chat.js`: `<c-event-driven-yjs indexeddb no-blur>`, `<c-notifications sw-url="./ServiceWorker.js">`.

Links to the chat carry the provider settings (`websocket-url`, `webrtc-url`) as search params: `Index.providerQuery`, overridable by `Environment.providerQuery`.
