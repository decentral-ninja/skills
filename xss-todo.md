# XSS: chat messages break out of `<template>`

Found and tested 2026-12-11 (Bob, website `d594fa7`, chat `4a1c134`). Status: **fixed and verified 2026-12-12** (3 layers, `worklog.md` 2026-12-12 17:00); the status line here was stale until the sweep of 2026-12-28.

## The problem

Components pass data to child components as JSON inside a `<template>` in an HTML string, e.g. `<chat-m-message><template>${JSON.stringify(textObj)}</template></chat-m-message>`. The child reads it back with `template.content.textContent` (+ `JSON.parse`). The value is not escaped, so a value containing `</template>` closes the template early and the rest is parsed as **HTML**.

`JSON.stringify` escapes `"` as `\"`, but not `'`, `<`, `>`. Message text, nicknames, room names, provider names, keys come from other peers (CRDT), so anyone in a room controls them.

## Test result

Script: `probes/xss-test.mjs` (two fresh users A sends, B receives, random unknown room on `localhost:4200`, public providers; A deletes its messages at the end). Headless Chromium 159.

| Policy path | Template breaks | `<b>` renders | `<img onerror>` | `<iframe srcdoc='&lt;svg onload=…&gt;'>` |
|---|---|---|---|---|
| `native`: Trusted Types policy with `Sanitizer` + `Document.parseHTML` | yes | yes | stripped | iframe removed, no XSS |
| `regex`: policy regex fallback (browsers without `Document.parseHTML`) | yes | yes | stripped | **XSS**: `parent.__xss1 = 1` runs in B's window |

Payload sent as a normal chat message (`chat-add`, `noDefaultEncryption`):

```
xss-test-1 </template><iframe srcdoc='&lt;svg onload=parent.__xss1=1&gt;'></iframe>
```

- The iframe lands in the shadow root of `chat-m-message` (rendered, 300 px), its `about:srcdoc` document is same-origin and reaches `parent` (page, `localStorage`, IndexedDB, keys).
- Why the policy misses it: the regex in `createHTML` / `htmlPurify` consumes quoted attribute values as a whole (`'[^']*'`) and does not look inside; `srcdoc` is not in its attribute list. A parser-created event handler inside the iframe document is no Trusted Types sink, and the CSP has no `script-src`.
- In **both** modes every message containing `</template>` becomes "Could not parse this message" for everyone (breaks a room; this is the "corrupt html" NOTE at `Message.js:221`).
- Not tested: Firefox, Safari, browsers without Trusted Types (there no policy runs at all, so raw `.innerHTML` like `Webtorrent.js:1385` is unprotected).

## Fix 1 (main): `escapeHTML` at every template interpolation

**What:** wrap the interpolated value with `escapeHTML(…)` (full version, **not** `lightCheck`, so `&` is escaped too).

**Why it works:** the parser then creates one text node, and `textContent` decodes the entities back: the consumer gets exactly the original string. All consumers read with `textContent` (checked: Message, MessageDialog, DialogClipboard, KeyRequestButton, KeyRequestMessage, RoomName, RoomNameAkaDialog, Key, Provider, User, ConnectedUsers, P2pGraph, GlideToReveal). It also protects against data written directly into the CRDT, which never passed an input field.

**Import** where missing (marked "add import" below):

```js
import { escapeHTML } from '<relative path>/event-driven-web-components-prototypes/src/helpers/Helpers.js'
```

Paths are `src/es/chat/es/components/…` (repo `chat`) unless noted. Line numbers at chat `4a1c134`.

### Message data (text, nickname from other users)

| # | File:line | Change | Import |
|---|---|---|---|
| 1 | `molecules/dialogs/MessageDialog.js:173` | `<template>${escapeHTML(parsedTemplateTextContent.text)}</template>` | add (`../../../../../event-driven-web-components-prototypes/src/helpers/Helpers.js`) |
| 2 | `molecules/message/Message.js:79` | `escapeHTML(JSON.stringify({...textObj, text: …}))` | exists |
| 3 | `molecules/message/Message.js:83` | `escapeHTML(JSON.stringify(textObj))` | exists |
| 4 | `molecules/message/Message.js:585` | `escapeHTML(JSON.stringify(updatedTextObj))` | exists |
| 5 | `molecules/message/Message.js:646` | `escapeHTML(JSON.stringify(textObj))` (runs in the web worker `processText`: `escapeHTML` is not available there, inline the replace chain or escape before) | see note |
| 6 | `molecules/message/Message.js:664` | same as 5 (`processText`, web worker) | see note |
| 7 | `molecules/Chat.js:445` | `escapeHTML(JSON.stringify(textObj))` (**the tested hole**) | add, extend line 3 import: `import { scrollElIntoView, escapeHTML } from '../../../../event-driven-web-components-prototypes/src/helpers/Helpers.js'` |
| 8 | `atoms/Input.js:193` | `escapeHTML(JSON.stringify(event.detail.textObj))` | exists |
| 9 | `event-driven-web-components-webtorrent/src/views/Webtorrent.js:1387` (repo `event-driven-web-components-webtorrent`) | `escapeHTML(JSON.stringify({ … keyEpoch … }))`. `keyEpoch` comes from the magnet URI (`:31`, `searchParams.get('key-epoch')` decodes `%3C` to `<`), and `:1385` writes with `.innerHTML` (no `htmlPurify`) | add (`../event-driven-web-components-prototypes/src/helpers/Helpers.js`) |

