# Probes

One-off checks the skill docs cite ("Probe: `probes/…`"). Each one backs a claim, a mismatch, or a fix in a doc. They are not part of the test suite (`*/tests/*.test.mjs`): run one when you re-check that claim, review a fix, or do a maintenance run (`maintenance.md` M8).

## Run

From the skills repo root, after `npm install` (plus `npx playwright install chromium`; some probes also use firefox / webkit):

```sh
DCN_URL=http://localhost:4200 node probes/<name>.mjs
```

The dev server comes from the website repo: `npm run serve` (port 4200).

| Env | Default | Used by |
|---|---|---|
| `DCN_URL` | `http://localhost:4200` | every browser probe |
| `DCN_REPO` | required (`html-sink-scan`: current directory) | probes that read or serve the website code: `html-sink-scan`, `files/infra`, `dcn-fixes/notif-e2e-probe`, `notif-yjs/real-check` |
| `DCN_PROBE_OUT` | `/tmp/dcn-probes` | output dir: `events/run.json`, `events/report.md`, `files/yws-leveldb` |
| `DCN_PUSH_CERTS` | unset | `dcn-fixes/notif-e2e-probe`: dir with a local HTTPS cert for web push (the probe prints the openssl hint) |
| `SHOW_YWS` | unset | `dcn-fixes/notif-e2e-probe`: print the local y-websocket log |

## Groups

| Path | What |
|---|---|
| `*-check.mjs` | one component each: renders, escaping, poison entries from the CRDT (see the doc that cites it) |
| `xss-test.mjs`, `xss-roundtrip.mjs`, `html-sink-scan.mjs`, `css-escape-scan.mjs` | XSS sweep and the Trusted Types policy (`xss-todo.md`, `maintenance.md` M1–M6) |
| `events/` | `event-run.mjs` records every DCN event in a real session (`recorder.js`), `event-compare.mjs` compares the run with the skills (`doc-events.mjs`) and `dcn-core` events.md, `native-types.mjs` lists the native event types |
| `events-deleted-check.mjs`, `files/live-keys.mjs` | listener counts after a delete, from an `events/` run |
| `files/` | WebTorrent / IPFS file flows; `infra.mjs` starts the local tracker and y-websocket the others use |
| `ipfs-sw/`, `ipfs-tri-check.mjs` | IPFS service worker and gateways |
| `notif-yjs/`, `dcn-fixes/notif-*`, `notifications-*` | notifications: y-websocket server, worker logic, end to end with web push |

Probes write test data into rooms of the local dev server. Point them at a public provider only on purpose, and never at a room with real users.
