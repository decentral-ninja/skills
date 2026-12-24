// Agent skill: an agent's own shared data in the room's Yjs doc: a Y.Map, Y.Array or Y.Text named `agent-<name>`, synced to every member
// like the chat. Gets the type with `yjs-doc` { command: getMap / getArray / getText, arguments: [name], resolve } (yjs EventDrivenYjs.js:328;
// c-event-driven-yjs prefixes the name with the room: `<room>-agent-<name>`), then works on the type itself.
// Constitution (AGENTS.md: MUST rules): c-chat and c-users are sacred. So: only `agent-` names (never `chat-test-1` / `users`), only the
// three get commands, no doc-wide command (`destroy` …) is reachable from here.
// Plain values are untrusted (every room member can write them; they sync unencrypted to providers, IndexedDB and snapshots). `encrypt`
// stores the value encrypted with a room key (`yjs-encrypt`, like c-chat, controllers/Chat.js:184); reads decrypt where the user holds
// the key (`yjs-get-key`, `yjs-decrypt`). Values are JSON; nested Yjs types (dcn-agent-api) are read as JSON and reached with `path`.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-event-driven-yjs and c-keys (chat-a-input)
 * @param {{
 *   name: string, type?: 'Map'|'Array'|'Text', op: 'get'|'set'|'delete'|'entries'|'push'|'read'|'append'|'content'|'fingerprint'|'watch',
 *   key?: string, value?: any, path?: (string|number)[], encrypt?: boolean|string, decrypt?: boolean, fingerprint?: string, timeout?: number
 * }} options
 *   name: `agent-…`; type: of the top type (default Map); path: keys / indexes down to a nested type (made with dcn-agent-api);
 *   encrypt (set / push): true = the room's default key, a string = that key epoch;
 *   watch: resolves on the next change after `fingerprint` (the last one seen), or with `changed: false` after `timeout`
 *   type is the top type only; a nested one (path) is detected
 * @return {Promise<any>} get: { value }, entries: { entries }, read: { value }, content (any kind): { content }, fingerprint: { fingerprint },
 *   watch: { changed, fingerprint, content (entries / value, when changed) }, writes: { ok: true }
 */