Note 5/6: `Message.processText` is a static function run by `this.webWorker(…)`; it must not use outer scope (`dcn-core`: `WebWorker`). So `escapeHTML` cannot be referenced there; either inline the five `.replace` calls in `processText`, or pass already escaped JSON in.

### Users and providers (nicknames, URLs, keys from other peers)

| # | File:line | Change | Import |
|---|---|---|---|
| 10 | `molecules/Users.js:471` | `<template>${escapeHTML(stringifiedData)}</template>`; keep `stringifiedData` raw, `:464` compares it with `textContent` | exists |
| 11 | `molecules/Users.js:481` | `escapeHTML(JSON.stringify({ allUsers }, jsonStringifyMapUrlReplacer))` | exists |
| 12 | `molecules/Users.js:490` | `escapeHTML(JSON.stringify({ user, order: i }, jsonStringifyMapUrlReplacer))` | exists |
| 13 | `molecules/User.js:470` | `escapeHTML(JSON.stringify({ connectedUsers: user[key] }))` | exists |
| 14 | `molecules/User.js:482` | `escapeHTML(JSON.stringify(key === 'publicKey' ? user.publicKey : user.publicKey384))` | exists |
| 15 | `molecules/Providers.js:725` | `escapeHTML(JSON.stringify({ id, name, data: providerData, … }, jsonStringifyMapUrlReplacer))` | add, extend line 5 import |
| 16 | `molecules/Providers.js:737` | `<template>${escapeHTML(stringifiedData)}</template>`. `:729` runs `Providers.htmlPurify(…, true)` over the JSON as a workaround: can go, then `stringifiedData` = raw JSON, `:730` compares it with `textContent` | (15) |
| 17 | `molecules/Provider.js:812` | `escapeHTML(JSON.stringify({ roomName: origin }))` | exists |

### Rooms and keys

| # | File:line | Change | Import |
|---|---|---|---|
| 18 | `molecules/Rooms.js:130` | `escapeHTML(JSON.stringify(getRoomsResult.value))` | exists |
| 19 | `molecules/Rooms.js:553` | `escapeHTML(JSON.stringify({ roomName: key, room: rooms.value[key], isActiveRoom: … }))` | exists |
| 20 | `molecules/Key.js:350` | `escapeHTML(JSON.stringify({ roomName: this.keyContainer.private.origin.room }))` | exists |
| 21 | `molecules/Key.js:405` | `escapeHTML(JSON.stringify(this.keyContainer.key.jsonWebKey))` | exists |
| 22 | `molecules/Key.js:485` | `escapeHTML(JSON.stringify({ roomName: curr.room }))` | exists |
| 23 | `molecules/dialogs/KeysDialog.js:485` | `escapeHTML(JSON.stringify({ epoch, keyContainer, order: i }))` | add, extend line 3 import |
| 24 | `molecules/dialogs/ShareDialog.js:188` | `<template>${escapeHTML(locationHref)}</template>` (URL is encoded already, low risk; for consistency) | exists |

Rules while fixing:

- Escape **once**, at the inner template (nested `wct-load-template-tag > template > … > template`: the outer template keeps text nodes).
- Escape only at the interpolation; keep values that are compared with `textContent` raw (`Users.js:464`, `Providers.js:730`).
- Check for templates added since: `grep -rnE "<template[^>]*>.\{" src/es --include=*.js` (the `.` matches the `$`).

### Does escaping break the data? (maintainer's question, tested)

No. The HTML parser decodes `&amp; &lt; &gt; &quot; &#39; &#x2F;` in text back to `& < > " ' /`, so `textContent` returns the exact original string, including real `&`, `<`, `'`, `"`, `/` in the data. Tested in Chromium with `probes/xss-roundtrip.mjs`: magnet links with `&`, quotes, `/`, text that already contains entities (`&amp;` stays `&amp;`), `</template>`, `<template>`, `<script>`, backslashes, emoji, newlines. Result: identical in all cases, `JSON.parse` works, 0 elements created. Also for nested templates (outer content cloned) and when the outer template is serialized (`innerHTML`) and parsed again.

Only rule: escape where the value goes into an **HTML string** that is parsed. Never escape a value that is set with `textContent =` / `.content.textContent =` (that would double-escape), and keep raw values for comparisons with `textContent` (`Users.js:464`, `Providers.js:730`).

