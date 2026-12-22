import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcryptjs'
import { nanoid } from 'nanoid'
import { DEFAULT_KEYWORDS } from './keywords.js'

export const SUPER_ADMIN_USERNAME = 'admin'
export const DEFAULT_ACCOUNT_PASSWORD = '123456'
export const SUPER_ADMIN_PASSWORD = DEFAULT_ACCOUNT_PASSWORD
const BATCH_ACCOUNT_LIMIT = 200

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = process.env.CAS_CHAT_DATA || path.join(__dirname, 'data')

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true })
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    return fallback
  }
}

function writeJson(file, data) {
  ensureDir(path.dirname(file))
  const tmp = `${file}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2))
  fs.renameSync(tmp, file)
}

ensureDir(DATA_DIR)

const usersFile = path.join(DATA_DIR, 'users.json')
const settingsFile = path.join(DATA_DIR, 'settings.json')
const activityFile = path.join(DATA_DIR, 'activity.json')
const callsFile = path.join(DATA_DIR, 'calls.json')
const groupsFile = path.join(DATA_DIR, 'groups.json')
const pendingGroupFile = path.join(DATA_DIR, 'pending-group-deliveries.json')
const blocksFile = path.join(DATA_DIR, 'blocks.json')
const reportsFile = path.join(DATA_DIR, 'reports.json')
const inboxDir = path.join(DATA_DIR, 'inbox')
ensureDir(inboxDir)

let users = readJson(usersFile, {})
let settings = readJson(settingsFile, { keywords: DEFAULT_KEYWORDS })
let activity = readJson(activityFile, []) // message metadata only
let calls = readJson(callsFile, [])
let groups = readJson(groupsFile, [])
/** recipientId -> [{ from, groupId, groupMsgId, createdAt }] — no plaintext */
let pendingGroupDeliveries = readJson(pendingGroupFile, {})
if (!pendingGroupDeliveries || typeof pendingGroupDeliveries !== 'object') pendingGroupDeliveries = {}
if (!Array.isArray(groups)) groups = []
/** [{ id, blockerId, blockedId, createdAt }] */
let blocks = readJson(blocksFile, [])
if (!Array.isArray(blocks)) blocks = []
/** [{ id, reporterId, reportedUserId, messageId, reason, note, status, createdAt, resolvedAt, resolvedBy, action }] */
let reports = readJson(reportsFile, [])
if (!Array.isArray(reports)) reports = []

// Migrate legacy users → approved
let migrated = false
for (const u of Object.values(users)) {
  if (!u.status) {
    u.status = 'approved'
    migrated = true
  }
}
if (migrated) writeJson(usersFile, users)

// Migrate single deputyId → deputyIds[]
let groupsMigrated = false
for (const g of groups) {
  if (!Array.isArray(g.deputyIds)) {
    g.deputyIds = g.deputyId ? [g.deputyId] : []
    groupsMigrated = true
  }
  if (Object.prototype.hasOwnProperty.call(g, 'deputyId')) {
    delete g.deputyId
    groupsMigrated = true
  }
  g.deputyIds = [...new Set((g.deputyIds || []).filter(Boolean))]
}
if (groupsMigrated) writeJson(groupsFile, groups)

function saveUsers() {
  writeJson(usersFile, users)
}

function saveSettings() {
  writeJson(settingsFile, settings)
}

function saveActivity() {
  writeJson(activityFile, activity.slice(-5000))
}

function saveCalls() {
  writeJson(callsFile, calls.slice(-5000))
}

function saveGroups() {
  writeJson(groupsFile, groups)
}

function saveBlocks() {
  writeJson(blocksFile, blocks)
}

function saveReports() {
  writeJson(reportsFile, reports.slice(-2000))
}

export function isBlockedEither(a, b) {
  if (!a || !b || a === b) return false
  return blocks.some(
    (row) =>
      (row.blockerId === a && row.blockedId === b) ||
      (row.blockerId === b && row.blockedId === a)
  )
}

export function listBlocksForUser(userId) {
  const uid = String(userId || '')
  return blocks
    .filter((row) => row.blockerId === uid)
    .map((row) => {
      const u = getUserById(row.blockedId)
      return {
        id: row.id,
        blockedId: row.blockedId,
        createdAt: row.createdAt,
        displayName: u ? (u.displayName || u.username) : row.blockedId,
        username: u ? u.username : null
      }
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

export function addBlock(blockerId, blockedId) {
  const blocker = getUserById(blockerId)
  const blocked = getUserById(blockedId)
  if (!blocker) throw new Error('未登录')
  if (!blocked) throw new Error('对方不存在')
  if (blockerId === blockedId) throw new Error('不能拉黑自己')
  if (blocked.isSuperAdmin) throw new Error('不能拉黑管理员')
  if (blocks.some((row) => row.blockerId === blockerId && row.blockedId === blockedId)) {
    return listBlocksForUser(blockerId)
  }
  blocks.push({
    id: nanoid(12),
    blockerId,
    blockedId,
    createdAt: new Date().toISOString()
  })
  saveBlocks()
  return listBlocksForUser(blockerId)
}

export function removeBlock(blockerId, blockedId) {
  const before = blocks.length
  blocks = blocks.filter((row) => !(row.blockerId === blockerId && row.blockedId === blockedId))
  if (blocks.length !== before) saveBlocks()
  return listBlocksForUser(blockerId)
}

const REPORT_REASONS = new Set([
  'spam',
  'harassment',
  'illegal',
  'sexual',
  'other'
])

export function createReport({
  reporterId,
  reportedUserId,
  messageId = null,
  reason = 'other',
  note = ''
}) {
  const reporter = getUserById(reporterId)
  const reported = getUserById(reportedUserId)
  if (!reporter) throw new Error('未登录')
  if (!reported) throw new Error('被举报用户不存在')
  if (reporterId === reportedUserId) throw new Error('不能举报自己')
  const r = REPORT_REASONS.has(String(reason)) ? String(reason) : 'other'
  const row = {
    id: nanoid(14),
    reporterId,
    reportedUserId,
    messageId: messageId ? String(messageId).slice(0, 64) : null,
    reason: r,
    note: String(note || '').slice(0, 500),
    status: 'open',
    createdAt: new Date().toISOString(),
    resolvedAt: null,
    resolvedBy: null,
    action: null
  }
  reports.push(row)
  saveReports()
  return reportAdminView(row)
}

function reportAdminView(row) {
  const reporter = getUserById(row.reporterId)
  const reported = getUserById(row.reportedUserId)
  return {
    ...row,
    reporterName: reporter ? (reporter.displayName || reporter.username) : row.reporterId,
    reporterUsername: reporter ? reporter.username : null,
    reportedName: reported ? (reported.displayName || reported.username) : row.reportedUserId,
    reportedUsername: reported ? reported.username : null,
    reportedStatus: reported ? (reported.status || 'approved') : null
  }
}

export function listReportsAdmin({ status = null, limit = 200 } = {}) {
  let list = reports.slice()
  if (status) list = list.filter((r) => r.status === status)
  return list
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, Math.max(1, Math.min(500, Number(limit) || 200)))
    .map(reportAdminView)
}

export function updateReport(reportId, { status, action = null, resolvedBy = 'admin', rejectUser = false } = {}) {
  const row = reports.find((r) => r.id === reportId)
  if (!row) throw new Error('举报不存在')
  if (!['open', 'actioned', 'dismissed'].includes(status)) {
    throw new Error('无效状态')
  }
  row.status = status
  row.action = action ? String(action).slice(0, 200) : null
  row.resolvedAt = new Date().toISOString()
  row.resolvedBy = resolvedBy
  saveReports()
  let user = null
  if (rejectUser && row.reportedUserId) {
    user = setUserStatus(row.reportedUserId, 'rejected', resolvedBy)
  }
  return { report: reportAdminView(row), user }
}

export function isSuperAdmin(userOrId) {
  const u = typeof userOrId === 'string' ? getUserById(userOrId) : userOrId
  return !!(u && u.isSuperAdmin)
}

function adminUserView(u) {
  const last = u.lastDevice || null
  const memberships = u.isSuperAdmin ? [] : getGroupsForUser(u.id)
  const groupsView = memberships.map((m) => ({
    id: m.group.id,
    name: m.group.name,
    role: m.role
  }))
  const primary = groupsView[0] || null
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    status: u.status || 'approved',
    isSuperAdmin: !!u.isSuperAdmin,
    createdAt: u.createdAt,
    reviewedAt: u.reviewedAt || null,
    reviewedBy: u.reviewedBy || null,
    lastLoginAt: u.lastLoginAt || null,
    lastDevice: last
      ? {
          model: last.model || '',
          platform: last.platform || '',
          userAgent: last.userAgent || '',
          appVersion: last.appVersion || '',
          appBuild: last.appBuild || '',
          at: last.at || u.lastLoginAt || null
        }
      : null,
    loginCount: Number(u.loginCount) || 0,
    groups: u.isSuperAdmin ? [] : groupsView,
    groupId: primary?.id || null,
    groupName: u.isSuperAdmin ? '超级管理员' : (primary?.name || null),
    groupRole: u.isSuperAdmin ? 'super' : (primary?.role || null)
  }
}

/** Ensure built-in super admin chat + backend account exists (admin / 123456). */
export function ensureSuperAdmin() {
  const key = SUPER_ADMIN_USERNAME
  const passwordHash = bcrypt.hashSync(SUPER_ADMIN_PASSWORD, 10)
  let u = users[key]
  if (!u) {
    u = {
      id: nanoid(12),
      username: SUPER_ADMIN_USERNAME,
      displayName: '在线技术',
      passwordHash,
      publicKey: `super-admin-${nanoid(16)}`,
      status: 'approved',
      isSuperAdmin: true,
      createdAt: new Date().toISOString(),
      reviewedAt: new Date().toISOString(),
      reviewedBy: 'system',
      lastLoginAt: null,
      lastDevice: null,
      loginCount: 0,
      devices: []
    }
    users[key] = u
  } else {
    u.passwordHash = passwordHash
    u.isSuperAdmin = true
    u.status = 'approved'
    u.displayName = '在线技术'
    if (!u.publicKey) u.publicKey = `super-admin-${nanoid(16)}`
  }
  // Super admin must not belong to any group
  const before = groups.length
  groups = groups.filter((g) => g.leaderId !== u.id)
  let groupsDirty = groups.length !== before
  for (const g of groups) {
    const beforeDep = (g.deputyIds || []).length
    g.deputyIds = (g.deputyIds || []).filter((id) => id !== u.id)
    if (g.deputyIds.length !== beforeDep) groupsDirty = true
    if ((g.memberIds || []).includes(u.id)) {
      g.memberIds = g.memberIds.filter((id) => id !== u.id)
      groupsDirty = true
    }
  }
  saveUsers()
  if (groupsDirty) saveGroups()
  return adminUserView(u)
}

export function listUsersPublic() {
  return Object.values(users)
    .filter((u) => (u.status || 'approved') === 'approved')
    .map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      publicKey: u.publicKey,
      publicKeyUpdatedAt: u.publicKeyUpdatedAt || null,
      createdAt: u.createdAt
    }))
}

export function listUsersAdmin() {
  return Object.values(users)
    .map(adminUserView)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

export function getUserByUsername(username) {
  const key = String(username || '').trim().toLowerCase()
  return users[key] || null
}

export function getUserById(id) {
  return Object.values(users).find((u) => u.id === id) || null
}

export function createUser({ id, username, displayName, passwordHash, publicKey, status = 'approved' }) {
  const key = username.trim().toLowerCase()
  if (key === SUPER_ADMIN_USERNAME) throw new Error('该用户名已保留')
  if (users[key]) throw new Error('用户名已存在')
  const row = {
    id,
    username: username.trim(),
    displayName: displayName?.trim() || username.trim(),
    passwordHash,
    publicKey,
    status,
    isSuperAdmin: false,
    createdAt: new Date().toISOString(),
    reviewedAt: null,
    reviewedBy: null,
    lastLoginAt: null,
    lastDevice: null,
    loginCount: 0,
    devices: []
  }
  users[key] = row
  saveUsers()
  return row
}

/** Split a pasted name list on newlines and common separators. */
export function splitAccountNames(text) {
  return String(text || '')
    .split(/[\r\n,，;；、]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/**
 * Create approved accounts from names. Each name is both login and display name.
 * Password is always the shared default. One bad name does not stop the rest.
 */
export async function createUsersFromNames(names, { isBlocked } = {}) {
  const list = (Array.isArray(names) ? names : splitAccountNames(names))
    .map((s) => String(s || '').trim())
    .filter(Boolean)
  if (!list.length) throw new Error('请输入姓名')
  if (list.length > BATCH_ACCOUNT_LIMIT) throw new Error(`一次最多 ${BATCH_ACCOUNT_LIMIT} 人`)

  const passwordHash = await bcrypt.hash(DEFAULT_ACCOUNT_PASSWORD, 10)
  const seen = new Set()
  const results = []
  for (const name of list) {
    const key = name.toLowerCase()
    if (seen.has(key)) {
      results.push({ name, ok: false, error: '名单中重复' })
      continue
    }
    seen.add(key)
    if (name.length < 2 || name.length > 32) {
      results.push({ name, ok: false, error: '姓名长度 2–32' })
      continue
    }
    if (typeof isBlocked === 'function') {
      const hit = isBlocked(name)
      if (hit) {
        results.push({ name, ok: false, error: `含敏感词：${hit}` })
        continue
      }
    }
    try {
      const user = createUser({
        id: nanoid(12),
        username: name,
        displayName: name,
        passwordHash,
        publicKey: `pending-${nanoid(16)}`,
        status: 'approved'
      })
      results.push({ name, ok: true, id: user.id, username: user.username })
    } catch (e) {
      results.push({ name, ok: false, error: e.message || '创建失败' })
    }
  }
  return {
    defaultPassword: DEFAULT_ACCOUNT_PASSWORD,
    created: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    results
  }
}

/**
 * Admin edit of a chat account. Password is optional; empty leaves the hash unchanged.
 * Username is the login key (case-insensitive). Super admin is fixed by ensureSuperAdmin.
 */
export async function updateUserAdmin(userId, { username, displayName, password } = {}) {
  const u = getUserById(userId)
  if (!u) throw new Error('用户不存在')
  if (u.isSuperAdmin) throw new Error('不能编辑超级管理员')

  const nextUsername = username == null ? u.username : String(username).trim()
  const nextDisplay = displayName == null ? u.displayName : String(displayName).trim()
  if (nextUsername.length < 2 || nextUsername.length > 32) throw new Error('用户名长度 2–32')
  if (!nextDisplay || nextDisplay.length > 32) throw new Error('显示名长度 1–32')

  const nextKey = nextUsername.toLowerCase()
  if (nextKey === SUPER_ADMIN_USERNAME) throw new Error('该用户名已保留')
  const taken = users[nextKey]
  if (taken && taken.id !== u.id) throw new Error('用户名已存在')

  let passwordChanged = false
  let nextHash = null
  if (password != null && String(password).length > 0) {
    if (String(password).length < 6) throw new Error('密码至少 6 位')
    nextHash = await bcrypt.hash(String(password), 10)
    passwordChanged = true
  }

  const curKey = Object.keys(users).find((k) => users[k].id === u.id)
  u.username = nextUsername
  u.displayName = nextDisplay
  if (nextHash) u.passwordHash = nextHash
  if (curKey && curKey !== nextKey) {
    delete users[curKey]
    users[nextKey] = u
  }
  saveUsers()
  return { user: adminUserView(u), passwordChanged }
}

export function setUserStatus(userId, status, reviewedBy = 'admin') {
  const u = getUserById(userId)
  if (!u) throw new Error('用户不存在')
  if (u.isSuperAdmin) throw new Error('不能修改超级管理员状态')
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    throw new Error('无效状态')
  }
  u.status = status
  u.reviewedAt = new Date().toISOString()
  u.reviewedBy = reviewedBy
  saveUsers()
  return adminUserView(u)
}

export function deleteUser(userId) {
  const u = getUserById(userId)
  if (!u) throw new Error('用户不存在')
  if (u.isSuperAdmin) throw new Error('不能删除超级管理员')
  const memberships = getGroupsForUser(userId)
  if (memberships.some((m) => m.role === 'leader')) {
    throw new Error('该账号是某组组长，请先更换组长或解散分组')
  }
  for (const m of memberships) {
    if (m.role === 'deputy') removeDeputyFromGroup(m.group.id, userId)
    if (m.role === 'member') removeMemberFromGroup(m.group.id, userId)
  }
  const key = Object.keys(users).find((k) => users[k].id === userId)
  if (!key) throw new Error('用户不存在')
  delete users[key]
  saveUsers()
  // Drop inbox file if present
  try {
    const f = inboxFile(userId)
    if (fs.existsSync(f)) fs.unlinkSync(f)
  } catch {
    /* ignore */
  }
  return { ok: true, id: userId }
}

/* ---------- Groups & visibility ---------- */

function deputyIdsOf(g) {
  return Array.isArray(g?.deputyIds) ? g.deputyIds.filter(Boolean) : []
}

function roleInGroup(g, userId) {
  if (!g || !userId) return null
  if (g.leaderId === userId) return 'leader'
  if (deputyIdsOf(g).includes(userId)) return 'deputy'
  if ((g.memberIds || []).includes(userId)) return 'member'
  return null
}

function groupAdminView(g) {
  const leader = getUserById(g.leaderId)
  const deputies = deputyIdsOf(g)
    .map((id) => getUserById(id))
    .filter(Boolean)
    .map((u) => ({ id: u.id, username: u.username, displayName: u.displayName }))
  const members = (g.memberIds || [])
    .map((id) => getUserById(id))
    .filter(Boolean)
    .map((u) => ({ id: u.id, username: u.username, displayName: u.displayName }))
  return {
    id: g.id,
    name: g.name,
    leaderId: g.leaderId,
    leaderName: leader ? (leader.displayName || leader.username) : g.leaderId,
    leaderUsername: leader?.username || '',
    deputyIds: deputyIdsOf(g),
    deputies,
    deputyCount: deputies.length,
    memberIds: [...(g.memberIds || [])],
    members,
    memberCount: (g.memberIds || []).length,
    createdAt: g.createdAt
  }
}

/** All group memberships for a user (multi-group allowed). */
export function getGroupsForUser(userId) {
  if (!userId) return []
  const out = []
  for (const g of groups) {
    const role = roleInGroup(g, userId)
    if (role) out.push({ group: g, role })
  }
  return out
}

/** First membership (compat); prefer getGroupsForUser for multi-group. */
export function getGroupForUser(userId) {
  return getGroupsForUser(userId)[0] || null
}

export function getGroupById(groupId) {
  return groups.find((g) => g.id === groupId) || null
}

/** Leader + deputies + members (deduped). */
export function groupMemberIds(g) {
  if (!g) return []
  const ids = new Set()
  if (g.leaderId) ids.add(g.leaderId)
  for (const id of deputyIdsOf(g)) ids.add(id)
  for (const id of g.memberIds || []) ids.add(id)
  return [...ids]
}

export function isGroupMember(groupId, userId) {
  return !!roleInGroup(getGroupById(groupId), userId)
}

/** Groups the viewer belongs to — for the 群聊 list (not contacts visibility). */
export function listMyGroups(userId) {
  return getGroupsForUser(userId).map(({ group, role }) => ({
    id: group.id,
    name: group.name,
    role,
    memberCount: groupMemberIds(group).length
  }))
}

/**
 * Roster for a group thread. Membership-gated; includes publicKeys so
 * members can encrypt fan-out even when they cannot 1:1 DM each other.
 */
export function listGroupMembersForMember(groupId, viewerId) {
  const g = getGroupById(groupId)
  if (!g || !roleInGroup(g, viewerId)) {
    throw new Error('无权查看该组')
  }
  return groupMemberIds(g)
    .map((id) => {
      const u = getUserById(id)
      if (!u || (u.status || 'approved') !== 'approved') return null
      return {
        id: u.id,
        username: u.username,
        displayName: u.displayName,
        publicKey: u.publicKey,
        publicKeyUpdatedAt: u.publicKeyUpdatedAt || null,
        role: roleInGroup(g, u.id)
      }
    })
    .filter(Boolean)
}

export function findOutboxByGroupMsg(userId, groupMsgId) {
  if (!userId || !groupMsgId) return null
  return listInbox(userId).find((m) => m.outbox && m.groupMsgId === groupMsgId) || null
}

export function patchMessage(userId, messageId, patch = {}) {
  const list = listInbox(userId)
  const idx = list.findIndex((m) => m.id === messageId)
  if (idx < 0) return null
  list[idx] = { ...list[idx], ...patch }
  writeJson(inboxFile(userId), list)
  return list[idx]
}

function approvedPeerIds(exceptId) {
  return Object.values(users)
    .filter((u) => u.id !== exceptId && (u.status || 'approved') === 'approved')
    .map((u) => u.id)
}

function addSuperAdmins(ids, exceptId) {
  for (const u of Object.values(users)) {
    if (u.isSuperAdmin && u.id !== exceptId && (u.status || 'approved') === 'approved') {
      ids.add(u.id)
    }
  }
}

export function listVisibleUserIds(viewerId) {
  const viewer = getUserById(viewerId)
  if (!viewer || (viewer.status || 'approved') !== 'approved') return new Set()

  // Super admin sees everyone except mutual blocks
  if (viewer.isSuperAdmin) {
    return new Set(approvedPeerIds(viewerId).filter((id) => !isBlockedEither(viewerId, id)))
  }

  const ids = new Set()
  // Everyone can see / reach super admin
  addSuperAdmins(ids, viewerId)

  const memberships = getGroupsForUser(viewerId)
  if (!memberships.length) {
    // ungrouped: only super admins
    return ids
  }

  // Union visibility across all attached groups
  for (const info of memberships) {
    const g = info.group
    const deps = deputyIdsOf(g)
    if (info.role === 'leader') {
      for (const mid of g.memberIds || []) ids.add(mid)
      for (const did of deps) ids.add(did)
      for (const other of groups) {
        if (other.leaderId && other.leaderId !== viewerId) ids.add(other.leaderId)
      }
    } else if (info.role === 'deputy') {
      if (g.leaderId) ids.add(g.leaderId)
      for (const mid of g.memberIds || []) ids.add(mid)
      for (const did of deps) {
        if (did !== viewerId) ids.add(did)
      }
    } else {
      if (g.leaderId) ids.add(g.leaderId)
      for (const did of deps) ids.add(did)
    }
  }

  for (const id of [...ids]) {
    const u = getUserById(id)
    if (!u || (u.status || 'approved') !== 'approved') ids.delete(id)
    else if (isBlockedEither(viewerId, id)) ids.delete(id)
  }
  return ids
}

/** One-way: if A can see B in contacts, A may message B (offline OK). */
export function canSee(viewerId, targetId) {
  if (!viewerId || !targetId || viewerId === targetId) return false
  if (isBlockedEither(viewerId, targetId)) return false
  const viewer = getUserById(viewerId)
  const target = getUserById(targetId)
  if (!viewer || !target) return false
  if ((viewer.status || 'approved') !== 'approved') return false
  if ((target.status || 'approved') !== 'approved') return false
  if (viewer.isSuperAdmin || target.isSuperAdmin) return true
  return listVisibleUserIds(viewerId).has(targetId)
}

/** Messaging / presence gate — same as canSee (visible ⇒ can message). Blocks apply both ways. */
export function canCommunicate(a, b) {
  return canSee(a, b)
}

export function listGroupsAdmin() {
  return groups
    .map(groupAdminView)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
}

function assertApprovedUser(userId, label = '用户') {
  const u = getUserById(userId)
  if (!u) throw new Error(`${label}不存在`)
  if ((u.status || 'approved') !== 'approved') throw new Error(`${label}未通过审核`)
  return u
}

export function createGroup({ id, name, leaderId, deputyIds = [], memberIds = [] }) {
  const n = String(name || '').trim()
  if (!n || n.length > 64) throw new Error('组名长度 1–64')
  if (!id) throw new Error('缺少组 id')
  assertApprovedUser(leaderId, '组长')
  if (isSuperAdmin(leaderId)) throw new Error('超级管理员不能加入分组')
  if (groups.some((g) => g.id === id)) throw new Error('组 id 已存在')

  const deps = [...new Set((Array.isArray(deputyIds) ? deputyIds : []).map((x) => String(x || '')).filter(Boolean))]
  const mems = [...new Set((Array.isArray(memberIds) ? memberIds : []).map((x) => String(x || '')).filter(Boolean))]
  if (deps.includes(leaderId)) throw new Error('副组长不能与组长为同一人')
  for (const did of deps) {
    assertApprovedUser(did, '副组长')
    if (isSuperAdmin(did)) throw new Error('超级管理员不能加入分组')
  }
  for (const mid of mems) {
    if (mid === leaderId) throw new Error('组长无需加入组员列表')
    if (deps.includes(mid)) throw new Error('同一人不能既是副组长又是组员')
    assertApprovedUser(mid, '成员')
    if (isSuperAdmin(mid)) throw new Error('超级管理员不能加入分组')
  }

  const row = {
    id,
    name: n,
    leaderId,
    deputyIds: deps,
    memberIds: mems,
    createdAt: new Date().toISOString()
  }
  groups.push(row)
  saveGroups()
  return groupAdminView(row)
}

export function updateGroup(groupId, patch = {}) {
  const g = groups.find((x) => x.id === groupId)
  if (!g) throw new Error('分组不存在')
  if (!Array.isArray(g.deputyIds)) g.deputyIds = []

  if (patch.name != null) {
    const n = String(patch.name).trim()
    if (!n || n.length > 64) throw new Error('组名长度 1–64')
    g.name = n
  }

  if (patch.leaderId != null && patch.leaderId !== g.leaderId) {
    const newLeaderId = String(patch.leaderId)
    assertApprovedUser(newLeaderId, '新组长')
    if (isSuperAdmin(newLeaderId)) throw new Error('超级管理员不能加入分组')
    // If new leader was a member/deputy of this group, clear those roles
    g.memberIds = (g.memberIds || []).filter((id) => id !== newLeaderId)
    g.deputyIds = deputyIdsOf(g).filter((id) => id !== newLeaderId)
    // Old leader leaves this group role (other group memberships untouched)
    g.leaderId = newLeaderId
  }

  // Full replace of deputies (optional)
  if (Array.isArray(patch.deputyIds)) {
    g.deputyIds = []
    for (const did of patch.deputyIds) {
      addDeputyToGroup(g.id, did)
    }
  }
  if (Array.isArray(patch.addDeputyIds)) {
    for (const did of patch.addDeputyIds) {
      addDeputyToGroup(g.id, did)
    }
  }
  if (Array.isArray(patch.removeDeputyIds)) {
    for (const did of patch.removeDeputyIds) {
      removeDeputyFromGroup(g.id, did)
    }
  }
  // Legacy single deputyId still accepted
  if (Object.prototype.hasOwnProperty.call(patch, 'deputyId')) {
    const raw = patch.deputyId
    if (raw == null || raw === '') {
      g.deputyIds = []
    } else {
      addDeputyToGroup(g.id, String(raw))
    }
  }

  if (Array.isArray(patch.addMemberIds)) {
    for (const mid of patch.addMemberIds) {
      addMemberToGroup(g.id, mid)
    }
  }
  if (Array.isArray(patch.removeMemberIds)) {
    for (const mid of patch.removeMemberIds) {
      removeMemberFromGroup(g.id, mid)
    }
  }

  saveGroups()
  return groupAdminView(g)
}

export function addDeputyToGroup(groupId, userId) {
  const g = groups.find((x) => x.id === groupId)
  if (!g) throw new Error('分组不存在')
  if (!Array.isArray(g.deputyIds)) g.deputyIds = []
  assertApprovedUser(userId, '副组长')
  if (isSuperAdmin(userId)) throw new Error('超级管理员不能加入分组')
  if (g.leaderId === userId) throw new Error('副组长不能与组长为同一人')
  const roleHere = roleInGroup(g, userId)
  if (roleHere === 'deputy') return groupAdminView(g)
  if (roleHere === 'member') {
    g.memberIds = (g.memberIds || []).filter((id) => id !== userId)
  }
  if (!g.deputyIds.includes(userId)) g.deputyIds.push(userId)
  saveGroups()
  return groupAdminView(g)
}

export function removeDeputyFromGroup(groupId, userId) {
  const g = groups.find((x) => x.id === groupId)
  if (!g) throw new Error('分组不存在')
  g.deputyIds = deputyIdsOf(g).filter((id) => id !== userId)
  saveGroups()
  return groupAdminView(g)
}

export function addMemberToGroup(groupId, userId) {
  const g = groups.find((x) => x.id === groupId)
  if (!g) throw new Error('分组不存在')
  assertApprovedUser(userId, '成员')
  if (isSuperAdmin(userId)) throw new Error('超级管理员不能加入分组')
  const roleHere = roleInGroup(g, userId)
  if (roleHere === 'leader') throw new Error('组长无需加入组员列表')
  if (roleHere === 'deputy') throw new Error('副组长无需加入组员列表')
  if (roleHere === 'member') return groupAdminView(g)
  if (!g.memberIds) g.memberIds = []
  g.memberIds.push(userId)
  saveGroups()
  return groupAdminView(g)
}

export function removeMemberFromGroup(groupId, userId) {
  const g = groups.find((x) => x.id === groupId)
  if (!g) throw new Error('分组不存在')
  g.memberIds = (g.memberIds || []).filter((id) => id !== userId)
  saveGroups()
  return groupAdminView(g)
}

/** Dissolve group; members keep memberships in other groups. */
export function deleteGroup(groupId) {
  const idx = groups.findIndex((x) => x.id === groupId)
  if (idx < 0) throw new Error('分组不存在')
  const [removed] = groups.splice(idx, 1)
  saveGroups()
  return { ok: true, id: removed.id, dissolved: true }
}

/** Approved non-super users (may already belong to other groups) — for admin pickers */
export function listEligibleUsers() {
  return Object.values(users)
    .filter((u) => (u.status || 'approved') === 'approved' && !u.isSuperAdmin)
    .map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName
    }))
    .sort((a, b) => a.username.localeCompare(b.username))
}

/** Users not in any group (approved only) */
export function listUngroupedUsers() {
  return Object.values(users)
    .filter((u) =>
      (u.status || 'approved') === 'approved'
      && !u.isSuperAdmin
      && getGroupsForUser(u.id).length === 0
    )
    .map((u) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName
    }))
    .sort((a, b) => a.username.localeCompare(b.username))
}

export async function verifySuperAdminPassword(username, password) {
  const u = getUserByUsername(username)
  if (!u?.isSuperAdmin) return null
  const ok = await bcrypt.compare(String(password || ''), u.passwordHash)
  if (!ok) return null
  if ((u.status || 'approved') !== 'approved') return null
  return u
}

/** Record login device metadata (no content). */
export function recordLoginDevice(userId, device = {}) {
  const u = getUserById(userId)
  if (!u) return null
  const at = new Date().toISOString()
  const row = {
    model: String(device.model || '').slice(0, 120),
    platform: String(device.platform || '').slice(0, 64),
    userAgent: String(device.userAgent || '').slice(0, 400),
    appVersion: String(device.appVersion || '').slice(0, 40),
    appBuild: String(device.appBuild || '').slice(0, 20),
    at
  }
  u.lastLoginAt = at
  u.lastDevice = row
  u.loginCount = (Number(u.loginCount) || 0) + 1
  const hist = Array.isArray(u.devices) ? u.devices : []
  hist.push(row)
  u.devices = hist.slice(-20)
  saveUsers()
  return adminUserView(u)
}

export function isPlaceholderPublicKey(pk) {
  const s = String(pk || '')
  return !s.trim() || s.startsWith('pending-')
}

function savePendingGroupDeliveries() {
  writeJson(pendingGroupFile, pendingGroupDeliveries)
}

/**
 * Remember that `from` still owes ciphertext to these members (no plaintext).
 * Used so we can notify the sender when a member first uploads a real key.
 */
export function registerPendingGroupDelivery({ from, groupId, groupMsgId, recipientIds }) {
  const fromId = String(from || '')
  const gId = String(groupId || '')
  const msgId = String(groupMsgId || '')
  const ids = [...new Set((recipientIds || []).map(String).filter(Boolean))]
  if (!fromId || !gId || !msgId || !ids.length) return 0
  const now = new Date().toISOString()
  let n = 0
  for (const rid of ids) {
    if (rid === fromId) continue
    const list = Array.isArray(pendingGroupDeliveries[rid]) ? pendingGroupDeliveries[rid] : []
    const exists = list.some((row) => row.from === fromId && row.groupMsgId === msgId)
    if (!exists) {
      list.push({ from: fromId, groupId: gId, groupMsgId: msgId, createdAt: now })
      n += 1
    }
    pendingGroupDeliveries[rid] = list.slice(-50)
  }
  if (n) savePendingGroupDeliveries()
  return n
}

/** Pop watchers waiting on this recipient; returns unique sender ids + rows. */
export function takePendingGroupDeliveryWatchers(recipientId) {
  const rid = String(recipientId || '')
  const list = Array.isArray(pendingGroupDeliveries[rid]) ? pendingGroupDeliveries[rid] : []
  if (!list.length) return { fromIds: [], rows: [] }
  delete pendingGroupDeliveries[rid]
  savePendingGroupDeliveries()
  const fromIds = [...new Set(list.map((r) => r.from).filter(Boolean))]
  return { fromIds, rows: list }
}

export function clearPendingGroupDelivery({ from, groupMsgId, recipientIds }) {
  const fromId = String(from || '')
  const msgId = String(groupMsgId || '')
  const drop = new Set((recipientIds || []).map(String))
  if (!fromId || !msgId || !drop.size) return
  let changed = false
  for (const rid of drop) {
    const list = Array.isArray(pendingGroupDeliveries[rid]) ? pendingGroupDeliveries[rid] : []
    const next = list.filter((row) => !(row.from === fromId && row.groupMsgId === msgId))
    if (next.length !== list.length) {
      changed = true
      if (next.length) pendingGroupDeliveries[rid] = next
      else delete pendingGroupDeliveries[rid]
    }
  }
  if (changed) savePendingGroupDeliveries()
}

export function updatePublicKey(userId, publicKey) {
  const u = getUserById(userId)
  if (!u) throw new Error('用户不存在')
  const prev = String(u.publicKey || '')
  const next = String(publicKey || '')
  if (u.publicKey !== next) {
    u.publicKey = next
    u.publicKeyUpdatedAt = new Date().toISOString()
  }
  saveUsers()
  const keyBecameReady = isPlaceholderPublicKey(prev) && !isPlaceholderPublicKey(next)
  return { user: u, keyBecameReady }
}

export function updateDisplayName(userId, displayName) {
  const u = getUserById(userId)
  if (!u) throw new Error('用户不存在')
  const n = String(displayName || '').trim()
  if (!n || n.length > 32) throw new Error('显示名长度 1–32')
  u.displayName = n
  saveUsers()
  return u
}

export async function changePassword(userId, oldPassword, newPassword) {
  const u = getUserById(userId)
  if (!u) throw new Error('用户不存在')
  const ok = await bcrypt.compare(String(oldPassword || ''), u.passwordHash)
  if (!ok) throw new Error('当前密码不正确')
  if (String(newPassword || '').length < 6) throw new Error('新密码至少 6 位')
  if (String(newPassword) === String(oldPassword)) throw new Error('新密码不能与当前密码相同')
  u.passwordHash = await bcrypt.hash(String(newPassword), 10)
  saveUsers()
  return u
}

export function getKeywords() {
  return Array.isArray(settings.keywords) ? settings.keywords : DEFAULT_KEYWORDS
}

export function setKeywords(list) {
  settings.keywords = (list || []).map((s) => String(s).trim()).filter(Boolean)
  saveSettings()
  return settings.keywords
}

function inboxFile(userId) {
  return path.join(inboxDir, `${userId}.json`)
}

export function purgeExpiredInbox(userId) {
  const now = Date.now()
  const list = readJson(inboxFile(userId), [])
  const kept = list.filter((m) => {
    if (!m.expireAt) return true
    return new Date(m.expireAt).getTime() > now
  })
  if (kept.length !== list.length) writeJson(inboxFile(userId), kept)
  return kept
}

export function listInbox(userId) {
  return purgeExpiredInbox(userId)
}

export function enqueueMessage(userId, message) {
  const list = listInbox(userId)
  list.push(message)
  const trimmed = list.slice(-200)
  writeJson(inboxFile(userId), trimmed)
  return message
}

export function getMessage(userId, messageId) {
  return listInbox(userId).find((m) => m.id === messageId) || null
}

export function deleteMessage(userId, messageId) {
  const list = listInbox(userId).filter((m) => m.id !== messageId)
  writeJson(inboxFile(userId), list)
  return true
}

export function deleteConversationPair(a, b) {
  for (const uid of [a, b]) {
    const kept = listInbox(uid).filter((m) => {
      const other = m.from === uid ? m.to : m.from
      return other !== (uid === a ? b : a)
    })
    writeJson(inboxFile(uid), kept)
  }
}

/** Metadata only — never store plaintext or ciphertext here */
export function logMessageMeta(meta) {
  const charCount = Math.max(0, Math.min(100000, Math.floor(Number(meta.charCount) || 0)))
  activity.push({
    id: meta.id,
    from: meta.from,
    to: meta.to,
    kind: meta.kind || 'text',
    burnMinutes: meta.burnMinutes || 5,
    createdAt: meta.createdAt,
    expireAt: meta.expireAt || null,
    charCount
  })
  if (activity.length > 5000) activity = activity.slice(-5000)
  saveActivity()
}

export function logCallEvent(evt) {
  calls.push({
    id: evt.id || `${Date.now()}`,
    from: evt.from,
    to: evt.to,
    type: evt.type,
    at: evt.at || new Date().toISOString(),
    callId: evt.callId || null,
    reason: evt.reason || null
  })
  if (calls.length > 5000) calls = calls.slice(-5000)
  saveCalls()
}

export function getAdminStats() {
  const all = Object.values(users)
  const byStatus = { pending: 0, approved: 0, rejected: 0 }
  for (const u of all) {
    const s = u.status || 'approved'
    byStatus[s] = (byStatus[s] || 0) + 1
  }
  const dayAgo = Date.now() - 24 * 3600 * 1000
  const msg24 = activity.filter((m) => new Date(m.createdAt).getTime() >= dayAgo)
  const pairs = new Set(activity.map((m) => [m.from, m.to].sort().join(':')))
  const allSessions = buildCallSessions(calls)
  const sessions24 = allSessions.filter((s) => new Date(s.offeredAt || 0).getTime() >= dayAgo)
  const durAll = allSessions.reduce((n, s) => n + (s.durationSec || 0), 0)
  const dur24 = sessions24.reduce((n, s) => n + (s.durationSec || 0), 0)
  const charsAll = activity.reduce((n, m) => n + (Number(m.charCount) || 0), 0)
  const chars24 = msg24.reduce((n, m) => n + (Number(m.charCount) || 0), 0)
  return {
    usersTotal: all.length,
    usersPending: byStatus.pending || 0,
    usersApproved: byStatus.approved || 0,
    usersRejected: byStatus.rejected || 0,
    messagesTotal: activity.length,
    messagesLast24h: msg24.length,
    charsTotal: charsAll,
    charsLast24h: chars24,
    conversations: pairs.size,
    callsTotal: allSessions.length,
    callsLast24h: sessions24.length,
    callEventsTotal: calls.length,
    callDurationSecTotal: durAll,
    callDurationSecLast24h: dur24
  }
}

/**
 * Admin conversation stats (metadata only): pairs, per-user, per-peer, char counts.
 * @param {{ from?: string, to?: string, limit?: number }} opts
 */
export function listConversationsAdmin(opts = {}) {
  const fromMs = opts.from ? new Date(opts.from).getTime() : null
  const toMs = opts.to ? new Date(opts.to).getTime() : null
  const limit = Number(opts.limit) > 0 ? Number(opts.limit) : 500

  const filtered = activity.filter((m) => inRange(m.createdAt, fromMs, toMs))

  const map = new Map()
  const byUserMap = new Map()
  const peerMap = new Map()
  let charsTotal = 0

  const bumpUser = (uid, { sent = false, chars = 0 } = {}) => {
    if (!uid) return
    let row = byUserMap.get(uid)
    if (!row) {
      row = {
        userId: uid,
        username: userUsername(uid),
        name: userLabel(uid),
        messageCount: 0,
        sentCount: 0,
        receivedCount: 0,
        charCount: 0,
        sentCharCount: 0,
        receivedCharCount: 0
      }
      byUserMap.set(uid, row)
    }
    row.messageCount += 1
    row.charCount += chars
    if (sent) {
      row.sentCount += 1
      row.sentCharCount += chars
    } else {
      row.receivedCount += 1
      row.receivedCharCount += chars
    }
  }

  const bumpPeer = (uid, peerId, { sent = false, chars = 0 } = {}) => {
    if (!uid || !peerId || uid === peerId) return
    if (!peerMap.has(uid)) peerMap.set(uid, new Map())
    const peers = peerMap.get(uid)
    let row = peers.get(peerId)
    if (!row) {
      row = {
        userId: uid,
        username: userUsername(uid),
        name: userLabel(uid),
        peerId,
        peerUsername: userUsername(peerId),
        peerName: userLabel(peerId),
        messageCount: 0,
        sentCount: 0,
        receivedCount: 0,
        charCount: 0,
        sentCharCount: 0,
        receivedCharCount: 0
      }
      peers.set(peerId, row)
    }
    row.messageCount += 1
    row.charCount += chars
    if (sent) {
      row.sentCount += 1
      row.sentCharCount += chars
    } else {
      row.receivedCount += 1
      row.receivedCharCount += chars
    }
  }

  for (const m of filtered) {
    const chars = Math.max(0, Math.floor(Number(m.charCount) || 0))
    charsTotal += chars
    const key = pairKey(m.from, m.to)
    let row = map.get(key)
    if (!row) {
      const [a, b] = [m.from, m.to].sort()
      row = {
        a,
        b,
        messageCount: 0,
        charCount: 0,
        firstAt: m.createdAt,
        lastAt: m.createdAt
      }
      map.set(key, row)
    }
    row.messageCount += 1
    row.charCount += chars
    if (String(m.createdAt) < String(row.firstAt)) row.firstAt = m.createdAt
    if (String(m.createdAt) > String(row.lastAt)) row.lastAt = m.createdAt

    bumpUser(m.from, { sent: true, chars })
    bumpUser(m.to, { sent: false, chars })
    bumpPeer(m.from, m.to, { sent: true, chars })
    bumpPeer(m.to, m.from, { sent: false, chars })
  }

  const conversations = [...map.values()]
    .map((r) => ({
      ...r,
      aName: userLabel(r.a),
      bName: userLabel(r.b),
      aUsername: userUsername(r.a),
      bUsername: userUsername(r.b)
    }))
    .sort((x, y) => String(y.lastAt).localeCompare(String(x.lastAt)))
    .slice(0, limit)

  const byUser = [...byUserMap.values()].sort(
    (a, b) => b.charCount - a.charCount || b.messageCount - a.messageCount || a.name.localeCompare(b.name, 'zh')
  )

  const byPeer = [...peerMap.values()]
    .flatMap((peers) => [...peers.values()])
    .sort((a, b) =>
      b.charCount - a.charCount
      || b.messageCount - a.messageCount
      || a.name.localeCompare(b.name, 'zh')
      || a.peerName.localeCompare(b.peerName, 'zh')
    )

  const byUserPeers = byUser.map((u) => ({
    ...u,
    peers: (peerMap.get(u.userId) ? [...peerMap.get(u.userId).values()] : [])
      .sort((a, b) => b.charCount - a.charCount || b.messageCount - a.messageCount || a.peerName.localeCompare(b.peerName, 'zh'))
  }))

  return {
    conversations,
    byUser,
    byPeer,
    byUserPeers,
    summary: {
      messagesTotal: filtered.length,
      conversationsTotal: map.size,
      usersActive: byUser.length,
      charsTotal,
      from: opts.from || null,
      to: opts.to || null
    }
  }
}

function userLabel(id) {
  const u = getUserById(id)
  return u ? (u.displayName || u.username) : id
}

function userUsername(id) {
  const u = getUserById(id)
  return u ? u.username : id
}

function pairKey(a, b) {
  return [a, b].sort().join(':')
}

/** Rebuild call sessions from offer/answer/hangup/reject events. Duration = answer→end. */
export function buildCallSessions(events = calls) {
  const openByPair = new Map() // pair -> [session]
  const sessions = []

  const sorted = [...events].sort((a, b) => String(a.at).localeCompare(String(b.at)))
  for (const ev of sorted) {
    if (!ev?.from || !ev?.to) continue
    const key = pairKey(ev.from, ev.to)
    if (!openByPair.has(key)) openByPair.set(key, [])
    const stack = openByPair.get(key)

    if (ev.type === 'call-offer') {
      const session = {
        id: ev.id || `s-${ev.at}-${key}`,
        a: ev.from,
        b: ev.to,
        offeredAt: ev.at,
        answeredAt: null,
        endedAt: null,
        durationSec: 0,
        status: 'ringing'
      }
      stack.push(session)
      sessions.push(session)
      continue
    }

    // Prefer latest open session for this pair
    let session = [...stack].reverse().find((s) => !s.endedAt)
    if (!session && (ev.type === 'call-answer' || ev.type === 'call-hangup' || ev.type === 'call-reject')) {
      // Orphan end/answer without offer — synthesize
      session = {
        id: ev.id || `s-${ev.at}-${key}`,
        a: ev.from,
        b: ev.to,
        offeredAt: ev.at,
        answeredAt: null,
        endedAt: null,
        durationSec: 0,
        status: 'ringing'
      }
      stack.push(session)
      sessions.push(session)
    }
    if (!session) continue

    if (ev.type === 'call-answer') {
      if (!session.answeredAt) {
        session.answeredAt = ev.at
        session.status = 'active'
      }
      continue
    }

    if (ev.type === 'call-hangup' || ev.type === 'call-reject') {
      session.endedAt = ev.at
      if (ev.type === 'call-reject') {
        session.status = 'rejected'
        session.durationSec = 0
      } else if (session.answeredAt) {
        const ms = new Date(session.endedAt).getTime() - new Date(session.answeredAt).getTime()
        session.durationSec = Math.max(0, Math.round(ms / 1000))
        session.status = 'ended'
      } else {
        session.status = 'missed'
        session.durationSec = 0
      }
      // remove from open stack
      const idx = stack.indexOf(session)
      if (idx >= 0) stack.splice(idx, 1)
    }
  }

  // Still-open sessions: no duration yet
  return sessions.sort((x, y) => String(y.offeredAt || '').localeCompare(String(x.offeredAt || '')))
}

function inRange(iso, fromMs, toMs) {
  if (!iso) return false
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return false
  if (fromMs != null && t < fromMs) return false
  if (toMs != null && t > toMs) return false
  return true
}

/**
 * Admin call stats: sessions with duration + per-user totals.
 * @param {{ from?: string, to?: string, limit?: number }} opts
 */
export function listCallsAdmin(opts = {}) {
  const fromMs = opts.from ? new Date(opts.from).getTime() : null
  const toMs = opts.to ? new Date(opts.to).getTime() : null
  const limit = Number(opts.limit) > 0 ? Number(opts.limit) : 500

  let sessions = buildCallSessions(calls)
  sessions = sessions.filter((s) => inRange(s.offeredAt || s.answeredAt || s.endedAt, fromMs, toMs))
  sessions = sessions.slice(0, limit)

  const byUserMap = new Map()
  const bump = (uid, durationSec, answered) => {
    if (!uid) return
    let row = byUserMap.get(uid)
    if (!row) {
      row = {
        userId: uid,
        username: userUsername(uid),
        name: userLabel(uid),
        callCount: 0,
        answeredCount: 0,
        totalDurationSec: 0
      }
      byUserMap.set(uid, row)
    }
    row.callCount += 1
    if (answered) row.answeredCount += 1
    row.totalDurationSec += durationSec
  }

  // userId -> peerId -> stats (each account vs every other account)
  const peerMap = new Map()
  const bumpPeer = (uid, peerId, durationSec, answered) => {
    if (!uid || !peerId || uid === peerId) return
    if (!peerMap.has(uid)) peerMap.set(uid, new Map())
    const peers = peerMap.get(uid)
    let row = peers.get(peerId)
    if (!row) {
      row = {
        userId: uid,
        username: userUsername(uid),
        name: userLabel(uid),
        peerId,
        peerUsername: userUsername(peerId),
        peerName: userLabel(peerId),
        callCount: 0,
        answeredCount: 0,
        totalDurationSec: 0
      }
      peers.set(peerId, row)
    }
    row.callCount += 1
    if (answered) row.answeredCount += 1
    row.totalDurationSec += durationSec
  }

  let totalDurationSec = 0
  let answeredTotal = 0
  for (const s of sessions) {
    const answered = !!s.answeredAt
    const dur = s.durationSec || 0
    totalDurationSec += dur
    if (s.status === 'ended' || (s.status === 'active' && answered)) answeredTotal += 1
    bump(s.a, dur, answered)
    bump(s.b, dur, answered)
    bumpPeer(s.a, s.b, dur, answered)
    bumpPeer(s.b, s.a, dur, answered)
  }

  const byUser = [...byUserMap.values()].sort((a, b) => b.totalDurationSec - a.totalDurationSec || b.callCount - a.callCount)

  const byPeer = [...peerMap.values()]
    .flatMap((peers) => [...peers.values()])
    .sort((a, b) =>
      b.totalDurationSec - a.totalDurationSec
      || a.name.localeCompare(b.name, 'zh')
      || a.peerName.localeCompare(b.peerName, 'zh')
    )

  // Nested: each account with peers list (for expandable views)
  const byUserPeers = byUser.map((u) => ({
    ...u,
    peers: (peerMap.get(u.userId) ? [...peerMap.get(u.userId).values()] : [])
      .sort((a, b) => b.totalDurationSec - a.totalDurationSec || a.peerName.localeCompare(b.peerName, 'zh'))
  }))

  const enriched = sessions.map((s) => ({
    ...s,
    aName: userLabel(s.a),
    bName: userLabel(s.b),
    aUsername: userUsername(s.a),
    bUsername: userUsername(s.b)
  }))

  // Raw events (filtered) for optional timeline
  const events = calls
    .filter((c) => inRange(c.at, fromMs, toMs))
    .slice(-limit)
    .reverse()
    .map((c) => ({
      ...c,
      fromName: userLabel(c.from),
      toName: userLabel(c.to)
    }))

  return {
    sessions: enriched,
    byUser,
    byPeer,
    byUserPeers,
    events,
    summary: {
      callsTotal: sessions.length,
      answeredTotal,
      totalDurationSec,
      from: opts.from || null,
      to: opts.to || null
    }
  }
}

export function listMessageMetaAdmin(limit = 200) {
  const name = (id) => {
    const u = getUserById(id)
    return u ? (u.displayName || u.username) : id
  }
  return activity
    .slice(-limit)
    .reverse()
    .map((m) => ({
      id: m.id,
      from: m.from,
      to: m.to,
      fromName: name(m.from),
      toName: name(m.to),
      kind: m.kind,
      burnMinutes: m.burnMinutes,
      createdAt: m.createdAt,
      expireAt: m.expireAt,
      charCount: Math.max(0, Math.floor(Number(m.charCount) || 0))
      // no ciphertext / plaintext
    }))
}
