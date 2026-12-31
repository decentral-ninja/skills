---
name: dcn-files
description: decentral.ninja (DCN) file sharing with WebTorrent and IPFS. c-webtorrent (seed, add, pin, pause, magnet URI with cid / tr / tri / key-epoch, OPFS), c-ipfs (gateways, Kubo), v-webtorrent (renders, decrypts files), self-hosting. Use for uploading, downloading, seeding, pinning or deleting files.
metadata:
  dcn-version: 2.5.14
---

# DCN files: WebTorrent + IPFS

## Card

**Does:** documents DCN's file sharing: `c-webtorrent`, `c-ipfs`, the file view `v-webtorrent`, and self-hosting the file servers.
**Use when:** you change or need to understand uploads, downloads, seeding, pinning, or file encryption.

**Find:**
- Torrents, magnet URI, OPFS: `references/c-webtorrent.md`.
- IPFS gateways, Kubo: `references/c-ipfs.md`.
- The file view: `references/v-webtorrent.md`.
- Own servers and the DCN web on its own origin: Self-hosting below.

**Key facts:**
- One upload is one torrent. IPFS stores the same files as web seed and fallback.
- Two encryption layers: the file (its key in the magnet as `key-epoch`) and the message that holds the magnet. They are independent.
- A plain file is public for anyone with its infoHash or CID.

**Never:** serve anything else on the DCN web's origin. An IPFS path gateway shares its origin with every CID, so any page there reads DCN's keys (AGENTS.md section 1, rule 1).
**Do it as a user:** `dcn-user-upload-files`, `dcn-user-download-files`, `dcn-user-file-actions`.
**Check:** claims against the code.
**Test:** `tests/error-reset.test.mjs` (errors heal in the view, no client reset), `tests/stream-iterator.test.mjs` (`?render` + decrypt iterator), `tests/files-fast.test.mjs` (render time per gateway behavior, IPFS fallback). Local providers only, `DCN_ONLY=<key>` runs one case.
**More:** the details below.

## Details

All from the `event-driven-web-components-webtorrent` submodule. Every upload is one torrent; IPFS stores the same files and acts as web seed and fallback.

| Tag | Where | Does | Reference |
|---|---|---|---|
| `c-ipfs` | `index.html` (root) | Upload / download via public gateways, `fileList.json` handle, web seeds | `references/c-ipfs.md` |
| `c-webtorrent` | `index.html` (root) | One WebTorrent client, streaming through the service worker, metadata in OPFS | `references/c-webtorrent.md` |
| `v-webtorrent` | inside chat messages | Shows one torrent, decrypts, sends user actions | `references/v-webtorrent.md` |

## Flow: from upload to view

`chat-a-input` → seed (`c-webtorrent` + `c-ipfs`) → magnet URI in the message → `chat-m-message` swaps it for `v-webtorrent` → `webtorrent-add` → `ipfs-add-web-seed`.

1. `chat-a-input` (`src/es/chat/es/components/atoms/Input.js`) encrypts the files.
2. It sends `webtorrent-seed` → torrent. If the upload is set to paused: `webtorrent-pause` right away.
3. It sends `ipfs-seed` with `resolveCid` (gets the `cid` early) and `gateways`. `noUpload` when paused.
4. It builds the magnet URI: `torrent.magnetURI` + `tr` + `cid` + `tri` (+ `key-epoch` and `iv`) and puts it into the message.
5. `chat-m-message` finds `magnet:` in the text and replaces it with `<v-webtorrent torrent-id="<magnet URI>" uid room timestamp [self]>`.
6. `v-webtorrent` sends `webtorrent-add`. `c-webtorrent` adds the torrent and, with a `cid`, sends `ipfs-add-web-seed`. When the download is done: `ipfs-seed`.

**Two encryption layers, independent of each other:**