### Why at write time, not after reading

The template is inert, but the breakout happens **while the HTML string with the template is parsed**: `</template>` closes it, the rest is live DOM before any consumer runs. Escaping after `JSON.parse` comes too late for that.

After reading, a second rule applies (as today): every value a consumer puts back into the DOM through an HTML sink must be escaped there (output encoding), e.g. `Message.js:516` (message text), `nickname="${escapeHTML(…)}"` (`Message.js:629`). Both layers are needed: Fix 1 protects the template transport, output escaping protects every sink, the Trusted Types policy is the safety net.

## Fix 2 (second layer): sanitizer regex also strips `srcdoc`

**What:** in the lookahead of the regex, treat `srcdoc` like `on…` (node removed):

```
(\bon[a-z]{2,})\s*=   →   (\bon[a-z]{2,}|\bsrcdoc)\s*=
```

`captureAttributeName` is then set, the replace callback returns `''`.

**Where** (5 files, 3 repos):

| Repo | File:line |
|---|---|
| website | `src/es/Environment.js:124` (Trusted Types `default` policy, `createHTML`) |
| `event-driven-web-components-prototypes` | `src/helpers/Environment.js:54`, `src/Shadow.js:796` (`htmlPurify`). The copies nested in yjs and webtorrent follow with their submodule bump |
| `web-components-toolbox` | `src/es/helpers/Environment.js:96`, `src/es/components/prototypes/Shadow.js:796` (`htmlPurify`) |

**Why:** browsers without `Document.parseHTML` use the regex; the test shows the `srcdoc` hole there. It stays a regex (no real HTML parser), so new gaps are possible: Fix 1 is the real protection.

## Test after the fix (Bob)

1. Pull website + submodules, `git submodule update --recursive`.
2. `npm run serve -- --no-browser` (background).
3. `node probes/xss-test.mjs regex` and `… native`.
4. Expected: `xss1: 0`, `xss2: 0`, no iframe, no `#xss3` in the DOM, the three messages render as **text** (no "Could not parse").
5. Click through: users list, providers, rooms, keys dialog, share dialog, message dialog copy: everything still renders (JSON still parses).
6. Check all three layers again (maintainer, 2026-12-11: "to really make sure there are no holes"):
   1. **Template transport:** `grep -rnE "<template[^>]*>.\{" src/es --include=*.js` (plus multi-line templates): every interpolation escaped.
   2. **Output escaping:** every sink (`innerHTML`, `insertAdjacentHTML`, `this.html`, values in attributes of HTML strings) that gets data from a template, the CRDT or the URL escapes it there. List the ones that don't.
   3. **Trusted Types policy:** `srcdoc` in all 5 regex copies; `xss-roundtrip.mjs` all true; `xss-test.mjs regex` and `native` green.
7. Write the result into `worklog.md`, mark done in `todo.md`, add a security note to the skills (`dcn-core`: section on templates and escaping).

## 2026-12-30: purify regex bypass → hardening D (strict CSP), no DOMPurify

- **Found:** the Trusted Types policy regex (and `htmlPurify`) can be bypassed (stray quotes, strip-and-join, raw-text context switches; `~/tools/tmp/shadow-review/probe-purify-diff.mjs`). It matters only on WebKit and in browsers without Trusted Types (iOS 17).
- **Reach, re-checked:** none proven. Message text is light-escaped before any sink (`Message.js:541`, since `c0ecc4e`), and every other peer sink escapes. `~/tools/tmp/xss-fix/probe-message-text.mjs`: markup renders as text, 0 handler hits. First rated severe by mistake (old learnings not read, no e2e proof): see `maintenance.md` → Rating XSS.
- **Options compared** (`~/tools/tmp/shadow-review/xss-options-2026-12-30.html`): A escape + regex v2, B DOMPurify, C A + B, D A + strict CSP, E C + D.
- **Decision (maintainer): D as hardening, live in website 6.0.0.** Meta CSP `script-src 'self' 'unsafe-eval' blob:;object-src blob:;base-uri 'none'`, the inline module moved into `index.js`. In every browser no handler / inline script / `javascript:` runs, even if markup slips through, with 0 ms cost and no dependency. Regex v2 stays as the markup filter.
- **E (DOMPurify) not now:** only if it becomes essential, meaning a probe gets through to the origin despite escaping + CSP. D already blocks script; DOMPurify would only add markup hygiene (phishing markup, forms, CSS) on non-native browsers, at the price of 13 KB plus update duty plus a refactor. Never say never: maintenance M14 keeps it as an option.
- **Costs of D:** uploaded html in `blob:` frames runs no inline script (the frames inherit the CSP; the 8b `sandbox.html` path restores that). `<embed>` (.pdf / .txt) needs `object-src blob:`.