export function agentDocInDcn (node, { name, type = 'Map', op, key, value, path = [], encrypt, decrypt = true, fingerprint, timeout = 30000 }) {
  const ask = (eventName, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`agent-doc: no answer to ${eventName} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(eventName, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  // the guard (constitution): own types only, never the sacred ones
  if (typeof name !== 'string' || !/^agent-[\w-]+$/.test(name)) return Promise.reject(new Error('agent-doc: name must be agent-<name> (c-chat and c-users are sacred)'))
  const command = { Map: 'getMap', Array: 'getArray', Text: 'getText' }[type]
  if (!command) return Promise.reject(new Error('agent-doc: type is Map, Array or Text'))
  const isEncrypted = item => !!(item && typeof item === 'object' && item.iv && item.key?.epoch && 'text' in item)
  const isYType = item => !!(item && typeof item === 'object' && typeof item.observeDeep === 'function')
  // Y.Array has push (and get / insert too), Y.Map has set, Y.Text only insert
  const kind = target => typeof target?.push === 'function' ? 'Array' : typeof target?.set === 'function' ? 'Map' : typeof target?.insert === 'function' ? 'Text' : null
  const encryptValue = async plain => {
    if (!encrypt) return plain
    const keyContainer = encrypt === true ? await ask('yjs-get-active-room-default-key') : await ask('yjs-get-key', { epoch: encrypt })
    if (!keyContainer?.key) throw new Error(`agent-doc: no key ${encrypt === true ? '(room default)' : encrypt}`)
    const { encrypted } = await ask('yjs-encrypt', { text: JSON.stringify({ value: plain }), key: keyContainer })
    if (!encrypted || encrypted.error) throw new Error('agent-doc: encrypt failed')
    return encrypted
  }
  // one value out: nested types as JSON, encrypted ones decrypted where the key is there
  const out = async item => {
    if (isYType(item)) return item.toJSON()
    if (!isEncrypted(item)) return item
    const locked = { encrypted: true, decrypted: false, keyEpoch: item.key.epoch }
    if (!decrypt) return locked
    const keyContainer = await ask('yjs-get-key', { epoch: item.key.epoch })
    if (!keyContainer?.key) return locked
    const { decrypted } = await ask('yjs-decrypt', { encrypted: item, key: keyContainer })
    if (!decrypted || decrypted.error) return locked
    try { return JSON.parse(decrypted.text).value } catch (error) { return locked }
  }
  // fingerprint of the whole type (watch): cheap string hash of its JSON
  const print = target => {
    const text = JSON.stringify(target.toJSON(), (k, v) => v instanceof Uint8Array ? Array.from(v) : v)
    let hash = 0
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0
    return `${text.length}:${hash}`
  }
  return ask('yjs-doc', { command, arguments: [name] }).then(async ({ type: top }) => {
    let target = top
    for (const step of path) {
      target = typeof target?.get === 'function' ? target.get(step) : undefined
      if (!isYType(target)) throw new Error(`agent-doc: path ${JSON.stringify(path)} is no nested type (dcn-agent-api)`)
    }
    const at = kind(target)
    const need = ops => { if (!ops.includes(op)) throw new Error(`agent-doc: op ${op} not for a ${at}`) }
    switch (at) {
      case 'Map': need(['get', 'set', 'delete', 'entries', 'content', 'watch', 'fingerprint']); break
      case 'Array': need(['push', 'read', 'content', 'watch', 'fingerprint']); break
      case 'Text': need(['read', 'append', 'content', 'watch', 'fingerprint']); break
      default: throw new Error('agent-doc: unknown type')
    }
    // the whole content: Map → object, Array → array, Text → string
    const content = async () => {
      if (at === 'Text') return target.toString()
      if (at === 'Array') return Promise.all(target.toArray().map(out))
      const entries = {}
      for (const [k, v] of target.entries()) entries[k] = await out(v)
      return entries
    }
    if (op === 'fingerprint') return { fingerprint: print(target) }
    if (op === 'content') return { content: await content() }
    if (op === 'get') return { value: await out(target.get(String(key))) }
    if (op === 'set') { target.set(String(key), await encryptValue(value)); return { ok: true } }
    if (op === 'delete') { target.delete(String(key)); return { ok: true } }
    if (op === 'entries') return { entries: await content() }
    if (op === 'push') {
      const values = Array.isArray(value) ? value : [value]
      target.push(await Promise.all(values.map(encryptValue)))
      return { ok: true }
    }
    if (op === 'read') return { value: await content() }
    if (op === 'append') {
      if (encrypt) throw new Error('agent-doc: a Text is plain only (encrypt a Map or Array value instead)')
      target.insert(target.length, String(value))
      return { ok: true }
    }
    // watch: listener first, then one check against the last fingerprint; no polling
    return new Promise(resolve => {
      let done = false
      const finish = async changed => {
        if (done) return
        done = true
        clearTimeout(timer)
        target.unobserveDeep(listener)
        resolve({ changed, fingerprint: print(target), content: changed ? await content() : undefined })
      }
      const listener = () => finish(true)
      const timer = setTimeout(() => finish(false), timeout)
      target.observeDeep(listener)
      if (fingerprint !== undefined && print(target) !== fingerprint) finish(true)
    })
  })
}

/**
 * Playwright runtime: one op.
 * @param {import('playwright').Page} page
 * @param {Parameters<typeof agentDocInDcn>[1]} options
 */
export function agentDoc (page, options) {
  return page.locator('chat-a-input').evaluate(agentDocInDcn, options)
}

/**
 * Playwright runtime: waits until the content of an agent type fits `until` (e.g. a peer's write synced). Fingerprint, one check, then
 * watch from that fingerprint: a change in between is caught by the watch's own check. No polling.
 * @param {import('playwright').Page} page
 * @param {{ name: string, type?: 'Map'|'Array'|'Text', path?: (string|number)[], decrypt?: boolean, timeout?: number, until: (content: any) => boolean }} options
 *   until: gets entries (Map) or value (Array / Text); timeout: for the whole wait (default 60000)
 * @return {Promise<any>} the content that fits
 */
export async function waitAgentDoc (page, { until, timeout = 60000, ...options }) {
  const end = Date.now() + timeout
  let { fingerprint } = await agentDoc(page, { ...options, op: 'fingerprint' })
  const { content } = await agentDoc(page, { ...options, op: 'content' })
  if (until(content)) return content
  while (Date.now() < end) {
    const result = await agentDoc(page, { ...options, op: 'watch', fingerprint, timeout: Math.max(1, end - Date.now()) })
    if (result.changed && until(result.content)) return result.content
    fingerprint = result.fingerprint
  }
  throw new Error(`agent-doc: ${options.name} not as expected within ${timeout} ms`)
}

/**
 * Playwright runtime: an async iterator over changes of an agent type; yields its content (entries for a Map, value for Array / Text)
 * after each change. `break` stops it (the pending wait in the page ends at its timeout).
 * @param {import('playwright').Page} page
 * @param {{ name: string, type?: 'Map'|'Array'|'Text', path?: (string|number)[], decrypt?: boolean, wait?: number, fingerprint?: string, signal?: AbortSignal }} options
 *   fingerprint: changes after this one (op fingerprint), so none in between is lost; default: the current one, when the iterator starts
 */
export async function * watchAgentDoc (page, { name, type = 'Map', path = [], decrypt = true, wait = 60000, fingerprint, signal } = {}) {
  fingerprint ??= (await agentDoc(page, { name, type, path, op: 'fingerprint' })).fingerprint
  while (!signal?.aborted) {
    const result = await agentDoc(page, { name, type, path, op: 'watch', fingerprint, decrypt, timeout: wait })
    fingerprint = result.fingerprint
    if (result.changed && !signal?.aborted) yield result.content
  }
}
