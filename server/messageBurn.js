/** Pure helpers for burn-after-read outbox updates (no I/O). */

export function latestReaderExpireAt(recipientReads = {}) {
  let latest = 0
  let latestIso = ''
  for (const row of Object.values(recipientReads || {})) {
    const iso = row?.expireAt
    if (!iso) continue
    const t = new Date(iso).getTime()
    if (!Number.isFinite(t)) continue
    if (t >= latest) {
      latest = t
      latestIso = String(iso)
    }
  }
  return latestIso || null
}

/** When every recipient id has a read, return sender expireAt; else null. */
export function senderExpireAtAfterReads(recipients = [], recipientReads = {}) {
  const ids = Array.isArray(recipients) ? recipients.map(String).filter(Boolean) : []
  if (!ids.length) return null
  const reads = recipientReads || {}
  for (const id of ids) {
    if (!reads[id]?.expireAt && !reads[id]?.readAt) return null
  }
  return latestReaderExpireAt(reads)
}
