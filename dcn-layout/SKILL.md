---
name: dcn-layout
description: decentral.ninja (DCN) page layout and shared icon atoms. o-header (open / close / toggle-once with the logo, a-logo-click, a-logo-animationiteration), o-body (main scroll, main-scroll, get-main-scroll-el, scroll-icon-show-event, a-scroll), o-footer (decentral.ninja link with the current path), a-logo (SVG logo, favicon mode, click / load / animationiteration events), a-loading (spinner, loading-default- namespace), a-scroll, a-icon-chat, a-icon-reload (reload on connection problems, hint-reload), a-icon-states (state / counter icon switcher), a-icon-combinations, chat-a-glide-to-reveal (key digits), the SetStringDialog prototype. Use for page layout, header / body / footer behavior, scrolling the chat, the logo, loading spinners or the state icons in DCN.
metadata:
  dcn-version: 2.5.14
---

# DCN layout: organisms and shared atoms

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
