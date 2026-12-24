// v-webtorrent user actions (UI clicks in the file details) and their OPFS state (webtorrent-get-all-torrent-containers):
// pin, pause / resume, download link, trash + click to re-add, reload (pinned torrent resumed), message delete by the sender.
// usage: node files-actions.mjs [headed]
import crypto from 'node:crypto'
import { startAll, openUser, upload, file, randomBytes, viewState, sleep } from './infra.mjs'

const env = await startAll()
let failures = 0
const check = (label, ok, detail = '') => { if (!ok) failures++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`) }
const FIND = `self.__findView = (root, infoHash) => { for (const el of root.querySelectorAll('*')) { if (el.tagName === 'V-WEBTORRENT' && el.infoHash === infoHash && el.root?.querySelector) return el; if (el.shadowRoot) { const f = self.__findView(el.shadowRoot, infoHash); if (f) return f } } }`
const container = (user, infoHash) => user.page.evaluate(infoHash => new Promise(resolve => document.body.dispatchEvent(new CustomEvent('webtorrent-get-all-torrent-containers', {
  detail: { resolve: async all => resolve(((await all) || []).find(c => c.infoHash === infoHash) || null) }, bubbles: true, composed: true
}))).then(c => c && { pinned: c.pinned, paused: c.paused, deleted: c.deleted, added: c.added?.length, addedTimestamps: c.added?.map(a => a.timestamp), addedEntries: c.added?.map(a => `${a.timestamp}|room:${String(a.room).slice(0, 24)}|uid:${String(a.uid).slice(0, 8)}|href:${a.href ? 'yes' : 'no'}`), hasTorrentFile: !!c.torrentFile }), infoHash)
// click a control inside the view's shadow root (the details may be closed, so dispatch the click)
const act = (user, infoHash, selector, how = 'click') => user.page.evaluate(({ infoHash, selector, how, FIND }) => {
  (0, eval)(FIND) // eslint-disable-line no-eval
  const view = self.__findView(document, infoHash)
  const el = selector === ':host' ? view : view.root.querySelector(selector)
  if (how === 'uncheck' || how === 'check') { el.checked = how === 'check'; el.dispatchEvent(new Event('change')) } else el.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }))
  return !!el
}, { infoHash, selector, how, FIND })
const torrentState = (user, infoHash) => user.page.evaluate(({ infoHash, FIND }) => {
  (0, eval)(FIND) // eslint-disable-line no-eval
  const t = self.__findView(document, infoHash)?.torrent
  return t ? { paused: t.paused, done: t.done, destroyed: t.destroyed } : null
}, { infoHash, FIND })
const waitDone = async (user, infoHash, seconds = 45) => {
  let state = []
  for (let i = 0; i < seconds && !state.some(s => s.done); i++) { await sleep(1000); state = await viewState(user, infoHash) }
  return state
}
try {
  const room = `chat-files-${crypto.randomUUID()}`
  const alice = await openUser(env.browser, room, 'alice')
  const bob = await openUser(env.browser, room, 'bob')
  const message = await upload(alice, [file('act.bin', 'application/octet-stream', randomBytes(90 * 1024))], { text: 'actions' })
  const infoHash = new URL(message.trim().split(' ')[0]).searchParams.get('xt').replace('urn:btih:', '').toLowerCase()
  check('bob done', (await waitDone(bob, infoHash)).some(s => s.done))
  console.log('     bob OPFS after download:', JSON.stringify(await container(bob, infoHash)))

  // pin
  await act(bob, infoHash, '#pin-link')
  await sleep(1500)
  check('pin → OPFS pinned', (await container(bob, infoHash))?.pinned === true, JSON.stringify(await container(bob, infoHash)))
  // pause / resume
  await act(bob, infoHash, '#pause', 'uncheck')
  await sleep(1500)
  check('pause → torrent paused + OPFS paused', (await torrentState(bob, infoHash))?.paused === true && (await container(bob, infoHash))?.paused === true, JSON.stringify([await torrentState(bob, infoHash), await container(bob, infoHash)]))
  await act(bob, infoHash, '#pause', 'check')
  await sleep(1500)
  check('resume → not paused', (await torrentState(bob, infoHash))?.paused === false && (await container(bob, infoHash))?.paused === false)
  // download link
  const downloadPromise = bob.page.waitForEvent('download', { timeout: 10000 }).catch(() => null)
  await act(bob, infoHash, '#download-link')
  const download = await downloadPromise
  check('download link → a download', !!download, download ? download.suggestedFilename() : 'no download event')
  // reload: pinned torrent comes back pinned
  await bob.page.reload()
  await bob.page.waitForFunction(() => document.body.getAttribute('webtorrent-ready') === 'true', null, { timeout: 90000 })
  await sleep(4000)
  check('reload → still pinned, view done', (await container(bob, infoHash))?.pinned === true && (await waitDone(bob, infoHash, 30)).some(s => s.done))
  // trash (keeps a deleted marker), then click the view to add it again
  await act(bob, infoHash, '#trash-link')
  await sleep(3000)
  const afterTrash = await container(bob, infoHash)
  const trashState = await viewState(bob, infoHash)
  check('trash → OPFS deleted, view [deleted]', afterTrash?.deleted === true && trashState[0]?.attrs.includes('deleted'), JSON.stringify([afterTrash, trashState[0]?.attrs]))
  await act(bob, infoHash, ':host')
  check('click on deleted view → downloads again', (await waitDone(bob, infoHash, 40)).some(s => s.done))
  console.log('     bob OPFS after re-add:', JSON.stringify(await container(bob, infoHash)))
  // sender deletes the message (message dialog → close)
  const msg = alice.page.locator('m-chat chat-m-message', { hasText: 'actions' }).first()
  const messageTimestamp = await msg.getAttribute('timestamp')
  console.log('     deleted message timestamp:', messageTimestamp)
  await msg.locator('wct-icon-mdx#show-modal').first().dispatchEvent('click')
  await sleep(1000)
  await msg.locator('chat-m-message-dialog #delete').first().dispatchEvent('click')
  await sleep(300)
  await alice.page.keyboard.press('Escape')
  await sleep(6000)
  console.log('     after message delete: alice OPFS', JSON.stringify(await container(alice, infoHash)), 'bob OPFS', JSON.stringify(await container(bob, infoHash)))
  check('message delete → alice: torrent container removed', (await container(alice, infoHash)) === null || (await container(alice, infoHash))?.deleted === true)
  // pinned = do not delete (webtorrent 0b11ca0): a peer's message delete keeps bob's pinned container, only the message's added entry goes
  const bobAfter = await container(bob, infoHash)
  const messageMs = Number(String(messageTimestamp).replace(/\D/g, ''))
  check('message delete → bob: pinned container kept', bobAfter?.pinned === true && bobAfter?.deleted !== true, JSON.stringify(bobAfter))
  // webtorrent 1fc8704: handle-only adds (delete listeners) write no entry without a message context
  check('message delete → bob: no href-only added entry', !bobAfter?.addedEntries?.some(entry => entry.startsWith('undefined|room:undefined|uid:undefine')), JSON.stringify(bobAfter?.addedEntries))
  check('message delete → bob: the message\'s added entry removed', !bobAfter?.addedTimestamps?.some(ts => Number(String(ts).replace(/\D/g, '')) === messageMs), `message ${messageMs}, added ${JSON.stringify(bobAfter?.addedTimestamps)}`)
  // (the trash link on a pinned container is checked above: after the message delete bob's view is gone)
  check('no page errors', !alice.errors.length && !bob.errors.length, [...alice.errors, ...bob.errors].join(' | '))
} catch (error) {
  failures++
  console.log('FAIL exception', error.message.split('\n')[0])
} finally {
  await env.close()
}
console.log(failures ? `\n${failures} FAILED` : '\nall ok')
process.exit(failures ? 1 : 0)
