;(function () {
  'use strict'

  var CONSENT_KEY = 'cas-chat-ugc-consent-v1'
  var REASON_LABELS = {
    spam: '垃圾信息 / 广告',
    harassment: '骚扰 / 人身攻击',
    illegal: '违法或危险内容',
    sexual: '色情或不雅内容',
    other: '其他'
  }

  function token() {
    try { return localStorage.getItem('cas-chat-token') || '' } catch (e) { return '' }
  }

  function api(path, opts) {
    opts = opts || {}
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {})
    var t = token()
    if (t) headers.Authorization = 'Bearer ' + t
    return fetch(path, Object.assign({}, opts, { headers: headers })).then(function (res) {
      return res.json().catch(function () { return {} }).then(function (body) {
        if (!res.ok) throw new Error((body && body.error) || ('请求失败 ' + res.status))
        return body
      })
    })
  }

  var lastPeerId = null
  var lastIsGroup = false

  document.addEventListener('click', function (ev) {
    var el = ev.target
    if (!el || !el.closest) return
    var userBtn = el.closest('button[data-id]')
    var groupBtn = el.closest('button[data-group-id]')
    if (groupBtn) {
      lastIsGroup = true
      lastPeerId = null
      return
    }
    if (userBtn && userBtn.getAttribute('data-id')) {
      lastIsGroup = false
      lastPeerId = userBtn.getAttribute('data-id')
    }
  }, true)

  function currentPeerId() {
    if (lastPeerId && !lastIsGroup) return lastPeerId
    var btn = document.getElementById('safetyBtn')
    if (btn && btn.getAttribute('data-peer-id')) return btn.getAttribute('data-peer-id')
    var peerTitle = document.getElementById('peerTitle')
    if (peerTitle && peerTitle.getAttribute('data-peer-id')) return peerTitle.getAttribute('data-peer-id')
    var active = document.querySelector('button[data-id].active, .contact.active[data-id], button[data-id][aria-current="true"]')
    if (active) return active.getAttribute('data-id')
    return lastPeerId
  }

  function ensureConsent() {
    var form = document.querySelector('.auth-form, .auth form, #app .auth')
    var submit = document.getElementById('submit')
    if (!submit || document.getElementById('casUgcConsent')) return

    var wrap = document.createElement('label')
    wrap.id = 'casUgcConsent'
    wrap.className = 'cas-ugc-consent'
    wrap.innerHTML =
      '<input type="checkbox" id="casUgcConsentBox" />' +
      '<span>我已阅读并同意 ' +
      '<a href="/terms" target="_blank" rel="noopener">用户协议</a>' +
      ' 与 ' +
      '<a href="/privacy" target="_blank" rel="noopener">隐私政策</a>' +
      '，理解可举报与拉黑不当内容。</span>'

    var err = document.getElementById('err')
    if (err && err.parentNode) err.parentNode.insertBefore(wrap, err)
    else submit.parentNode.insertBefore(wrap, submit)

    try {
      if (localStorage.getItem(CONSENT_KEY) === '1') {
        document.getElementById('casUgcConsentBox').checked = true
      }
    } catch (e) {}

    submit.addEventListener('click', function (ev) {
      var box = document.getElementById('casUgcConsentBox')
      if (!box || box.checked) {
        try { localStorage.setItem(CONSENT_KEY, '1') } catch (e) {}
        return
      }
      ev.preventDefault()
      ev.stopImmediatePropagation()
      var a = document.getElementById('err')
      if (a) {
        a.textContent = '请先阅读并勾选同意用户协议与隐私政策'
        a.classList.remove('ok')
      } else {
        alert('请先阅读并勾选同意用户协议与隐私政策')
      }
    }, true)
  }

  function closeOverlay() {
    var el = document.getElementById('casUgcOverlay')
    if (el) el.remove()
  }

  function openReportSheet(userId) {
    if (!userId) {
      alert('请先打开一个会话')
      return
    }
    closeOverlay()
    var overlay = document.createElement('div')
    overlay.id = 'casUgcOverlay'
    overlay.className = 'cas-ugc-overlay'
    overlay.innerHTML =
      '<div class="cas-ugc-sheet" role="dialog" aria-modal="true">' +
      '<h3>举报用户</h3>' +
      '<p>管理员将在 24 小时内处理。消息为端到端加密，处理以限制账号与阻断通讯为主。</p>' +
      '<label for="casUgcReason">原因</label>' +
      '<select id="casUgcReason">' +
      Object.keys(REASON_LABELS).map(function (k) {
        return '<option value="' + k + '">' + REASON_LABELS[k] + '</option>'
      }).join('') +
      '</select>' +
      '<label for="casUgcNote">补充说明（可选）</label>' +
      '<textarea id="casUgcNote" maxlength="500" placeholder="简要说明发生了什么"></textarea>' +
      '<div class="cas-ugc-sheet-actions">' +
      '<button type="button" class="cas-ugc-cancel" id="casUgcCancel">取消</button>' +
      '<button type="button" class="cas-ugc-submit" id="casUgcSubmit">提交举报</button>' +
      '</div></div>'
    document.body.appendChild(overlay)
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeOverlay()
    })
    document.getElementById('casUgcCancel').onclick = closeOverlay
    document.getElementById('casUgcSubmit').onclick = function () {
      var reason = document.getElementById('casUgcReason').value
      var note = document.getElementById('casUgcNote').value
      api('/api/reports', {
        method: 'POST',
        body: JSON.stringify({ reportedUserId: userId, reason: reason, note: note })
      }).then(function () {
        closeOverlay()
        alert('已提交举报，管理员将尽快处理')
      }).catch(function (err) {
        alert(err.message || '举报失败')
      })
    }
  }

  function doBlock(userId) {
    if (!userId) {
      alert('请先打开一个会话')
      return
    }
    if (!confirm('确定拉黑该用户？拉黑后双方将无法互见与私信。')) return
    api('/api/blocks', {
      method: 'POST',
      body: JSON.stringify({ userId: userId })
    }).then(function () {
      alert('已拉黑')
      // Soft refresh contacts by reloading shell list state
      try {
        var back = document.getElementById('backBtn')
        if (back) back.click()
      } catch (e) {}
      setTimeout(function () {
        location.reload()
      }, 250)
    }).catch(function (err) {
      alert(err.message || '拉黑失败')
    })
  }

  function ensureThreadActions() {
    if (!token()) return
    var title = document.getElementById('peerTitle')
    if (!title) return
    if (lastIsGroup) {
      var stale = document.getElementById('casUgcActions')
      if (stale) stale.remove()
      return
    }
    if (document.getElementById('casUgcActions')) return
    // 1:1 threads expose safety/call controls; require a remembered peer id
    var looksDm = !!(document.getElementById('safetyBtn') || document.getElementById('callBtn'))
    if (!looksDm || !currentPeerId()) return

    var wrap = document.createElement('span')
    wrap.id = 'casUgcActions'
    wrap.className = 'cas-ugc-actions'
    wrap.innerHTML =
      '<button type="button" id="casUgcReportBtn">举报</button>' +
      '<button type="button" id="casUgcBlockBtn" class="cas-ugc-danger">拉黑</button>'
    title.parentNode.insertBefore(wrap, title.nextSibling)

    document.getElementById('casUgcReportBtn').onclick = function () {
      openReportSheet(currentPeerId())
    }
    document.getElementById('casUgcBlockBtn').onclick = function () {
      doBlock(currentPeerId())
    }
  }

  function ensureAccountMenuLinks() {
    var sheet = document.querySelector('.sheet')
    if (!sheet || document.getElementById('casUgcTermsLink')) return
    // Only on account menu (has logout)
    if (!document.getElementById('logoutBtn') && !sheet.querySelector('#logoutBtn, [data-sheet="profile"]')) return

    var terms = document.createElement('button')
    terms.type = 'button'
    terms.id = 'casUgcTermsLink'
    terms.className = 'cas-ugc-menu-item'
    terms.textContent = '用户协议与隐私政策'
    terms.onclick = function () { window.open('/terms', '_blank', 'noopener') }

    var logout = document.getElementById('logoutBtn')
    if (logout && logout.parentNode) logout.parentNode.insertBefore(terms, logout)
    else sheet.appendChild(terms)
  }

  function tick() {
    ensureConsent()
    ensureThreadActions()
    ensureAccountMenuLinks()
  }

  function boot() {
    tick()
    var root = document.getElementById('app') || document.body
    var obs = new MutationObserver(function () { tick() })
    obs.observe(root, { childList: true, subtree: true })
    setInterval(tick, 2000)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot)
  } else {
    boot()
  }
})()
