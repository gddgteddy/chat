const CACHE = 'cas-chat-v13'

self.addEventListener('install', (e) => {
  e.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api') || url.pathname.startsWith('/ws')) return
  const documentLike = e.request.mode === 'navigate'
    || url.pathname === '/'
    || url.pathname === '/sw.js'
    || url.pathname.endsWith('.html')
  // Never keep the app shell. An old cached page cannot show a newly required upgrade.
  e.respondWith(
    fetch(e.request, { cache: 'no-store' })
      .then((res) => {
        if (!documentLike && res && res.ok && e.request.method === 'GET') {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {})
        }
        return res
      })
      .catch(() => (documentLike ? Promise.reject(new Error('offline')) : caches.match(e.request)))
  )
})
