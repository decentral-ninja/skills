---
name: dcn-user-qr-code
description: Make the QR code of a decentral.ninja (DCN) share link (room, message or provider) as PNG or SVG and save it, with the same library and version as DCN's share dialog (qrcode 1.5.1). Use when a script, test or agent should hand out a room or message link as a scannable image.
---

# QR code of a link

## Card

**Does:** makes the QR code of a DCN share link as PNG or SVG. It runs in Node, not in DCN's page.
**Use when:** a script, test or agent should hand out a room or message link as an image to scan.

**Run:**
1. Get a link: `dcn-user-share-room`, `dcn-user-share-message`, or a provider URL.
2. Save a PNG: `await qrCode(link, { path: 'room.png' })` from `scripts/qr-code.mjs`.
3. SVG text: `const { data } = await qrCode(link, { format: 'svg' })`.

**Expect:** `{ link, format, data, path }`. `data` is PNG bytes or SVG text.

**Limit:** at most 1264 characters, like DCN. The skill refuses longer links. A snapshot link with `magnet` and `cid` is long.

**Test:** `DCN_URL=http://localhost:4200 DCN_REPO=<website checkout> node --test dcn-user-qr-code/tests/qr-code.test.mjs` → `ℹ fail 0`.
**More:** the details below.

## Details

| | |
|---|---|
| Input | a link from `dcn-user-share-room`, `dcn-user-share-message` or a provider URL |
| Result | `{ link, format, data, path }`; `data`: PNG bytes (`Buffer`) or SVG text |
| Options | `format` (`'png'` default, `'svg'`), `path` (save to a file), `width` (512), `margin` (4), `dark` (`#000000`), `light` (`#ffffff`) |
| Runtimes | Node (runs outside DCN). Iframe: planned (todo 8b), same library on the agent side |

## Example (Playwright)

```js
import { shareRoom } from '../dcn-user-share-room/scripts/share-room.mjs'
import { qrCode } from './scripts/qr-code.mjs'

const { link } = await shareRoom(page)
await qrCode(link, { path: 'room.png' })
const { data: svg } = await qrCode(link, { format: 'svg' })
```

## Notes

- The one user skill without an in-DCN function: DCN draws its QR code in `wct-qr-code-svg` (a canvas, `QrCodeSvg.js:81`) and has no download. This skill draws the same code matrix in Node with `qrcode@1.5.1` (the version DCN loads), so nothing is injected into DCN's page. The test compares the matrix with DCN's own `qrcode.min.js`.
- Look: DCN uses `margin: 0` and the theme color on a transparent background (fine inside the dialog). A file needs a quiet zone and contrast to scan anywhere, so the defaults are black on white with `margin: 4`. DCN's look: `{ margin: 0, light: '#0000' }`.
- At most 1264 characters, like DCN (`QrCodeSvg.js:83`, "String too long"); longer links are refused. A snapshot link with `magnet` and `cid` is long; check before printing.
- Test: `tests/qr-code.test.mjs` (room and message link decode back exactly; SVG; same matrix as DCN's library; too long refused).
