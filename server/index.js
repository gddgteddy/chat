import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { nanoid } from 'nanoid'
import { WebSocketServer } from 'ws'
import {
  addBlock,
  canCommunicate,
  createGroup,
  createReport,
  createUser,
  createUsersFromNames,
  deleteGroup,
  deleteMessage,
  deleteUser,
  ensureSuperAdmin,
  enqueueMessage,
  findOutboxByGroupMsg,
  getAdminStats,
  getGroupById,
  getGroupsForUser,
  getKeywords,
  getMessage,
  getUserById,
  getUserByUsername,
  groupMemberIds,
  isBlockedEither,
  isGroupMember,
  listBlocksForUser,
  listCallsAdmin,
  listConversationsAdmin,
  listEligibleUsers,
  listGroupMembersForMember,
  listGroupsAdmin,
  listInbox,
  listMessageMetaAdmin,
  listMyGroups,
  listReportsAdmin,
  listUngroupedUsers,
  listUsersAdmin,
  listUsersPublic,
  patchMessage,
  removeBlock,
  splitAccountNames,
  listVisibleUserIds,
  logCallEvent,
  logMessageMeta,
  recordLoginDevice,
  registerPendingGroupDelivery,
  clearPendingGroupDelivery,
  takePendingGroupDeliveryWatchers,
  isPlaceholderPublicKey,
  setKeywords,
  setUserStatus,
  updateReport,
  updateUserAdmin,
  updateGroup,
  updateDisplayName,
  updatePublicKey,
  changePassword,
  verifySuperAdminPassword
} from './store.js'
import { findBlockedKeyword } from './keywords.js'
import { webViewNeedsUpgrade } from './upgradeGate.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 8787)
const JWT_SECRET = process.env.JWT_SECRET || 'cas-chat-dev-secret-change-me'
const WEB_DIR = process.env.CAS_CHAT_WEB || path.join(__dirname, 'public')
const ADMIN_USER = process.env.ADMIN_USER || 'admin'
const ADMIN_PASS = process.env.ADMIN_PASS || '123456'
const TURN_HOST = process.env.TURN_HOST || ''
const TURN_USER = process.env.TURN_USER || ''
const TURN_PASS = process.env.TURN_PASS || ''

ensureSuperAdmin()

/**
 * ICE servers for WebRTC across CN major cities ↔ overseas.
 * Force relay when TURN is configured (avoids half-open host/srflx).
 * One TURN URL only. TCP 3478 works CN↔overseas. Extra URLs (UDP, TURNS)
 * make the phone refresh the wrong relay permission at 4 minutes; consent
 * pings then fail while voice is still flowing, and the phone marks the
 * call failed. Do not put TURNS on :443 — that port must stay HTTPS/WSS.
 */
