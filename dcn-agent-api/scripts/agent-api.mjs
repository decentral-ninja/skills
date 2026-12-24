// Agent skill: a nested Yjs type (Y.Map, Y.Array, Y.Text) inside an agent's own type `agent-<name>` (dcn-agent-doc), for structured
// shared data (one Map per task, a log Array per agent …). Makes the type with `yjs-api` { command: 'Map' | 'Array' | 'Text', resolve }
// (yjs EventDrivenYjs.js:371: `new Y[command]()`), then sets it into a key of a parent Map or pushes it into a parent Array. The parent is
// reached with `yjs-doc` (getMap / getArray, EventDrivenYjs.js:328) plus `path`. Read and write it afterwards with dcn-agent-doc and `path`.
// Constitution (AGENTS.md: MUST rules): c-chat and c-users are sacred. So: only below `agent-` names, only the three type commands
// (`yjs-api` would construct any Y class, e.g. a Y.Doc: whitelist), no doc-wide command. Nested data is plain (untrusted) like any CRDT
// data; encrypt the values with dcn-agent-doc.

/**
 * Runs inside DCN (page context, no imports).
 * @param {HTMLElement} node a view below c-event-driven-yjs (chat-a-input)
 * @param {{ name: string, type?: 'Map'|'Array', path?: (string|number)[], create: 'Map'|'Array'|'Text', key?: string, replace?: boolean, timeout?: number }} options
 *   name: `agent-…`; type: of the top type (default Map); path: down to the parent (a Map or Array);
 *   create: the new type; key: where in a parent Map (a parent Array gets it pushed);
 *   replace: overwrite a key holding something else (default: throw); the same type already there is kept (created: false)
 * @return {Promise<{ created: boolean, path: (string|number)[], kind: string }>} path: of the new type, for dcn-agent-doc
 */
export function agentApiInDcn (node, { name, type = 'Map', path = [], create, key, replace = false, timeout = 30000 }) {
  const ask = (eventName, detail = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`agent-api: no answer to ${eventName} within ${timeout} ms`)), timeout)
    node.dispatchEvent(new CustomEvent(eventName, {
      detail: { ...detail, resolve: result => { clearTimeout(timer); resolve(result) } },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  })
  // the guard (constitution): own types only, never the sacred ones; only plain shared types
  if (typeof name !== 'string' || !/^agent-[\w-]+$/.test(name)) return Promise.reject(new Error('agent-api: name must be agent-<name> (c-chat and c-users are sacred)'))
  const command = { Map: 'getMap', Array: 'getArray' }[type]
  if (!command) return Promise.reject(new Error('agent-api: type (the top type) is Map or Array'))
  if (!['Map', 'Array', 'Text'].includes(create)) return Promise.reject(new Error('agent-api: create is Map, Array or Text'))
  const isYType = item => !!(item && typeof item === 'object' && typeof item.observeDeep === 'function')
  // Y.Array has push, Y.Map has set, Y.Text only insert
  const kind = target => typeof target?.push === 'function' ? 'Array' : typeof target?.set === 'function' ? 'Map' : typeof target?.insert === 'function' ? 'Text' : null
  return ask('yjs-doc', { command, arguments: [name] }).then(async ({ type: top }) => {
    let parent = top
    for (const step of path) {
      parent = typeof parent?.get === 'function' ? parent.get(step) : undefined
      if (!isYType(parent)) throw new Error(`agent-api: path ${JSON.stringify(path)} is no nested type`)
    }
    const at = kind(parent)
    if (at === 'Map') {
      if (typeof key !== 'string' || !key) throw new Error('agent-api: a parent Map needs a key')
      const there = parent.get(key)
      if (there !== undefined) {
        if (isYType(there) && kind(there) === create) return { created: false, path: [...path, key], kind: create }
        if (!replace) throw new Error(`agent-api: key ${key} holds something else (replace: true to overwrite)`)
      }
    } else if (at !== 'Array') throw new Error(`agent-api: the parent is a ${at}, not a Map or Array`)
    const { type: nested } = await ask('yjs-api', { command: create })
    if (kind(nested) !== create) throw new Error(`agent-api: yjs-api made no ${create}`)
    if (at === 'Map') {
      parent.set(key, nested)
      return { created: true, path: [...path, key], kind: create }
    }
    parent.push([nested])
    return { created: true, path: [...path, parent.length - 1], kind: create }
  })
}

/**
 * Playwright runtime.
 * @param {import('playwright').Page} page
 * @param {Parameters<typeof agentApiInDcn>[1]} options
 */
export function agentApi (page, options) {
  return page.locator('chat-a-input').evaluate(agentApiInDcn, options)
}