- **File encryption** (this skill): `chat-a-input` (`uploadFiles`) encrypts the file content (wormhole-crypto stream) and the file name (AES-GCM) with the key chosen by `encrypt` (`true` = the room's default key, a key epoch = that key, `false` = none). The magnet URI carries that key's `key-epoch` and the `iv`; `v-webtorrent` decrypts with it.
- **Message encryption** (`dcn-chat` → `references/c-chat.md`: Encryption): `c-chat` encrypts the message that holds the magnet URI, in the CRDT, with the key chosen at `chat-add`.

The two can use the same key, different keys, only one of them, or none. An unencrypted message can link an encrypted file: everyone sees the link, only key holders get the file (others get a key request button). An encrypted message can link an unencrypted file: only key holders see the link, but the file itself is public on WebTorrent / IPFS for anyone who has its infoHash / CID. The upload dialog encrypts the file with the room's default key and sends the message with it too; scripts choose both keys freely (`chat-input-upload` with `send: false` and `resolve`, then `chat-add` with the result; see `dcn-chat` → `references/chat-a-input.md`: Script route).

Key facts:

- `c-ipfs` and `c-webtorrent` listen on `globalEventTarget` and answer resolve and/or dispatch. `c-webtorrent` waits for `torrent.infoHash` before answering.
- Same files → same infoHash and CID (`createdBy: 'decentral-ninja'`, `creationDate: 1`).
- Wait for `webtorrent-ready` (event or attribute `webtorrent-ready="true"` on `document.body`) before adding torrents.

## Self-hosting (platform)

`p-decentralization` (`src/es/components/pages/Decentralization.js:111`) lists what can be self-hosted: the DCN web, the CRDT providers (y-websocket, y-webrtc; see `dcn-providers`), file sharing (bittorrent-tracker, Kubo) and Jitsi. Defaults for an own DCN web are in `Environment.js` (`trackers`, `ipfsGateways`, `jitsis`, `providers`, see `dcn-core` → `references/environment.md`); a fork also changes `ServiceWorker.js:22` `this.decentralNinjaOrigin`, or the service worker fetches the newest DCN files over the fork's.

**Host the DCN web on its own origin.** Browser origin isolation is what protects `localStorage` and the keys (`chat-keys`, see `dcn-core`: Core rule). How it's served doesn't matter (web server, IPFS, Kubo behind Pangolin or Traefik); what matters is that nothing else is served on the same origin (scheme + host + port):

- **Avoid IPFS path gateways** (`https://gateway/ipfs/<cid>`): the origin is the gateway host, shared with every CID it serves. An open Kubo serves any CID, so any HTML someone puts on IPFS, opened on that host, reads DCN's storage (`dcn-web.peerweb.site/ipfs/…` served a foreign CID with 200, no CSP / sandbox header, 2026-12-20).
- **IPFS on an own domain:** Kubo `Gateway.PublicGateways` entry for the host with `"Paths": [], "UseSubdomains": false` (`ipfs config --json Gateway.PublicGateways '{"dcn.example.org": {"Paths": [], "UseSubdomains": false}}'`) plus a DNS TXT record `_dnslink.dcn.example.org` = `dnslink=/ipfs/<cid>`. DCN is then the site root and `/ipfs/` is off on that host; a release only updates the TXT record, the origin (and the users' keys) stays. A reverse proxy in front must pass the original `Host` (Traefik / Pangolin do by default). Check: `curl -sI https://dcn.example.org/ipfs/<foreign-cid>` must not answer 200.
- **A gateway DCN only fetches from** (`ipfsGateways`, `Ipfs.js:49` presets) can be a path gateway, but on another hostname than the DCN web.
- **Subdomain gateways** (`https://<cidv1>.ipfs.dweb.link/`) isolate too, but every release CID is a new origin: keys and settings don't carry over.

Without an own DCN web, a user brings their own file servers per upload, and the magnet URI carries them to every receiver:

| Server | Upload | Magnet param | Receiver |
|---|---|---|---|
| bittorrent-tracker (`wss://`) | upload dialog "webtorrent trackers", or `chat-input-upload` `webtorrentTrackers` | `tr` | `c-webtorrent` adds it to the announce list if missing (`Webtorrent.js:302`); the uploader announces there too (`webtorrent-seed` with `webtorrentTrackers`, `:345`) |
| Kubo (gateway + RPC) | upload dialog "ipfs trackers", or `chat-input-upload` `ipfsTrackers` | `tri` | `c-ipfs` saves it as gateway (`Ipfs.js:885`) for `ipfs-get-torrent-file` and web seeds |

- **Upload side:** `ipfs-seed` with `gateways` saves them with `originated: 'seed'` and all usages, first in the list, so the upload (`add`, Kubo RPC `/api/v0/add`) goes there.
- **Reachability:** receivers are browsers, so a `tr` / `tri` server needs a public HTTPS / WSS address with CORS (reverse proxy or tunnel such as Pangolin or Traefik). A Kubo behind NAT without a public address still works in the IPFS network (libp2p hole punching / relays, DHT), and public gateways (`ipfs.io`, `dweb.link`) can fetch its pinned files, but as a `tri` entry it is useless to other browsers.
- **Own uploads to a local Kubo:** works from a DCN on `http://localhost` (tested 2026-12-20 through a CORS proxy on `http://127.0.0.1:5101`). Kubo's RPC answers 403 to requests with browser headers (`Origin`, `Referer`, `Sec-Fetch-*`), so it needs `API.HTTPHeaders` CORS for the DCN origin or a proxy. From the public DCN origin not tested; Chromium's Private Network Access may block it. Only for the uploader; receivers fetch through public gateways.
- **Never expose the full Kubo RPC** publicly: it is the node's admin API. A public `tri` server should only pass `/api/v0/add`, `/api/v0/cat` and `/ipfs/`.
- **Privacy:** every `tr` / `tri` server sees the IP address of everyone who loads that magnet.
- **Local test setup** (no public servers): `probes/files/infra.mjs` starts a bittorrent-tracker (`ws://localhost:8000`), a CORS proxy in front of a local Kubo (`http://127.0.0.1:5101`, can inject gateway faults) and a y-websocket server (`ws://localhost:1239`), and launches Chromium with all other hosts blocked. The `files-*.mjs` probes next to it use it.
- **Trust:** only encrypted text and files are trustworthy. A `tri` gateway can swap unencrypted files and gets the uploads of anyone who loaded its magnet (low severity, accepted; see `references/c-ipfs.md`: Mismatches).

## Further docs

- Source repo: https://github.com/Weedshaker/event-driven-web-components-webtorrent
- WebTorrent API (client, torrent, file, `add`, `seed`, events): https://webtorrent.io/docs, repo https://github.com/webtorrent/webtorrent (DCN bundles the fork https://github.com/Weedshaker/webtorrent)
- Kubo RPC client (`add`, `cat`): https://github.com/ipfs/js-kubo-rpc-client
- IPFS gateways and CIDs: https://docs.ipfs.tech
- OPFS (Origin Private File System): https://developer.mozilla.org/en-US/docs/Web/API/File_System_API/Origin_private_file_system
- Service Worker API: https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API
