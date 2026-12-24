# Persistent data

| Where | Key | Owner |
|---|---|---|
| `localStorage` | `chat-keys` | `c-keys` (via `c-storage`) |
| `localStorage` | `chat-notifications` | `c-notifications` (via `c-storage`) |
| `localStorage` | `chat-rooms` | `c-rooms` (via `c-storage`) |
| `localStorage` | `ipfs-gateways` | `c-ipfs` (via `c-storage`) |
| `localStorage` | `router-resume` | `c-router` (`resume` attribute) |
| `localStorage` | `yjs-<room>-local-epoch` | `c-event-driven-yjs` (= `uid`) |
| `sessionStorage` | `yjs-<room>-session-epoch` | `c-event-driven-yjs` |
| `sessionStorage` | `FetchHtmlCache`, `FetchCssCache` | `c-fetch-html`, `c-fetch-css` |
| IndexedDB | DB name = room | `c-event-driven-yjs` (`indexeddb` attribute) |
| OPFS | `torrents/<infoHash>` | `c-webtorrent` |
