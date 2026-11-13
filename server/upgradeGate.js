/** Keep in step with chat/web/src/appUpdate.js LATEST_APK.build. */
export const MIN_APP_BUILD = 13

/** Installed Android package whose reported build is below 1.12. Unknown builds are left alone. */
export function webViewNeedsUpgrade(ua, build) {
  if (!/;\s*wv\)/i.test(String(ua || ''))) return false
  const n = Number(build)
  if (!Number.isFinite(n) || n <= 0) return false
  return n < MIN_APP_BUILD
}
