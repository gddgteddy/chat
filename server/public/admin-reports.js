;(function () {
  'use strict'

  var REASON_LABELS = {
    spam: '垃圾广告',
    harassment: '骚扰攻击',
    illegal: '违法危险',
    sexual: '色情不雅',
    other: '其他'
  }

  function findAdminToken() {
    try {
      return localStorage.getItem('we-chat-admin-token') || ''
    } catch (e) {
      return ''
    }
  }

  function api(path, opts) {
    opts = opts || {}
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {})
    var t = findAdminToken()
    if (t) headers.Authorization = 'Bearer ' + t
    return fetch(path, Object.assign({}, opts, { headers: headers })).then(function (res) {
      return res.json().catch(function () { return {} }).then(function (body) {
        if (!res.ok) throw new Error((body && body.error) || ('请求失败 ' + res.status))
        return body
      })
    })
  }

  function ensurePanel() {
    if (document.getElementById('casAdminReports')) return
    var app = document.getElementById('app')
    if (!app) return

    var panel = document.createElement('section')
    panel.id = 'casAdminReports'
    panel.style.cssText = 'max-width:1100px;margin:16px auto 32px;padding:0 16px;'
    panel.innerHTML =
      '<div style="background:#fff;border:1px solid #d7dee6;border-radius:14px;padding:16px 18px;">' +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">' +
      '<div><h2 style="margin:0;font-size:18px;color:#0b1f33;">举报队列（UGC）</h2>' +
      '<p style="margin:6px 0 0;color:#5b6b7c;font-size:13px;">目标 24 小时内处理。处理方式：驳回举报，或拒绝被举报账号。</p></div>' +
      '<button type="button" id="casAdminReportsRefresh" style="border:0;background:#0b1f33;color:#fff;border-radius:10px;padding:8px 12px;font-weight:600;cursor:pointer;">刷新</button>' +
      '</div>' +
      '<div id="casAdminReportsBody" style="margin-top:14px;overflow:auto;"></div>' +
      '</div>'
    app.appendChild(panel)
    document.getElementById('casAdminReportsRefresh').onclick = loadReports
    loadReports()
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function loadReports() {
    var body = document.getElementById('casAdminReportsBody')
    if (!body) return
    if (!findAdminToken()) {
      body.innerHTML = '<p style="color:#5b6b7c;font-size:13px;">登录管理后台后将自动加载举报。</p>'
      return
    }
    body.innerHTML = '<p style="color:#5b6b7c;font-size:13px;">加载中…</p>'
    api('/api/admin/reports').then(function (data) {
      var rows = (data && data.reports) || []
      if (!rows.length) {
        body.innerHTML = '<p style="color:#5b6b7c;font-size:13px;">暂无举报。</p>'
        return
      }
      var html = '<table style="width:100%;border-collapse:collapse;font-size:13px;">' +
        '<thead><tr style="text-align:left;color:#5b6b7c;">' +
        '<th style="padding:8px 6px;">时间</th><th>举报人</th><th>被举报</th><th>原因</th><th>说明</th><th>状态</th><th>操作</th>' +
        '</tr></thead><tbody>'
      rows.forEach(function (r) {
        html += '<tr style="border-top:1px solid #e8eef4;vertical-align:top;">' +
          '<td style="padding:8px 6px;white-space:nowrap;">' + esc((r.createdAt || '').replace('T', ' ').slice(0, 19)) + '</td>' +
          '<td style="padding:8px 6px;">' + esc(r.reporterName || r.reporterId) + '</td>' +
          '<td style="padding:8px 6px;">' + esc(r.reportedName || r.reportedUserId) +
          (r.reportedStatus ? ' <span style="color:#5b6b7c;">(' + esc(r.reportedStatus) + ')</span>' : '') + '</td>' +
          '<td style="padding:8px 6px;">' + esc(REASON_LABELS[r.reason] || r.reason) + '</td>' +
          '<td style="padding:8px 6px;max-width:220px;">' + esc(r.note || '—') + '</td>' +
          '<td style="padding:8px 6px;">' + esc(r.status) + '</td>' +
          '<td style="padding:8px 6px;white-space:nowrap;">' +
          (r.status === 'open'
            ? '<button type="button" data-act="dismiss" data-id="' + esc(r.id) + '" style="margin-right:6px;">驳回</button>' +
              '<button type="button" data-act="reject" data-id="' + esc(r.id) + '" style="color:#9b2c2c;">拒绝账号</button>'
            : esc(r.action || '已处理')) +
          '</td></tr>'
      })
      html += '</tbody></table>'
      body.innerHTML = html
      body.querySelectorAll('button[data-act]').forEach(function (btn) {
        btn.onclick = function () {
          var id = btn.getAttribute('data-id')
          var act = btn.getAttribute('data-act')
          var rejectUser = act === 'reject'
          if (rejectUser && !confirm('确认拒绝被举报账号？对方将无法登录。')) return
          api('/api/admin/reports/' + encodeURIComponent(id), {
            method: 'PATCH',
            body: JSON.stringify({
              status: rejectUser ? 'actioned' : 'dismissed',
              rejectUser: rejectUser,
              action: rejectUser ? 'rejected-account' : 'dismissed'
            })
          }).then(loadReports).catch(function (err) {
            alert(err.message || '处理失败')
          })
        }
      })
    }).catch(function (err) {
      body.innerHTML = '<p style="color:#9b2c2c;font-size:13px;">' + esc(err.message || '加载失败') + '</p>'
    })
  }

  function boot() {
    ensurePanel()
    var app = document.getElementById('app') || document.body
    var obs = new MutationObserver(function () { ensurePanel() })
    obs.observe(app, { childList: true, subtree: true })
    setInterval(function () {
      if (findAdminToken() && document.getElementById('casAdminReportsBody')) {
        // keep quiet; manual refresh available
      } else {
        ensurePanel()
      }
    }, 3000)
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot)
  else boot()
})()
