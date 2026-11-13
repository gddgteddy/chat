/**
 * Sticky login remembers a real client session. Peer-visible online/callable
 * is live sockets ∪ offline grace (extended while sticky so background FGS /
 * Electron can reconnect). Days-old lastLoginAt is never seeded into online.
 */

export function normalizeStickyMap(raw) {
  const out = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out
  for (const [id, at] of Object.entries(raw)) {
    const uid = String(id || '').trim()
    if (!uid) continue
    const n = Number(at)
    out[uid] = Number.isFinite(n) && n > 0 ? n : Date.now()
  }
  return out
}

export function stickyUserIds(map) {
  return Object.keys(map || {})
}

/**
 * True only for a real chat client login — not CLI/probe scripts that stamp
 * lastLoginAt while leaving publicKey as pending-*.
 */
export function isRealChatLogin(u) {
  if (!u?.id || (u.status || 'approved') !== 'approved' || u.isSuperAdmin) return false
  const pk = String(u.publicKey || '')
  if (!pk || pk.startsWith('pending-')) return false
  const devices = Array.isArray(u.devices) ? u.devices : []
  if (!devices.length) return !!u.lastLoginAt
  return devices.some((d) => {
    const platform = String(d?.platform || '').toLowerCase()
    const model = String(d?.model || '').toLowerCase()
    const ua = String(d?.userAgent || '').toLowerCase()
    if (platform === 'probe' || model === 'cli' || ua === 'cli' || ua === 'probe') return false
    return true
  })
}

export function markStickyLogin(map, userId, at = Date.now()) {
  const next = { ...(map || {}) }
  const id = String(userId || '').trim()
  if (!id) return next
  next[id] = Number(at) || Date.now()
  return next
}

export function clearStickyLogin(map, userId) {
  const next = { ...(map || {}) }
  const id = String(userId || '').trim()
  if (!id) return next
  delete next[id]
  return next
}

/**
 * Visible online / dialable peers = live sockets ∪ short grace only.
 * Sticky login alone must NOT appear online (prevents 郝勇正-style false green).
 */
export function mergeOnlineIds({ stickyIds = [], liveIds = [], graceIds = [] } = {}) {
  const ids = new Set()
  // stickyIds intentionally ignored for peer-visible online.
  void stickyIds
  for (const id of liveIds) if (id) ids.add(String(id))
  for (const id of graceIds) if (id) ids.add(String(id))
  return [...ids]
}

/**
 * Last socket closed: always enter grace / offline path.
 * Sticky no longer keeps peers green forever.
 */
export function presenceAfterLastSocketClose({ sticky = false } = {}) {
  void sticky
  return {
    announceOffline: true,
    announcePresence: true,
    live: false,
    online: false
  }
}

/** Call only if peer has a live socket or is inside the offline grace window. */
export function canAcceptCallOffer({ sticky = false, hasSocket = false, inGrace = false } = {}) {
  void sticky
  return !!(hasSocket || inGrace)
}

/**
 * Merge a call signaling message into a short-lived mailbox for a peer
 * whose sockets briefly dropped (WebView freeze / native reconnect gap).
 */
export function mergePendingCallMailbox(existing, payload, { now = Date.now(), maxIce = 48 } = {}) {
  const msg = payload && typeof payload === 'object' ? payload : null
  if (!msg?.type) return existing || null
  const type = String(msg.type)
  if (type === 'call-hangup' || type === 'call-reject') {
    return null
  }
  let box = existing && typeof existing === 'object'
    ? { ...existing, msgs: Array.isArray(existing.msgs) ? [...existing.msgs] : [] }
    : { msgs: [], at: now }
  if (type === 'call-offer') {
    box = { msgs: [msg], at: now }
    return box
  }
  if (!box.msgs.length) {
    return existing || null
  }
  box.msgs.push(msg)
  const offer = box.msgs[0]
  const rest = box.msgs.slice(1)
  const ice = rest.filter((m) => m?.type === 'call-ice').slice(-maxIce)
  const other = rest.filter((m) => m?.type !== 'call-ice')
  box.msgs = [offer, ...other, ...ice]
  box.at = now
  return box
}
