// Init script (page.addInitScript): records addEventListener / removeEventListener / dispatchEvent without changing them.
// self.__ev.phase = '<label>' marks the current step. Read with self.__evDump(), live listener counts with self.__evLive().
(() => {
  const origin = location.origin
  const proto = EventTarget.prototype
  const add = proto.addEventListener
  const remove = proto.removeEventListener
  const dispatch = proto.dispatchEvent
  const ids = new WeakMap()
  let nextId = 1
  const idOf = object => {
    if (!ids.has(object)) ids.set(object, nextId++)
    return ids.get(object)
  }
  const ev = self.__ev = { phase: 'boot', adds: new Map(), removes: new Map(), dispatches: new Map(), live: new Map() }

  // repo-relative files of the call stack, without this script and duplicates
  const files = () => {
    const out = []
    for (const line of (new Error().stack || '').split('\n').slice(3)) {
      const match = line.match(/\((https?:\/\/[^)]+?)(?::\d+){2}\)|at (https?:\/\/\S+?)(?::\d+){2}$/)
      if (!match) continue
      let url = match[1] || match[2]
      if (!url.startsWith(origin)) continue
      url = url.slice(origin.length + 1).replace(/\?.*$/, '')
      const lineNo = (line.match(/:(\d+):\d+\)?$/) || [])[1]
      if (!out.some(entry => entry.startsWith(`${url}:`))) out.push(`${url}:${lineNo}`)
      if (out.length >= 6) break
    }
    return out
  }
  const describe = target => {
    if (target === self) return { kind: 'window' }
    if (target === document) return { kind: 'document' }
    if (target === document.body) return { kind: 'body' }
    if (target instanceof Element) {
      const tag = target.tagName.toLowerCase()
      const root = target.getRootNode()
      const host = root instanceof ShadowRoot ? root.host.tagName.toLowerCase() : root === document ? 'document' : 'detached'
      const kind = /^p-/.test(tag) ? 'page' : 'element'
      return { kind, tag, id: target.id || undefined, host }
    }
    if (target instanceof ShadowRoot) return { kind: 'shadow', host: target.host.tagName.toLowerCase() }
    return { kind: 'other', tag: target?.constructor?.name || typeof target }
  }
  const bump = (map, entry) => {
    const key = JSON.stringify(entry)
    map.set(key, (map.get(key) || 0) + 1)
  }
  const capture = options => typeof options === 'boolean' ? options : !!options?.capture

  proto.addEventListener = function (type, listener, options) {
    try {
      if (listener) {
        const target = describe(this)
        bump(ev.adds, { phase: ev.phase, type, target, passive: typeof options === 'object' ? options.passive : undefined, files: files() })
        if (target.kind !== 'other' || /Window|Document/.test(target.tag)) {
          const key = `${idOf(this)}|${type}|${capture(options)}`
          if (!ev.live.has(key)) ev.live.set(key, { target, type, listeners: new Set() })
          ev.live.get(key).listeners.add(idOf(listener))
        }
      }
    } catch (error) {}
    return add.call(this, type, listener, options)
  }
  proto.removeEventListener = function (type, listener, options) {
    try {
      if (listener) {
        bump(ev.removes, { phase: ev.phase, type, target: describe(this), files: files() })
        ev.live.get(`${idOf(this)}|${type}|${capture(options)}`)?.listeners.delete(idOf(listener))
      }
    } catch (error) {}
    return remove.call(this, type, listener, options)
  }
  proto.dispatchEvent = function (event) {
    try {
      bump(ev.dispatches, { phase: ev.phase, type: event.type, ctor: event.constructor.name, bubbles: event.bubbles, composed: event.composed, target: describe(this), files: files() })
    } catch (error) {}
    return dispatch.call(this, event)
  }
  const list = map => Array.from(map, ([key, count]) => ({ ...JSON.parse(key), count }))
  self.__evDump = () => ({ adds: list(ev.adds), removes: list(ev.removes), dispatches: list(ev.dispatches) })
  // live listeners on window / document / body / pages (the targets that outlive a route change)
  self.__evLive = () => Array.from(ev.live.values())
    .filter(entry => ['window', 'document', 'body', 'page'].includes(entry.target.kind) && entry.listeners.size)
    .map(entry => ({ target: entry.target.tag || entry.target.kind, type: entry.type, n: entry.listeners.size }))
})()
