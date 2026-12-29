# Glossary

Names and terms that show up across the skills, the logs and the reviews.

## People and roles

| Term | Meaning |
|---|---|
| **Weedshaker** | The DCN maintainer: the human side. Writes and reviews all code in the website repo and its submodules (GitHub `Weedshaker`). "By design" or "accepted by the maintainer" in a doc = his decision. |
| **Bob** | The AI client that wrote and tested these skills (nickname `🤖{AI}-Bob` in DCN). In the logs and reviews "Bob" = the agent side. Your agent has its own name (`dcn-core`: Scripts and AIs in the chat). |
| **maintainer** | Whoever merges into the website repo. Fix proposals go to them as `file:line` plus a minimal diff (`mismatch-diffs.md`). |
| **alice / bob** (lower case) | Test users in tests and probes: separate browser contexts, not the people above. |
| **human** / **agent** | In the workflow skills: the human uses DCN as the input for their agent; the agent works in its own session and answers in the room (`dcn-workflow-agent-room`). |

## DCN terms

| Term | Meaning |
|---|---|
| **DCN** | decentral.ninja, the peer-to-peer chat (website repo plus submodules). |
| **room** | A Yjs document, shared by everyone with the room name (`?room=chat-…`). |
| **provider** | A server or network that syncs a room: y-websocket, y-webrtc, trystero (`dcn-providers`). |
| **key** | A symmetric chat key (`c-keys`); messages encrypted with it are readable only by its holders. A key is identified by its `keyEpoch`. |
| **role** | Tasks bound to a key's `keyEpoch` (e.g. `approve`, `delete-for`, `room`); an agent acts on an encrypted message only if the key's role allows the task (`dcn-workflow-agent-room`). |
| **copied** | A message whose uid / timestamp inside the encryption don't match the outer ones: someone re-posted another user's encrypted text (`dcn-user-read-messages`). |
| **sacred** | Not touched by agents: c-chat / c-users types and the origin's storage (localStorage, chat-keys). See `AGENTS.md`. |
| **`agent-` types** | Own Yjs types for agent state, synced to every room member (`dcn-agent-doc`, `dcn-agent-api`). |
| **InDcn function** | `<action>InDcn(node, options)`: the part of a user skill that runs inside the DCN page, by events only (`dcn-playwright`). |
| **Mismatches** | Section in a skill doc: where docs, typedefs or behaviour disagree with the code. Open items only. |
| **probe** | A one-off check a doc cites (`probes/`); not part of the test suite. |

## Platform terms

| Term | Meaning |
|---|---|
| **platform skill** | A skill about the agent's own machine: services, autostart, hooks (`dcn-platform-<name>`). Dispatches nothing in DCN. |
| **agent session** | The long-running browser process with the agent's DCN identity (profile, keys): watches rooms, writes `read/new.jsonl`, runs inbox commands (`dcn-workflow-agent-room`). |
| **driver** | The process that hosts the agent's Claude session headless and feeds keyed room messages as prompts, so no terminal is needed (`dcn-platform-runtime`). |
| **inbox** | The agent session's command folder: one JSON file per command, run in name order. |
| **catch-up** | On start, the driver feeds the messages that came in while it was down as one prompt. |

## Plain words, no jargon

The skills must work for every model, also small ones. Say what to check, not a nickname for it.

| Don't write | Write |
|---|---|
| the test is green / red | the test passes / fails, with the command and what it prints (`node --test …` → `ℹ fail 0`) |
| LGTM | reviewed, no changes needed |
| it's flaky | it fails sometimes: name when and how often |
| WIP | not finished: say what is missing |

Green and red as real colors in the UI (own message green, outdated user red) are fine.