function buildIceServers() {
  if (TURN_HOST && TURN_USER && TURN_PASS) {
    const host = TURN_HOST.replace(/^https?:\/\//, '').replace(/:\d+$/, '')
    const urls = [`turn:${host}:3478?transport=tcp`]
    return [{
      urls,
      username: TURN_USER,
      credential: TURN_PASS
    }]
  }
  return [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
}

function iceTransportPolicy() {
  return (TURN_HOST && TURN_USER && TURN_PASS) ? 'relay' : 'all'
}

const app = express()
app.use(express.json({ limit: '256kb' }))

function auth(req, res, next) {
  const h = req.headers.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : null
  if (!token) return res.status(401).json({ error: '未登录' })
  try {
    const payload = jwt.verify(token, JWT_SECRET)
    if (payload.role === 'admin') {
      return res.status(403).json({ error: '管理员令牌不可用于聊天接口' })
    }
    const u = getUserById(payload.id)
    if (!u || (u.status || 'approved') !== 'approved') {
      return res.status(403).json({ error: '账号未通过审核', status: u?.status || 'pending' })
    }
    req.user = payload
    next()
  } catch {
    return res.status(401).json({ error: '登录已失效' })
  }
}

function adminAuth(req, res, next) {
  const h = req.headers.authorization || ''
  const token = h.startsWith('Bearer ') ? h.slice(7) : null
  if (!token) return res.status(401).json({ error: '未登录' })
  try {
    const payload = jwt.verify(token, JWT_SECRET)
    if (payload.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
    req.admin = payload
    next()
  } catch {
    return res.status(401).json({ error: '登录已失效' })
  }
}

function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    publicKey: u.publicKey
  }
}

function meView(u) {
  const memberships = u.isSuperAdmin ? [] : getGroupsForUser(u.id)
  const roleMap = { leader: '组长', deputy: '副组长', member: '组员' }
  return {
    ...publicUser(u),
    isSuperAdmin: !!u.isSuperAdmin,
    groups: u.isSuperAdmin
      ? [{ id: 'super', name: '超级管理员', role: 'super', roleLabel: '超管' }]
      : memberships.map((m) => ({
        id: m.group.id,
        name: m.group.name,
        role: m.role,
        roleLabel: roleMap[m.role] || m.role
      }))
  }
}

app.get('/api/health', (_req, res) => {
  const turnOn = !!(TURN_HOST && TURN_USER && TURN_PASS)
  res.json({
    ok: true,
    service: 'cas-chat',
    burnAfterRead: true,
    e2e: true,
    turn: turnOn,
    iceTransportPolicy: turnOn ? 'relay' : 'all',
    turnUrls: turnOn
      ? ['turn:3478/tcp']
      : []
  })
})

/** ICE servers for WebRTC (auth required — includes TURN credentials when configured). */
app.get('/api/ice', auth, (_req, res) => {
  res.json({
    iceServers: buildIceServers(),
    iceTransportPolicy: iceTransportPolicy()
  })
})

app.get('/api/keywords', (_req, res) => {
  res.json({ keywords: getKeywords() })
})

app.put('/api/keywords', auth, (req, res) => {
  const list = req.body?.keywords
  if (!Array.isArray(list)) return res.status(400).json({ error: 'keywords 必须是数组' })
  res.json({ keywords: setKeywords(list) })
})

app.get('/api/blocks', auth, (req, res) => {
  res.json({ blocks: listBlocksForUser(req.user.id) })
})

app.post('/api/blocks', auth, (req, res) => {
  try {
    const blockedId = String(req.body?.userId || req.body?.blockedId || '')
    if (!blockedId) return res.status(400).json({ error: '缺少 userId' })
    const blocks = addBlock(req.user.id, blockedId)
    res.json({ ok: true, blocks })
  } catch (e) {
    res.status(400).json({ error: e.message || '拉黑失败' })
  }
})

app.delete('/api/blocks/:userId', auth, (req, res) => {
  try {
    const blocks = removeBlock(req.user.id, String(req.params.userId || ''))
    res.json({ ok: true, blocks })
  } catch (e) {
    res.status(400).json({ error: e.message || '取消拉黑失败' })
  }
})

app.post('/api/reports', auth, (req, res) => {
  try {
    const reportedUserId = String(req.body?.reportedUserId || req.body?.userId || '')
    if (!reportedUserId) return res.status(400).json({ error: '缺少 reportedUserId' })
    const report = createReport({
      reporterId: req.user.id,
      reportedUserId,
      messageId: req.body?.messageId || null,
      reason: req.body?.reason || 'other',
      note: req.body?.note || ''
    })
    res.json({ ok: true, report })
  } catch (e) {
    res.status(400).json({ error: e.message || '举报失败' })
  }
})

app.get('/api/admin/reports', adminAuth, (req, res) => {
  const status = req.query.status ? String(req.query.status) : null
  const limit = Number(req.query.limit) || 200
  res.json({ reports: listReportsAdmin({ status, limit }) })
})

app.patch('/api/admin/reports/:id', adminAuth, (req, res) => {
  try {
    const status = String(req.body?.status || '')
    const rejectUser = !!req.body?.rejectUser
    const action = req.body?.action || null
    const result = updateReport(req.params.id, {
      status,
      action,
      resolvedBy: req.admin.username || 'admin',
      rejectUser
    })
    if (rejectUser && result.user?.id) {
      kickUser(result.user.id, 'rejected')
    }
    res.json(result)
  } catch (e) {
    res.status(400).json({ error: e.message || '处理失败' })
  }
})

function normalizeDevice(raw, req) {
  const uaHeader = String(req.headers['user-agent'] || '').slice(0, 400)
  const d = raw && typeof raw === 'object' ? raw : {}
  return {
    model: String(d.model || '').slice(0, 120),
    platform: String(d.platform || '').slice(0, 64),
    userAgent: String(d.userAgent || uaHeader || '').slice(0, 400)
  }
}

app.post('/api/register', (_req, res) => {
  res.status(403).json({ error: '已关闭自主注册，请联系管理员开通账号' })
})

const CHAT_TOKEN_TTL = process.env.CHAT_TOKEN_TTL || '3650d' // ~10 years — stay signed in
const ADMIN_TOKEN_TTL = process.env.ADMIN_TOKEN_TTL || '3650d'

app.post('/api/login', async (req, res) => {
  const { username, password, device } = req.body || {}
  const user = getUserByUsername(username)
  if (!user) return res.status(401).json({ error: '用户名或密码错误' })
  const ok = await bcrypt.compare(String(password || ''), user.passwordHash)
  if (!ok) return res.status(401).json({ error: '用户名或密码错误' })
  const status = user.status || 'approved'
  if (status === 'pending') {
    return res.status(403).json({ error: '账号审核中，通过后即可登录', status })
  }
  if (status === 'rejected') {
    return res.status(403).json({ error: '账号已被拒绝，无法登录', status })
  }
  if (webViewNeedsUpgrade(device?.userAgent || req.headers['user-agent'], device?.appBuild)) {
    return res.status(403).json({ error: '当前版本过低，必须升级后再登录' })
  }
  recordLoginDevice(user.id, normalizeDevice(device, req))
  const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: CHAT_TOKEN_TTL })
  res.json({ token, user: publicUser(getUserById(user.id) || user) })
})

