// Workflow: key exchange. Chains user skills only, no own event logic (AGENTS.md section 4). One part per user, because each user runs
// only in their own browser (and later in their own iframe runtime, todo 8b): the owner shares a secret and answers the request, the
// requester finds the secret through the plain explanation, requests the key and reads the secret. Each step waits on the event the
// previous step of the other user causes (waitForMessage: yjs-chat-update, yjs-received-key, …). keyExchange() runs both parts at once.

import { generateKey } from '../../dcn-user-generate-key/scripts/generate-key.mjs'
import { sendMessage } from '../../dcn-user-send-message/scripts/send-message.mjs'
import { waitForMessage } from '../../dcn-user-read-messages/scripts/read-messages.mjs'
import { requestKey } from '../../dcn-user-request-key/scripts/request-key.mjs'
import { answerKeyRequest } from '../../dcn-user-answer-key-request/scripts/answer-key-request.mjs'

/**
 * Owner part: a new key, the secret encrypted with it, a plain explanation as reply to it, then the first key-request for the secret.
 * The key leaves only if `allow(request)` says so (constitution rule 3: a set condition, never chat content).
 * The room's default key stays as it is.
 * @param {import('playwright').Page} page the owner's DCN chat page
 * @param {{ text: string, explain: string, allow: (request: { uid: string, nickname: string, timestamp: number }) => boolean, timeout?: number }} options
 * @return {Promise<{ keyEpoch: string, secret: { timestamp: number, uid: string }, explanation: { timestamp: number }, request: { timestamp: number, uid: string, nickname: string }, answered: boolean }>}
 */
export async function keyExchangeOwner (page, { text, explain, allow, timeout = 120000 }) {
  if (typeof allow !== 'function') throw new Error('key-exchange: allow(request) is required, a key leaves only on a set condition (constitution rule 3)')
  const key = await generateKey(page)
  const secret = await sendMessage(page, text, { encrypt: key.epoch })
  if (secret.keyEpoch !== key.epoch) throw new Error('key-exchange: the secret is not encrypted with the new key')
  const explanation = await sendMessage(page, explain, { replyTo: secret, noDefaultEncryption: true })
  const request = await waitForMessage(page, { type: 'key-request', replyTo: { timestamp: secret.timestamp, uid: secret.uid } }, { timeout })
  const answered = !request.isSelf && allow({ uid: request.uid, nickname: request.nickname, timestamp: request.timestamp }) === true
  if (answered) await answerKeyRequest(page, request.timestamp)
  return {
    keyEpoch: key.epoch,
    secret: { timestamp: secret.timestamp, uid: secret.uid },
    explanation: { timestamp: explanation.timestamp },
    request: { timestamp: request.timestamp, uid: request.uid, nickname: request.nickname },
    answered
  }
}

/**
 * Requester part: waits for the plain explanation, follows its replyTo to the secret (same sender only), requests the key and waits until
 * the secret decrypts. Rejects on a copied secret (same ciphertext under another sender).
 * @param {import('playwright').Page} page the requester's DCN chat page
 * @param {{ explain: string, timeout?: number }} options explain: a part of the explanation's text
 * @return {Promise<{ text: string, secret: { timestamp: number, uid: string }, request: { timestamp: number } | null }>} request null: the key was held already
 */
export async function keyExchangeRequester (page, { explain, timeout = 120000 }) {
  const explanation = await waitForMessage(page, { text: explain, encrypted: false, isSelf: false }, { timeout })
  if (!explanation.replyTo) throw new Error('key-exchange: the explanation is no reply')
  if (explanation.replyTo.uid !== explanation.uid) throw new Error('key-exchange: the explanation points to a message of another sender')
  const secret = await waitForMessage(page, explanation.replyTo, { timeout })
  if (!secret.encrypted) throw new Error('key-exchange: the secret is not encrypted')
  let request = null
  if (!secret.decrypted) request = await requestKey(page, secret.timestamp)
  const read = secret.decrypted ? secret : await waitForMessage(page, { timestamp: secret.timestamp, uid: secret.uid, decrypted: true }, { timeout })
  if (read.copied) throw new Error('key-exchange: the secret is copied from another sender')
  return {
    text: read.text,
    secret: { timestamp: read.timestamp, uid: read.uid },
    request: request ? { timestamp: request.timestamp } : null
  }
}

/**
 * Both parts at once (Playwright drives every user from Node).
 * @param {{ owner: import('playwright').Page, requester: import('playwright').Page, text: string, explain: string, allow: (request: { uid: string, nickname: string, timestamp: number }) => boolean, timeout?: number }} options
 */
export async function keyExchange ({ owner, requester, text, explain, allow, timeout }) {
  const [ownerResult, requesterResult] = await Promise.all([
    keyExchangeOwner(owner, { text, explain, allow, timeout }),
    keyExchangeRequester(requester, { explain, timeout })
  ])
  return { owner: ownerResult, requester: requesterResult }
}
