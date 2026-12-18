/* =========================================================
   861 资料阅读室 · 管理后台
   依赖 auth.js 暴露的 Supabase client；所有写操作受 RLS 约束。
   ========================================================= */
(function () {
  'use strict';

  const auth = window.DRM861Auth;
  const ACTION_LABELS = { open: '打开', download: '下载', logout: '退出', login: '登录' };

  let client = null;
  let me = null;
  let users = [];
  let docs = [];
  let acl = [];
  let audit = [];
  let toastTimer = null;

  function el(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmtDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleString('zh-CN', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' });
  }

  function toast(message) {
    const node = el('adminToast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { node.classList.remove('is-visible'); }, 3000);
  }

  function fatal(title, text) {
    const app = el('adminApp');
    const box = el('adminFatal');
    if (app) app.hidden = true;
    if (box) box.hidden = false;
    if (el('adminFatalTitle')) el('adminFatalTitle').textContent = title;
    if (el('adminFatalText')) el('adminFatalText').textContent = text || '';
  }

  function errorText(error) {
    return (error && error.message) ? error.message : '未知错误';
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    if (!button.dataset.label) button.dataset.label = button.textContent;
    button.disabled = !!busy;
    button.textContent = busy ? (label || '保存中…') : button.dataset.label;
  }

  function bindTabs() {
    const tabs = Array.prototype.slice.call(document.querySelectorAll('[data-admin-tab]'));
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        const name = tab.dataset.adminTab;
        tabs.forEach(function (item) {
          const active = item === tab;
          item.classList.toggle('is-active', active);
          item.setAttribute('aria-selected', active ? 'true' : 'false');
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-admin-pane]'), function (pane) {
          pane.hidden = pane.dataset.adminPane !== name;
        });
        if (name === 'audit') loadAudit();
      });
    });
  }

  async function loadUsers() {
    const result = await client
      .from('profiles')
      .select('id,email,display_name,role,status,expires_at,created_at')
      .order('created_at', { ascending: true });
    if (result.error) throw result.error;
    users = result.data || [];
  }

  async function loadDocs() {
    const result = await client
      .from('documents')
      .select('id,title,pages')
      .order('title', { ascending: true });
    if (result.error) throw result.error;
    docs = result.data || [];
  }

  async function loadAcl() {
    const result = await client
      .from('document_acl')
      .select('user_id,document_id,can_view,can_download');
    if (result.error) throw result.error;
    acl = result.data || [];
  }

  async function loadAudit() {
    if (!client) return;
    const body = el('auditBody');
    if (body) body.innerHTML = '<tr><td colspan="5" class="admin-empty">正在读取…</td></tr>';
    const result = await client
      .from('audit_log')
      .select('id,user_id,document_id,action,page,created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    if (result.error) {
      if (body) body.innerHTML = '<tr><td colspan="5" class="admin-empty">读取失败：' + esc(result.error.message) + '</td></tr>';
      return;
    }
    audit = result.data || [];
    renderAudit();
  }

  function renderUsers() {
    const body = el('usersBody');
    if (!body) return;
    if (!users.length) {
      body.innerHTML = '<tr><td colspan="6" class="admin-empty">暂无用户。请先在 Supabase Authentication 中创建。</td></tr>';
      return;
    }

    body.innerHTML = users.map(function (user) {
      const isMe = me && user.id === me.id;
      return '<tr data-user-row="' + esc(user.id) + '">' +
        '<td><strong>' + esc(user.display_name || user.email || '未命名') + '</strong>' +
          '<small>' + esc(user.email || '') + (isMe ? ' · 我' : '') + '</small></td>' +
        '<td><select data-role aria-label="角色">' +
          '<option value="viewer"' + (user.role === 'viewer' ? ' selected' : '') + '>只读</option>' +
          '<option value="admin"' + (user.role === 'admin' ? ' selected' : '') + '>管理员</option>' +
        '</select></td>' +
        '<td><select data-status aria-label="状态">' +
          '<option value="active"' + (user.status === 'active' ? ' selected' : '') + '>正常</option>' +
          '<option value="disabled"' + (user.status === 'disabled' ? ' selected' : '') + '>停用</option>' +
        '</select></td>' +
        '<td class="admin-muted">' + esc(fmtDate(user.expires_at)) + '</td>' +
        '<td class="admin-muted">' + esc(fmtDate(user.created_at)) + '</td>' +
        '<td><button class="btn" type="button" data-save-user="' + esc(user.id) + '">保存</button></td>' +
      '</tr>';
    }).join('');
  }

  async function saveUser(userId, button) {
    const row = document.querySelector('[data-user-row="' + CSS.escape(userId) + '"]');
    if (!row) return;
    const role = row.querySelector('[data-role]').value;
    const status = row.querySelector('[data-status]').value;

    if (me && userId === me.id && (role !== 'admin' || status !== 'active')) {
      toast('不能降级或停用当前登录的管理员账号。');
      return;
    }

    setBusy(button, true);
    const result = await client.from('profiles').update({ role: role, status: status }).eq('id', userId);
    setBusy(button, false);
    if (result.error) {
      toast('保存失败：' + errorText(result.error));
      return;
    }
    const user = users.find(function (item) { return item.id === userId; });
    if (user) { user.role = role; user.status = status; }
    toast('用户设置已保存。');
  }

  function renderAclUsers() {
    const select = el('aclUser');
    if (!select) return;
    const current = select.value;
    select.innerHTML = users.map(function (user) {
      return '<option value="' + esc(user.id) + '">' + esc((user.display_name || user.email || user.id) + ' · ' + user.email) + '</option>';
    }).join('');
    if (current && users.some(function (user) { return user.id === current; })) {
      select.value = current;
    }
  }

  function aclRow(userId, docId) {
    return acl.find(function (row) { return row.user_id === userId && row.document_id === docId; });
  }

  function renderAcl() {
    const body = el('aclBody');
    const select = el('aclUser');
    if (!body || !select) return;
    const userId = select.value;
    if (!userId) {
      body.innerHTML = '<tr><td colspan="4" class="admin-empty">请选择用户。</td></tr>';
      return;
    }
    if (!docs.length) {
      body.innerHTML = '<tr><td colspan="4" class="admin-empty">documents 表为空，请先运行上传脚本。</td></tr>';
      return;
    }

    body.innerHTML = docs.map(function (doc) {
      const row = aclRow(userId, doc.id) || {};
      const view = row.can_view === true;
      const download = row.can_download === true;
      return '<tr data-acl-row="' + esc(doc.id) + '">' +
        '<td><strong>' + esc(doc.title) + '</strong><small>' + esc(doc.id) + '</small></td>' +
        '<td class="admin-muted">' + esc(doc.pages) + ' 页</td>' +
        '<td><input type="checkbox" data-acl-view="' + esc(doc.id) + '"' + (view ? ' checked' : '') + ' aria-label="可查看 ' + esc(doc.title) + '"></td>' +
        '<td><input type="checkbox" data-acl-download="' + esc(doc.id) + '"' + (download ? ' checked' : '') + (view ? '' : ' disabled') + ' aria-label="可下载 ' + esc(doc.title) + '"></td>' +
      '</tr>';
    }).join('');
  }

  async function saveAcl(button) {
    const select = el('aclUser');
    const userId = select ? select.value : '';
    if (!userId) { toast('请选择用户。'); return; }

    const rows = [];
    docs.forEach(function (doc) {
      const view = document.querySelector('[data-acl-view="' + CSS.escape(doc.id) + '"]');
      const download = document.querySelector('[data-acl-download="' + CSS.escape(doc.id) + '"]');
      if (view && view.checked) {
        rows.push({
          user_id: userId,
          document_id: doc.id,
          can_view: true,
          can_download: !!(download && download.checked)
        });
      }
    });

    setBusy(button, true, '保存中…');
    const deleted = await client.from('document_acl').delete().eq('user_id', userId);
    if (deleted.error) {
      setBusy(button, false);
      toast('保存失败：' + errorText(deleted.error));
      return;
    }
    if (rows.length) {
      const inserted = await client.from('document_acl').insert(rows);
      if (inserted.error) {
        setBusy(button, false);
        toast('写入权限失败：' + errorText(inserted.error));
        return;
      }
    }
    setBusy(button, false);
    await loadAcl();
    renderAcl();
    toast('已保存 ' + rows.length + ' 份资料的权限。');
  }

  function renderAudit() {
    const body = el('auditBody');
    if (!body) return;
    if (!audit.length) {
      body.innerHTML = '<tr><td colspan="5" class="admin-empty">暂无审计记录。</td></tr>';
      return;
    }
    const userMap = new Map(users.map(function (user) { return [user.id, user]; }));
    const docMap = new Map(docs.map(function (doc) { return [doc.id, doc]; }));

    body.innerHTML = audit.map(function (row) {
      const user = userMap.get(row.user_id);
      const doc = docMap.get(row.document_id);
      return '<tr>' +
        '<td class="admin-muted">' + esc(fmtDate(row.created_at)) + '</td>' +
        '<td>' + esc(user ? (user.display_name || user.email) : (row.user_id || '—')) + '</td>' +
        '<td><span class="admin-action">' + esc(ACTION_LABELS[row.action] || row.action) + '</span></td>' +
        '<td>' + esc(doc ? doc.title : (row.document_id || '—')) + '</td>' +
        '<td class="admin-muted">' + esc(row.page == null ? '—' : row.page) + '</td>' +
      '</tr>';
    }).join('');
  }

  async function refreshAll() {
    try {
      await Promise.all([loadUsers(), loadDocs(), loadAcl()]);
      el('adminUserCount').textContent = String(users.length);
      el('adminDocCount').textContent = String(docs.length);
      renderUsers();
      renderAclUsers();
      renderAcl();
      await loadAudit();
    } catch (error) {
      fatal('读取管理数据失败', errorText(error));
    }
  }

  function bindActions() {
    const usersBody = el('usersBody');
    if (usersBody) {
      usersBody.addEventListener('click', function (event) {
        const button = event.target.closest('[data-save-user]');
        if (!button) return;
        saveUser(button.dataset.saveUser, button);
      });
    }

    const aclUser = el('aclUser');
    if (aclUser) aclUser.addEventListener('change', renderAcl);

    const aclBody = el('aclBody');
    if (aclBody) {
      aclBody.addEventListener('change', function (event) {
        const view = event.target.closest('[data-acl-view]');
        if (!view) return;
        const id = view.dataset.aclView;
        const download = document.querySelector('[data-acl-download="' + CSS.escape(id) + '"]');
        if (download) {
          download.disabled = !view.checked;
          if (!view.checked) download.checked = false;
        }
      });
    }

    const saveAclBtn = el('saveAcl');
    if (saveAclBtn) saveAclBtn.addEventListener('click', function () { saveAcl(saveAclBtn); });

    const refreshUsers = el('refreshUsers');
    if (refreshUsers) refreshUsers.addEventListener('click', refreshAll);

    const refreshAudit = el('refreshAudit');
    if (refreshAudit) refreshAudit.addEventListener('click', loadAudit);
  }

  async function init() {
    if (!auth) {
      fatal('认证模块未加载', '请检查 assets/auth.js 是否存在。');
      return;
    }

    let state;
    try {
      state = await auth.init();
    } catch (error) {
      fatal('认证初始化失败', errorText(error));
      return;
    }

    if (!state || !state.enabled) {
      fatal('登录功能未启用', '请先在 assets/config.js 中填写 Supabase URL 与 anon key，并将 enabled 设为 true。');
      return;
    }
    if (!state.authenticated) return;

    if (auth.role !== 'admin') {
      fatal('需要管理员权限', '当前账号是只读账号，不能进入管理后台。');
      return;
    }

    client = auth.getClient();
    me = auth.profile;
    if (!client || !me) {
      fatal('无法连接数据服务', 'Supabase 客户端未初始化。');
      return;
    }

    el('adminApp').hidden = false;
    el('adminWho').textContent = me.email || me.display_name || '';
    bindTabs();
    bindActions();
    await refreshAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { void init(); });
  } else {
    void init();
  }
})();
