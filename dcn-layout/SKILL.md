---
name: dcn-layout
description: decentral.ninja (DCN) page layout and shared atoms. o-header, o-body (main scroll), o-footer, a-logo, a-loading, a-scroll, a-icon-reload, a-icon-states, chat-a-glide-to-reveal, the SetStringDialog prototype. Use for page layout, header / body / footer, chat scrolling, logo, spinners or state icons.
metadata:
  dcn-version: 2.5.14
---

# DCN layout: organisms and shared atoms

## Card

**Does:** documents DCN's page layout (header, body, footer) and the shared icon atoms.
**Use when:** you change or need to understand the page frame, chat scrolling, the logo, spinners or state icons.

**Find:**
- Header, body (scrolling), footer: `references/o-header.md`, `references/o-body.md`, `references/o-footer.md`.
- Logo, spinner, icons: `references/a-logo.md`, `references/a-loading.md`, `references/a-icon-reload.md`, `references/a-icon-states.md`.
- The one-input dialog prototype: `references/set-string-dialog.md`.
- All tags: the table below.

**Key facts:**
- The organisms move their light DOM children into one `header`, `main` or `footer` element in the shadow root.
- Website atoms live in `src/es/components/atoms/` of the website repo.

**Check:** claims against the code. Events: `dcn-core/references/events.md`.
**More:** the details below.

## Details

| Tag | Where | Does | Reference |
|---|---|---|---|
| `o-header` | every page | Header bar; opens / closes with the logo, sets `favicon` on it | `references/o-header.md` |
| `o-body` | every page | Wraps `main`; scrolls it on `main-scroll`, hands it out on `get-main-scroll-el`, optional `a-scroll` button | `references/o-body.md` |
| `o-footer` | every page | Footer; prepends the "© decentral.ninja / stage version" link | `references/o-footer.md` |
| `a-logo` | header (all pages), home page | SVG logo and favicon icon; click → `a-logo-click` or `href` | `references/a-logo.md` |
| `a-loading` | `a-icon-states`, `a-icon-combinations` | CSS spinner | `references/a-loading.md` |
| `a-scroll` | `o-body[scroll-icon]` | "Scroll down" icon | `references/a-scroll.md` |
| `a-icon-chat` | home / info pages | Chat SVG icon with hover | `references/a-icon-chat.md` |
| `a-icon-reload` | chat header | Reload icon, shown on connection problems; click reloads | `references/a-icon-reload.md` |
| `a-icon-states` | chat header icons, cards | Shows the child with `state=` the current state, counter, updating spinner | `references/a-icon-states.md` |
| `chat-a-glide-to-reveal` | `chat-m-key`, `chat-m-user` | Key JSON as a scrollable digit strip with glide effect | `references/chat-a-glide-to-reveal.md` |
| `a-icon-combinations` | keys | Several icons stacked by a namespace CSS | `references/a-icon-combinations.md` |
| SetStringDialog | `chat-m-room-name-aka-dialog`, `chat-m-key-name-dialog`, `chat-m-nick-name-dialog` | Dialog prototype with one input and a "set" button | `references/set-string-dialog.md` |

Key facts:

- The organisms (`src/es/components/organisms/`) move their light-DOM children into one `header` / `main` / `footer` element in the shadow root, except `slot` and `style` children.
- The website atoms live in `src/es/components/atoms/`; `chat-a-glide-to-reveal` and SetStringDialog live in the `chat` submodule.
- Page components register the organisms, `a-logo`, `a-icon-chat` and `a-icon-reload` (`Index.js:314`–`:335`, `Chat.js:99`–`:119`). `o-body` registers `a-scroll` (`Body.js:281`); the icon atoms register `a-loading`.
- SetStringDialog is here (not in `dcn-core`) because it is a shared UI building block like the atoms. Its subclasses are documented in `dcn-rooms`, `dcn-crypto-keys` and `dcn-users`.
- Events: see `dcn-core/references/events.md` (`a-logo-*`, `main-scroll`, `get-main-scroll-el`, `main-scroll-el`, `scroll-icon-show-event`, `hint-reload`).

## Further docs

- Source repo: https://github.com/decentral-ninja/decentral-ninja
- Glide to reveal (origin of `chat-a-glide-to-reveal`): https://prismic.io/blog/css-animation-examples#8-glide-to-reveal
- `<dialog>`: https://developer.mozilla.org/en-US/docs/Web/HTML/Element/dialog
- `Element.scroll`: https://developer.mozilla.org/en-US/docs/Web/API/Element/scroll
