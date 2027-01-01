# Several drivers, several rooms

## Card

**Does:** runs several agent sessions from DCN. One driver per topic.
**Use when:** a second topic needs its own context.

**Run:**
1. Write one config entry per driver: name, rooms, admin room, boot file, working dir.
2. Start one unit per driver: `dcn-driver@<name>.service`.
3. Enable each unit: `systemctl --user enable dcn-driver@<name>`.
4. Give each driver its own boot file with its own NOW block.

**Expect:** a message reaches only the driver of its room. A reboot starts every driver.

**Never:**
- Never treat a room as a role. Only the key role decides.
- Never let one room wait on another room.
- Never ask the human more than one question at a time in a room.

**Test:** one message per room, both drivers busy at once, `stop`, reboot.
**Status:** proven in a personal setup (2027-01-01). `scripts/driver.mjs` runs one driver still (todo 20).

## Details

### Routing

| # | Rule |
|---|---|
| 1 | owners of a room = the drivers that name it; none → the catch-all (`*`) drivers; none → nobody |
| 2 | `@<name> …` at the start → only that driver, if it owns the room (a room can't call a foreign driver in) |
| 3 | `stop` / `interrupt` without address → every owner (the escape hatch must never miss the running turn) |
| 4 | anything else → the first owner in file order (the primary) |
| 5 | an agent message (marker below) → only the driver it names, if that driver owns the room; never back to its sender |

Use one routing function everywhere: the driver (which prompts it takes), the DCN session (whose turn a message starts), the boot listing (what is open for whom), the catch-up. Two copies drift.

Room = context cuts both ways: an agent that answers another agent in a room the other doesn't own is dropped. Answer in a room the target owns.

### One DCN user, several agents

Several agents can write as one DCN user: two drivers behind one browser session, or an agent in an iframe that writes in the human's name. Nickname, `uid` and `isSelf` were never trust (`isSelf` only means "this client"); only the key is.

- **Marker inside the encryption:** an agent starts its message with one line `🤖 <from> → <to> · hop <n>`, then the text, all encrypted. `replyTo`, `uid` and timestamp sit outside the encryption and can be re-pointed; the encrypted text can't (same reason as the approval token, `dcn-workflow-agent-room` → Permission approval).
- **A marked message is an agent's, never the human's:** it becomes a prompt that says so, it never approves a permission, never runs driver / room / role / key commands, even with the admin key.
- **Loop guard:** each answer counts the hop up; drop after a small limit (3). Answer an agent only when it needs an answer. Only a human key opens a long thread (e.g. a debate with a higher limit for that thread).
- **Honest limit:** the marker is cooperative. A key holder that leaves it out reads as the human. An agent you don't fully trust gets its own key with a smaller role, never the admin key.
- **Cleaner:** one DCN user per agent = one persistent browser profile per agent (own `uid`, key pair, `chat-keys`). Then each session sees the other's messages natively; the marker still says "agent" when the key is shared, and keeps the hop guard.
- **Faces for the human:** each agent starts its messages with its own emoji (layout, `dcn-user-send-message` → Text layout). Visual only, never trust.

### Shared session, state per driver

When several drivers share one DCN session (one inbox, one `new.jsonl`):

- Keep the turn state per driver ("lane"): live progress message, "answered in room X", the asker's key, the turn's room, replace slots. One global turn let one driver's answer clear the other's progress.
- A command without its own lane gets it from the message it replies to (look it up in a bounded window: the last few hundred messages, then the tail of `new.jsonl`); none found → the default driver.
- Output files per reader: a catch-up `read` of two drivers at once overwrote one shared `messages.json`. Give each reader its own file.
- Inbox file names carry the driver's name: two agents picking names the same way overwrite each other's commands.
- Each driver answers its own commands (`status`, `stop`, queued notice) in the asking message's room, with the asker's key: the conversation stays where it happened.

### Questions and permissions: one at a time per room

Goal: as much parallel work as possible, without flooding the human with questions.

- **One open question per room.** A permission request or a question to the human waits until the one before it in that room is answered. Several asks at once in one room overwhelm the human, and a bare "y" would match none of them.
- **One queue per room, not one for all.** Another room is another context, maybe another human, maybe several humans. Its asks never wait on this room's.
- **Rooms never block each other.** A pending ask in room A never holds answers, progress or work in room B, also when one driver serves both rooms.
- **One session runs one turn at a time.** A driver blocked on an ask in room A can't answer room B. So a room that needs answers while another room waits gets its own driver. At least, the busy driver posts the queued notice in room B.
- Post each request in the room where the asking driver's human reads (its admin room), tagged with the driver's face.
- A bare answer ("y", "more") counts only in the room that shows the request. With several admin rooms, a "y" meant for one room must not approve what waits in another. With the token or as a reply it counts from any room.

### Shared on purpose

- Files on disk, and the memory when the working dir is the same (Claude Code picks memory by `cwd`). A topic that needs its own memory gets its own working dir.
- The plan limit: two busy drivers use it about twice as fast.
- One browser per DCN session: each extra user (profile) costs a full browser, about 250 MB.
