/**
 * Track ringing calls and decide when to emit missed-call tips.
 * Missed = caller hung up before answer. Reject is not a missed call.
 */

export function callTrackKey(callId, a, b) {
  const id = String(callId || '').trim()
  if (id) return `id:${id}`
  const left = String(a || '')
  const right = String(b || '')
  return `pair:${[left, right].sort().join(':')}`
}

/** Start / refresh a ringing session from call-offer. */
export function trackCallOffer(map, { from, to, callId, at = Date.now() }) {
  if (!map || !from || !to) return null
  const key = callTrackKey(callId, from, to)
  map.set(key, {
    key,
    caller: String(from),
    callee: String(to),
    callId: callId ? String(callId).slice(0, 80) : null,
    answered: false,
    at
  })
  return key
}

/** Mark answered from call-answer (from = callee). */
export function trackCallAnswer(map, { from, to, callId }) {
  if (!map) return null
  const key = callTrackKey(callId, from, to)
  let row = map.get(key)
  if (!row && callId) {
    // Legacy / race: match open unanswered by pair
    for (const [k, v] of map.entries()) {
      if (v.answered) continue
      if (
        (v.caller === String(to) && v.callee === String(from))
        || (v.caller === String(from) && v.callee === String(to))
      ) {
        row = v
        map.delete(k)
        break
      }
    }
  }
  if (!row) return null
  row.answered = true
  map.set(row.key || key, row)
  return row.key || key
}

/**
 * @returns {{ missed: boolean, track: object|null, clearKey: string|null }}
 * missed only when caller hangs up before answer.
 */
export function resolveCallEnd(map, { type, from, to, callId }) {
  if (!map) return { missed: false, track: null, clearKey: null }
  const key = callTrackKey(callId, from, to)
  let row = map.get(key)
  if (!row && !callId) {
    for (const [k, v] of map.entries()) {
      if (v.answered) continue
      const pair = new Set([String(from), String(to)])
      if (pair.has(v.caller) && pair.has(v.callee)) {
        row = v
        break
      }
    }
  }
  if (!row) return { missed: false, track: null, clearKey: null }

  const clearKey = row.key || key
  if (row.answered) {
    map.delete(clearKey)
    return { missed: false, track: row, clearKey }
  }

  // Reject / callee hangup before answer → not "未接来电"
  if (type === 'call-reject' || String(from) === row.callee) {
    map.delete(clearKey)
    return { missed: false, track: row, clearKey }
  }

  // Caller hung up while still ringing
  if (type === 'call-hangup' && String(from) === row.caller) {
    map.delete(clearKey)
    return { missed: true, track: row, clearKey }
  }

  map.delete(clearKey)
  return { missed: false, track: row, clearKey }
}

export function missedCallLabel(role) {
  return role === 'caller' ? '通话未接通' : '未接来电'
}

/** Build plaintext system inbox rows (no ciphertext). */
export function buildMissedCallRows({ callerId, calleeId, callId, idFactory, at = new Date().toISOString() }) {
  const mk = (to, from, role) => ({
    id: idFactory(),
    from,
    to,
    kind: 'missed-call',
    role,
    callId: callId ? String(callId).slice(0, 80) : null,
    createdAt: at,
    burn: false,
    burnMinutes: 0,
    expireAt: null,
    ciphertext: null,
    nonce: null
  })
  return [
    mk(calleeId, callerId, 'callee'),
    mk(callerId, calleeId, 'caller')
  ]
}
