// @ts-check

/* global HTMLElement */
/* global CustomEvent */
/* global self */

/**
 * Constructor options
 @typedef {{
  namespace?: string
 }} options
*/

/**
 * Answer of `<namespace>get-count` and `<namespace>add`
 @typedef {{
  count: number,
  room: string
 }} CountEventDetail
*/

/**
 * Skeleton is the template of a DCN controller (skill dcn-new-controller): it counts `<namespace>add` events and answers
 * `<namespace>get-count` with the count and the room name. Copy it, rename it, replace the counting with your work.
 *
 * @export
 * @function Skeleton
 * @param {CustomElementConstructor} [ChosenHTMLElement = HTMLElement]
 * @return {CustomElementConstructor | *}
 */
export const Skeleton = (ChosenHTMLElement = HTMLElement) => class Skeleton extends ChosenHTMLElement {
  /**
   * @param {options} [options = {namespace=undefined}]
   * @param {*} args
   */
  constructor (options = { namespace: undefined }, ...args) {
    super(...args)

    // read in the getter: option wins over the attribute, the default comes last. No setAttribute in the constructor:
    // document.createElement throws NotSupportedError on it (DCN's own controllers only get away with it as upgraded markup)
    /** @type {string | undefined} */
    this.namespaceOption = options.namespace

    /** @type {number} */
    this.count = 0

    // listeners are arrow properties: the same function reference for addEventListener and removeEventListener
    this.addCountEventListener = async event => {
      this.count++
      this.respond(event, 'count', await this.getCountEventDetail())
    }

    this.getCountEventListener = async event => this.respond(event, 'count', await this.getCountEventDetail())

    /** @type {(any)=>void} */
    this.roomResolve = map => map
    /** @type {Promise<{ locationHref: string, room: Promise<string> & {done: boolean} }>} */
    this.roomPromise = new Promise(resolve => (this.roomResolve = resolve))
  }

  connectedCallback () {
    this.globalEventTarget.addEventListener(`${this.namespace}add`, this.addCountEventListener)
    this.globalEventTarget.addEventListener(`${this.namespace}get-count`, this.getCountEventListener)
    if (this.isConnected) this.connectedCallbackOnce()
  }

  connectedCallbackOnce () {
    // ask another controller (c-event-driven-yjs, an ancestor): the answer comes through resolve
    this.dispatchEvent(new CustomEvent('yjs-get-room', {
      detail: {
        resolve: this.roomResolve
      },
      bubbles: true,
      cancelable: true,
      composed: true
    }))
    // @ts-ignore
    this.connectedCallbackOnce = () => {}
  }

  disconnectedCallback () {
    this.globalEventTarget.removeEventListener(`${this.namespace}add`, this.addCountEventListener)
    this.globalEventTarget.removeEventListener(`${this.namespace}get-count`, this.getCountEventListener)
  }

  /**
   * @return {Promise<CountEventDetail>}
   */
  async getCountEventDetail () {
    return {
      count: this.count,
      room: await (await this.roomPromise).room
    }
  }

  /**
   * Resolve or dispatch: `detail.resolve` if the asker passed one, else the answer event `<namespace><name>`
   *
   * @param {any} event
   * @param {string} name
   * @param {any} detail
   * @return {void}
   */
  respond (event, name, detail) {
    if (event?.detail?.resolve) return event.detail.resolve(detail)
    this.dispatchEvent(new CustomEvent(`${this.namespace}${name}`, {
      detail,
      bubbles: true,
      cancelable: true,
      composed: true
    }))
  }

  get namespace () {
    return this.namespaceOption || this.getAttribute('namespace') || 'skeleton-'
  }

  get globalEventTarget () {
    // @ts-ignore
    return this._globalEventTarget || (this._globalEventTarget = self.Environment?.activeRoute || document.body)
  }
}