app.post('/api/admin/login', async (req, res) => {
  const { username, password } = req.body || {}
  // Prefer chat super-admin account (admin / 123456)
  const superUser = await verifySuperAdminPassword(username, password)
  if (superUser) {
    const token = jwt.sign(
      { role: 'admin', username: superUser.username, id: superUser.id },
      JWT_SECRET,
      { expiresIn: ADMIN_TOKEN_TTL }
    )
    return res.json({ token, admin: { username: superUser.username, id: superUser.id } })
  }
  // Env fallback (defaults also admin / 123456)
  if (String(username) === ADMIN_USER && String(password) === ADMIN_PASS) {
    const token = jwt.sign({ role: 'admin', username: ADMIN_USER }, JWT_SECRET, { expiresIn: ADMIN_TOKEN_TTL })
    return res.json({ token, admin: { username: ADMIN_USER } })
  }
  return res.status(401).json({ error: '管理员账号或密码错误' })
})

app.get('/api/admin/stats', adminAuth, (_req, res) => {
  res.json({ stats: getAdminStats() })
})

app.get('/api/admin/users', adminAuth, (_req, res) => {
  res.json({ users: listUsersAdmin() })
})

/** Admin creates chat accounts (public self-register disabled). */
app.post('/api/admin/users', adminAuth, async (req, res) => {
  try {
    const { username, password, displayName } = req.body || {}
    if (!username || !password) {
      return res.status(400).json({ error: '需要用户名与密码' })
    }
    if (String(username).length < 2 || String(username).length > 32) {
      return res.status(400).json({ error: '用户名长度 2–32' })
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: '密码至少 6 位' })
    }
    const hit = findBlockedKeyword(username, getKeywords())
      || findBlockedKeyword(displayName || '', getKeywords())
    if (hit) return res.status(400).json({ error: `含敏感词：${hit}` })

    const passwordHash = await bcrypt.hash(String(password), 10)
    const user = createUser({
      id: nanoid(12),
      username: String(username),
      displayName: displayName || username,
      passwordHash,
      publicKey: `pending-${nanoid(16)}`,
      status: 'approved'
    })
    const view = listUsersAdmin().find((u) => u.id === user.id)
    res.json({ user: view })
  } catch (e) {
    res.status(400).json({ error: e.message || '创建失败' })
  }
})

/** Batch-create accounts from names. Password is always the shared default. */
app.post('/api/admin/users/batch', adminAuth, async (req, res) => {
  try {
    const body = req.body || {}
    const list = Array.isArray(body.names) ? body.names : splitAccountNames(body.text)
    const summary = await createUsersFromNames(list, {
      isBlocked: (name) => findBlockedKeyword(name, getKeywords())
    })
    res.json(summary)
  } catch (e) {
    res.status(400).json({ error: e.message || '创建失败' })
  }
})

app.patch('/api/admin/users/:id', adminAuth, async (req, res) => {
  try {
    const { username, displayName, password } = req.body || {}
    const hit = findBlockedKeyword(username || '', getKeywords())
      || findBlockedKeyword(displayName || '', getKeywords())
    if (hit) return res.status(400).json({ error: `含敏感词：${hit}` })
    const { user, passwordChanged } = await updateUserAdmin(req.params.id, {
      username,
      displayName,
      password
    })
    if (passwordChanged) kickUser(req.params.id, 'password-reset')
    res.json({ user })
  } catch (e) {
    res.status(400).json({ error: e.message || '保存失败' })
  }
})

