/** Default blocked keywords (client enforces before encrypt; server also checks plaintext-side labels only). */
export const DEFAULT_KEYWORDS = [
  '赌博', '博彩', '色情', '毒品', '枪支', '炸弹',
  '诈骗', '洗钱', '裸聊', '约炮', '赌博网站',
  'fuck', 'shit', 'bitch', 'asshole', 'porn',
  'casino', 'cocaine', 'heroin', 'meth'
]

export function findBlockedKeyword(text, keywords = DEFAULT_KEYWORDS) {
  const raw = String(text || '')
  const lower = raw.toLowerCase()
  for (const kw of keywords) {
    const k = String(kw || '').trim()
    if (!k) continue
    if (/[a-z]/i.test(k)) {
      if (lower.includes(k.toLowerCase())) return k
    } else if (raw.includes(k)) {
      return k
    }
  }
  return null
}