app.post('/api/admin/users/:id/approve', adminAuth, (req, res) => {
  try {
    const user = setUserStatus(req.params.id, 'approved', req.admin.username)
    res.json({ user })
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

app.post('/api/admin/users/:id/reject', adminAuth, (req, res) => {
  try {
    const user = setUserStatus(req.params.id, 'rejected', req.admin.username)
    kickUser(req.params.id, 'rejected')
    res.json({ user })
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

app.post('/api/admin/users/:id/delete', adminAuth, (req, res) => {
  try {
    const id = req.params.id
    const result = deleteUser(id)
    kickUser(id, 'deleted')
    res.json(result)
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

app.get('/api/admin/groups', adminAuth, (_req, res) => {
  res.json({
    groups: listGroupsAdmin(),
    ungrouped: listUngroupedUsers(),
    eligible: listEligibleUsers()
  })
})

app.post('/api/admin/groups', adminAuth, (req, res) => {
  try {
    const { name, leaderId, deputyIds, memberIds } = req.body || {}
    const group = createGroup({ id: nanoid(10), name, leaderId, deputyIds, memberIds })
    res.json({
      group,
      ungrouped: listUngroupedUsers(),
      eligible: listEligibleUsers()
    })
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

app.patch('/api/admin/groups/:id', adminAuth, (req, res) => {
  try {
    const group = updateGroup(req.params.id, req.body || {})
    res.json({
      group,
      ungrouped: listUngroupedUsers(),
      eligible: listEligibleUsers()
    })
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

app.delete('/api/admin/groups/:id', adminAuth, (req, res) => {
  try {
    res.json(deleteGroup(req.params.id))
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

app.get('/api/admin/conversations', adminAuth, (req, res) => {
  const from = req.query.from ? String(req.query.from) : undefined
  const to = req.query.to ? String(req.query.to) : undefined
  const limit = req.query.limit ? Number(req.query.limit) : 500
  res.json(listConversationsAdmin({ from, to, limit }))
})

app.get('/api/admin/messages', adminAuth, (_req, res) => {
  // Metadata only — no content
  res.json({ messages: listMessageMetaAdmin(300) })
})

app.get('/api/admin/calls', adminAuth, (req, res) => {
  const from = req.query.from ? String(req.query.from) : undefined
  const to = req.query.to ? String(req.query.to) : undefined
  const limit = req.query.limit ? Number(req.query.limit) : 500
  const data = listCallsAdmin({ from, to, limit })
  res.json(data)
})

app.get('/api/me', auth, (req, res) => {
  const user = getUserById(req.user.id)
  if (!user) return res.status(404).json({ error: '用户不存在' })
  res.json({ user: meView(user) })
})

app.put('/api/me/profile', auth, (req, res) => {
  try {
    const displayName = String(req.body?.displayName || '').trim()
    const hit = findBlockedKeyword(displayName, getKeywords())
    if (hit) return res.status(400).json({ error: `含敏感词：${hit}` })
    const user = updateDisplayName(req.user.id, displayName)
    res.json({ user: meView(user) })
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

app.put('/api/me/password', auth, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body || {}
    await changePassword(req.user.id, oldPassword, newPassword)
    res.json({ ok: true })
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

app.put('/api/me/public-key', auth, (req, res) => {
  try {
    const { user, keyBecameReady } = updatePublicKey(req.user.id, String(req.body?.publicKey || ''))
    if (keyBecameReady) {
      const { fromIds } = takePendingGroupDeliveryWatchers(user.id)
      const payload = {
        type: 'peer-key-ready',
        userId: user.id,
        publicKey: user.publicKey,
        username: user.username,
        displayName: user.displayName
      }
      for (const fromId of fromIds) {
        broadcast(fromId, payload)
      }
    }
    res.json({ user: meView(user) })
  } catch (e) {
    res.status(400).json({ error: e.message })
  }
})

app.get('/api/users', auth, (req, res) => {
  const visible = listVisibleUserIds(req.user.id)
  const memberships = getGroupsForUser(req.user.id)
  const users = listUsersPublic().filter((u) => u.id !== req.user.id && visible.has(u.id))
  const groups = memberships.map((m) => ({
    id: m.group.id,
    name: m.group.name,
    role: m.role
  }))
  res.json({
    users,
    groups,
    // compat: first group
    group: groups[0] || null
  })
})

/** Extra 群聊 entry — membership only; does not widen 1:1 contacts. */
app.get('/api/groups', auth, (req, res) => {
  res.json({ groups: listMyGroups(req.user.id) })
})

app.get('/api/groups/:id/members', auth, (req, res) => {
  try {
    const members = listGroupMembersForMember(req.params.id, req.user.id)
    const group = getGroupById(req.params.id)
    res.json({
      group: group ? { id: group.id, name: group.name } : null,
      members
    })
  } catch (e) {
    res.status(403).json({ error: e.message || '无权查看该组' })
  }
})

app.get('/api/inbox', auth, (req, res) => {
  // Ciphertext only; client decrypts. Skip sender outbox copies.
  const messages = listInbox(req.user.id)
    .filter((m) => !m.outbox && m.to === req.user.id)
    .map((m) => ({
      id: m.id,
      from: m.from,
      to: m.to,
      groupId: m.groupId || null,
      groupMsgId: m.groupMsgId || null,
      v: m.v || 1,
      ciphertext: m.ciphertext,
      nonce: m.nonce,
      ephemPublicKey: m.ephemPublicKey,
      sessionId: m.sessionId || null,
      msgIndex: m.msgIndex ?? null,
      sessionInit: m.sessionInit || null,
      burn: true,
      burnMinutes: m.burnMinutes || 5,
      expireAt: m.expireAt || null,
      createdAt: m.createdAt,
      kind: m.kind || 'text'
    }))
  res.json({ messages })
})

function applyRecipientBurn(msg, readerId) {
  const isRecipient = msg.to === readerId && !msg.outbox
  const burnMinutes = msg.burnMinutes || 5
  const readAt = new Date()
  const expireAt = new Date(readAt.getTime() + burnMinutes * 60 * 1000).toISOString()
  deleteMessage(readerId, msg.id)
  if (msg.groupId && msg.groupMsgId) {
    // Fan-out: keep sender outbox; mark this reader only.
    if (isRecipient) {
      const outbox = findOutboxByGroupMsg(msg.from, msg.groupMsgId)
      if (outbox) {
        const recipientReads = {
          ...(outbox.recipientReads || {}),
          [readerId]: { readAt: readAt.toISOString(), expireAt }
        }
        patchMessage(msg.from, outbox.id, { recipientReads })
      }
      broadcast(msg.from, {
        type: 'burned',
        id: msg.id,
        groupId: msg.groupId,
        groupMsgId: msg.groupMsgId,
        by: readerId,
        readAt: readAt.toISOString(),
        expireAt,
        burnMinutes
      })
    }
  } else {
    deleteMessage(msg.from, msg.id)
    if (isRecipient) {
      broadcast(msg.from, {
        type: 'burned',
        id: msg.id,
        by: readerId,
        readAt: readAt.toISOString(),
        expireAt,
        burnMinutes
      })
    }
  }
  return { isRecipient, expireAt, burnMinutes }
}

app.post('/api/messages/:id/burn', auth, (req, res) => {
  const msg = getMessage(req.user.id, req.params.id)
  if (!msg) return res.status(404).json({ error: '消息不存在或已焚毁' })
  const { isRecipient, expireAt } = applyRecipientBurn(msg, req.user.id)
  res.json({ ok: true, expireAt: isRecipient ? expireAt : null })
})

// Drop ciphertext that can no longer be opened (peer key changed).
// Do not tell the sender it was read.
app.post('/api/messages/:id/discard', auth, (req, res) => {
  const msg = getMessage(req.user.id, req.params.id)
  if (!msg) return res.json({ ok: true, missing: true })
  if (msg.to !== req.user.id || msg.outbox) {
    return res.status(403).json({ error: '只能丢弃收到的消息' })
  }
  deleteMessage(req.user.id, msg.id)
  deleteMessage(msg.from, msg.id)
  broadcast(msg.from, { type: 'discarded', id: msg.id })
  res.json({ ok: true })
})

/** HTML entry must not stick in WebView/APK cache after deploys. */
function noStoreHtml(res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate')
  res.setHeader('Pragma', 'no-cache')
}

app.use((req, res, next) => {
  const p = req.path || ''
  if (
    p === '/' ||
    p.endsWith('.html') ||
    p === '/admin' ||
    p === '/admin/' ||
    p === '/privacy' ||
    p === '/terms' ||
    p === '/sw.js'
  ) {
    noStoreHtml(res)
  } else if (p.startsWith('/assets/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  }
  next()
})

function sendLegalPage(res, file) {
  noStoreHtml(res)
  res.sendFile(path.join(WEB_DIR, file), (err) => {
    if (err) res.status(404).send('Page missing')
  })
}

app.get(['/privacy', '/privacy/'], (_req, res) => sendLegalPage(res, 'privacy.html'))
app.get(['/terms', '/terms/'], (_req, res) => sendLegalPage(res, 'terms.html'))

app.use(express.static(WEB_DIR, { fallthrough: true, etag: true, lastModified: true }))
app.get(['/admin', '/admin/'], (req, res) => {
  noStoreHtml(res)
  res.sendFile(path.join(WEB_DIR, 'admin.html'), (err) => {
    if (err) res.status(404).send('Admin page missing. Run npm run build.')
  })
})
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/ws')) return next()
  noStoreHtml(res)
  res.sendFile(path.join(WEB_DIR, 'index.html'), (err) => {
    if (err) res.status(404).send('We Chat not built. Run npm run build.')
  })
})

const server = http.createServer(app)
const wss = new WebSocketServer({ server, path: '/ws' })
const sockets = new Map() // userId -> Set<ws>
/** Phone OS freezes/kills the WebView socket when switching apps. Delay
 *  "offline" so brief backgrounding does not flap presence for peers. */
const PRESENCE_OFFLINE_GRACE_MS = Math.max(
  15_000,
  Number(process.env.PRESENCE_OFFLINE_GRACE_MS || 120_000) || 120_000
)
const presenceGrace = new Map() // userId -> Timeout

function clearPresenceGrace(userId) {
  const t = presenceGrace.get(userId)
  if (!t) return
  clearTimeout(t)
  presenceGrace.delete(userId)
}

function announceOffline(userId) {
  for (const peer of sockets.keys()) {
    if (peer !== userId && canCommunicate(userId, peer)) {
      broadcast(peer, { type: 'presence', userId, online: false })
    }
  }
}

function schedulePresenceOffline(userId) {
  if (sockets.has(userId)) return
  if (presenceGrace.has(userId)) return
  presenceGrace.set(
    userId,
    setTimeout(() => {
      presenceGrace.delete(userId)
      if (sockets.has(userId)) return
      announceOffline(userId)
    }, PRESENCE_OFFLINE_GRACE_MS)
  )
}

function kickUser(userId, reason = 'kicked') {
  const set = sockets.get(userId)
  if (!set) return
  for (const ws of set) {
    try {
      ws.close(4003, reason)
    } catch {
      /* ignore */
    }
  }
  sockets.delete(userId)
  clearPresenceGrace(userId)
  announceOffline(userId)
}

function addSocket(userId, ws) {
  if (!sockets.has(userId)) sockets.set(userId, new Set())
  sockets.get(userId).add(ws)
  clearPresenceGrace(userId)
}

function removeSocket(userId, ws) {
  const set = sockets.get(userId)
  if (!set) return
  set.delete(ws)
  if (!set.size) sockets.delete(userId)
}

function broadcast(userId, payload) {
  const set = sockets.get(userId)
  if (!set) return
  const data = JSON.stringify(payload)
  for (const ws of set) {
    if (ws.readyState === 1) ws.send(data)
  }
}

function onlineIds() {
  const ids = new Set(sockets.keys())
  for (const id of presenceGrace.keys()) ids.add(id)
  return [...ids]
}

function sdpShape(sdp) {
  const text = sdp && typeof sdp.sdp === 'string' ? sdp.sdp : ''
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.startsWith('m='))
  const type = sdp && typeof sdp.type === 'string' ? sdp.type : '-'
  return `${type} ${text.length}b ${lines.join(' | ') || 'no-m'}`
}

wss.on('connection', (ws, req) => {
  let userId = null
  try {
    const url = new URL(req.url, `http://${req.headers.host}`)
    const token = url.searchParams.get('token')
    const payload = jwt.verify(token, JWT_SECRET)
    if (payload.role === 'admin') {
      ws.close(4003, 'admin token not for chat')
      return
    }
    userId = payload.id
    const u = getUserById(userId)
    if (!u || (u.status || 'approved') !== 'approved') {
      ws.close(4003, 'not approved')
      return
    }
  } catch {
    ws.close(4001, 'unauthorized')
    return
  }

  addSocket(userId, ws)
  const visibleOnline = onlineIds().filter((id) => id !== userId && canCommunicate(userId, id))
  ws.send(JSON.stringify({ type: 'hello', userId, online: visibleOnline, burnForced: true }))
  for (const peer of sockets.keys()) {
    if (peer !== userId && canCommunicate(userId, peer)) {
      broadcast(peer, { type: 'presence', userId, online: true })
    }
  }

  ws.on('message', (buf) => {
    let msg
    try {
      msg = JSON.parse(String(buf))
    } catch {
      return
    }

    if (msg.type === 'chat') {
      // Relay ciphertext only. Forced burn-after-read.
      const to = String(msg.to || '')
      const peer = getUserById(to)
      if (!peer) {
        ws.send(JSON.stringify({ type: 'error', error: '对方不存在' }))
        return
      }
      if (!canCommunicate(userId, to)) {
        const blocked = isBlockedEither(userId, to)
        ws.send(JSON.stringify({
          type: 'error',
          error: blocked ? '双方已拉黑，无法发送消息' : '无权与该用户对话（通讯录中不可见）'
        }))
        return
      }
      if (!msg.ciphertext || !msg.nonce) {
        ws.send(JSON.stringify({ type: 'error', error: '缺少密文' }))
        return
      }
      const allowed = new Set([5, 10, 30, 60, 720])
      let burnMinutes = Number(msg.burnMinutes)
      if (!allowed.has(burnMinutes)) burnMinutes = 5
      const createdAt = new Date()
      const v = Number(msg.v) === 2 ? 2 : 1
      // expireAt stays null until recipient opens — countdown starts on read, not send
      const row = {
        id: nanoid(16),
        from: userId,
        to,
        v,
        ciphertext: String(msg.ciphertext),
        nonce: String(msg.nonce),
        ephemPublicKey: msg.ephemPublicKey ? String(msg.ephemPublicKey) : null,
        sessionId: msg.sessionId ? String(msg.sessionId) : null,
        msgIndex: Number.isFinite(Number(msg.msgIndex)) ? Number(msg.msgIndex) : null,
        sessionInit: msg.sessionInit && typeof msg.sessionInit === 'object'
          ? {
              ciphertext: String(msg.sessionInit.ciphertext || ''),
              nonce: String(msg.sessionInit.nonce || ''),
              ephemPublicKey: String(msg.sessionInit.ephemPublicKey || '')
            }
          : null,
        burn: true,
        burnMinutes,
        expireAt: null,
        kind: msg.kind === 'voice-note' ? 'voice-note' : 'text',
        createdAt: createdAt.toISOString()
      }
      enqueueMessage(to, row)
      // Keep a transient outbox copy so sender UI can show "sent / awaiting read"
      enqueueMessage(userId, { ...row, outbox: true })
      const charCount = Math.max(0, Math.min(100000, Math.floor(Number(msg.charCount) || 0)))
      logMessageMeta({
        id: row.id,
        from: row.from,
        to: row.to,
        kind: row.kind,
        burnMinutes: row.burnMinutes,
        createdAt: row.createdAt,
        expireAt: null,
        charCount
      })
      broadcast(to, { type: 'chat', message: row })
      ws.send(JSON.stringify({ type: 'chat-ack', message: row }))
      return
    }

    if (msg.type === 'group-chat') {
      const groupId = String(msg.groupId || '')
      if (!groupId || !isGroupMember(groupId, userId)) {
        ws.send(JSON.stringify({ type: 'error', error: '无权在该群发言' }))
        return
      }
      const group = getGroupById(groupId)
      const memberSet = new Set(groupMemberIds(group))
      const recipients = Array.isArray(msg.recipients) ? msg.recipients : []
      const pendingRecipientIds = [...new Set(
        (Array.isArray(msg.pendingRecipientIds) ? msg.pendingRecipientIds : [])
          .map(String)
          .filter((id) => id && id !== userId && memberSet.has(id) && getUserById(id) && !isBlockedEither(userId, id))
      )]
      if (!recipients.length && !pendingRecipientIds.length) {
        ws.send(JSON.stringify({ type: 'error', error: '缺少收件人密文' }))
        return
      }
      const allowed = new Set([5, 10, 30, 60, 720])
      let burnMinutes = Number(msg.burnMinutes)
      if (!allowed.has(burnMinutes)) burnMinutes = 5
      const groupMsgId = String(msg.groupMsgId || nanoid(16))
      const createdAt = new Date().toISOString()
      const charCount = Math.max(0, Math.min(100000, Math.floor(Number(msg.charCount) || 0)))
      const delivered = []
      for (const r of recipients) {
        const to = String(r?.to || '')
        if (!to || to === userId || !memberSet.has(to)) continue
        if (!r.ciphertext || !r.nonce) continue
        if (!getUserById(to)) continue
        if (isBlockedEither(userId, to)) continue
        if (isPlaceholderPublicKey(getUserById(to)?.publicKey)) continue
        const v = Number(r.v) === 2 ? 2 : 1
        const row = {
          id: nanoid(16),
          from: userId,
          to,
          groupId,
          groupMsgId,
          v,
          ciphertext: String(r.ciphertext),
          nonce: String(r.nonce),
          ephemPublicKey: r.ephemPublicKey ? String(r.ephemPublicKey) : null,
          sessionId: r.sessionId ? String(r.sessionId) : null,
          msgIndex: Number.isFinite(Number(r.msgIndex)) ? Number(r.msgIndex) : null,
          sessionInit: r.sessionInit && typeof r.sessionInit === 'object'
            ? {
                ciphertext: String(r.sessionInit.ciphertext || ''),
                nonce: String(r.sessionInit.nonce || ''),
                ephemPublicKey: String(r.sessionInit.ephemPublicKey || '')
              }
            : null,
          burn: true,
          burnMinutes,
          expireAt: null,
          kind: 'text',
          createdAt
        }
        enqueueMessage(to, row)
        broadcast(to, { type: 'chat', message: row })
        delivered.push({ to, id: row.id })
        logMessageMeta({
          id: row.id,
          from: row.from,
          to: row.to,
          kind: row.kind,
          burnMinutes: row.burnMinutes,
          createdAt: row.createdAt,
          expireAt: null,
          charCount,
          groupId,
          groupMsgId
        })
      }
      if (pendingRecipientIds.length) {
        registerPendingGroupDelivery({
          from: userId,
          groupId,
          groupMsgId,
          recipientIds: pendingRecipientIds
        })
      }
      if (delivered.length) {
        clearPendingGroupDelivery({
          from: userId,
          groupMsgId,
          recipientIds: delivered.map((d) => d.to)
        })
      }
      if (!delivered.length && !pendingRecipientIds.length) {
        ws.send(JSON.stringify({ type: 'error', error: '没有可投递的群成员' }))
        return
      }
      const existingOutbox = findOutboxByGroupMsg(userId, groupMsgId)
      let outbox
      if (existingOutbox) {
        const prevRecipients = Array.isArray(existingOutbox.recipients) ? existingOutbox.recipients : []
        const nextRecipients = [...new Set([...prevRecipients, ...delivered.map((d) => d.to)])]
        const recipientMsgIds = {
          ...(existingOutbox.recipientMsgIds || {}),
          ...Object.fromEntries(delivered.map((d) => [d.to, d.id]))
        }
        const pendingLeft = [...new Set([
          ...((existingOutbox.pendingRecipientIds || []).filter((id) => !delivered.some((d) => d.to === id))),
          ...pendingRecipientIds.filter((id) => !nextRecipients.includes(id))
        ])]
        outbox = patchMessage(userId, existingOutbox.id, {
          recipients: nextRecipients,
          recipientMsgIds,
          pendingRecipientIds: pendingLeft,
          burnMinutes: existingOutbox.burnMinutes || burnMinutes
        }) || existingOutbox
      } else {
        outbox = {
          id: groupMsgId,
          from: userId,
          to: null,
          groupId,
          groupMsgId,
          outbox: true,
          recipients: delivered.map((d) => d.to),
          recipientMsgIds: Object.fromEntries(delivered.map((d) => [d.to, d.id])),
          pendingRecipientIds,
          recipientReads: {},
          burn: true,
          burnMinutes,
          expireAt: null,
          kind: 'text',
          createdAt
        }
        enqueueMessage(userId, outbox)
      }
      ws.send(JSON.stringify({ type: 'group-chat-ack', message: outbox, delivered }))
      return
    }

    if (msg.type === 'burn') {
      const id = String(msg.id || '')
      const existing = getMessage(userId, id)
      if (existing) applyRecipientBurn(existing, userId)
      ws.send(JSON.stringify({ type: 'burn-ack', id }))
      return
    }

    // WebRTC signaling (voice call) — requires visibility; offer also requires peer online
    // call-media-key: E2E-wrapped session seed for media frame crypto (server relays only)
    if (['call-offer', 'call-answer', 'call-ice', 'call-hangup', 'call-ring', 'call-reject', 'call-media-key'].includes(msg.type)) {
      const to = String(msg.to || '')
      if (!to || !getUserById(to)) return
      if (!canCommunicate(userId, to)) {
        if (msg.type === 'call-offer') {
          ws.send(JSON.stringify({ type: 'error', error: '无权与该用户通话' }))
        }
        return
      }
      if (msg.type === 'call-offer' && !sockets.has(to)) {
        ws.send(JSON.stringify({ type: 'error', error: '对方不在线，无法通话（可先发文字消息）' }))
        return
      }
      if (msg.type === 'call-offer' || msg.type === 'call-answer') {
        console.log(`sdp ${msg.type} ${String(msg.callId || '').slice(0, 8)} ${sdpShape(msg.sdp)}`)
      }
      if (['call-offer', 'call-answer', 'call-hangup', 'call-reject'].includes(msg.type)) {
        logCallEvent({
          id: nanoid(10),
          from: userId,
          to,
          type: msg.type,
          at: new Date().toISOString(),
          callId: msg.callId ? String(msg.callId).slice(0, 80) : null,
          reason: msg.reason ? String(msg.reason).slice(0, 24) : null
        })
      }
      broadcast(to, { ...msg, from: userId })
    }
  })

  ws.on('close', () => {
    removeSocket(userId, ws)
    // Last socket gone (typical: Android switched apps) — grace, then offline.
    if (!sockets.has(userId)) schedulePresenceOffline(userId)
  })
})

server.listen(PORT, '0.0.0.0', () => {
  console.log(`We Chat listening on :${PORT}`)
  console.log(`Web root: ${WEB_DIR}`)
})
