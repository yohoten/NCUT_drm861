/* =========================================================
   861 机器学习 · 资料阅读室
   A1 登录门禁：Supabase Auth + 私有 Storage 签名 URL
   ---------------------------------------------------------
   说明：静态 GitHub Pages 无法设置 HttpOnly Cookie，本文件把
   Supabase JWT 交给 supabase-js 持久化（localStorage）。这能挡住
   普通访客，但不能抵御 XSS；真正的强制访问控制仍需边缘后端。
   ========================================================= */
(function () {
  'use strict';

  const rawConfig = window.DRM861_CONFIG || {};
  const config = Object.assign({
    enabled: false,
    supabaseUrl: '',
    supabaseAnonKey: '',
    bucket: 'drm861',
    signedUrlTtl: 300,
    studentEmailDomain: ''
  }, rawConfig);

  const configured = !!(config.supabaseUrl && config.supabaseAnonKey);
  const enabled = config.enabled === true || (config.enabled !== false && configured);

  let client = null;
  let profile = null;
  let acl = new Map();
  let gate = null;
  let form = null;
  let emailInput = null;
  let passwordInput = null;
  let submitBtn = null;
  let magicBtn = null;
  let errorBox = null;
  let configBox = null;
  let bound = false;
  let initializing = true;
  let reloading = false;

  function byId(id) { return document.getElementById(id); }

  function setMessage(message, kind) {
    if (!errorBox) return;
    errorBox.textContent = message || '';
    errorBox.hidden = !message;
    errorBox.className = 'auth-message' + (kind ? ' ' + kind : '');
  }

  function showGate(message, kind) {
    if (!gate) return;
    gate.hidden = false;
    document.body.classList.add('auth-open');
    if (message) setMessage(message, kind || 'error');
    if (form && !form.hidden) {
      window.setTimeout(function () {
        if (emailInput) emailInput.focus();
      }, 80);
    }
  }

  function hideGate() {
    if (!gate) return;
    gate.hidden = true;
    document.body.classList.remove('auth-open');
    setMessage('');
  }

  function setBusy(busy, label) {
    [emailInput, passwordInput, submitBtn, magicBtn].forEach(function (el) {
      if (el) el.disabled = !!busy;
    });
    if (submitBtn) {
      if (!submitBtn.dataset.label) submitBtn.dataset.label = submitBtn.textContent;
      submitBtn.textContent = busy ? (label || '请稍候…') : submitBtn.dataset.label;
    }
  }

  function showConfigError(message) {
    if (form) form.hidden = true;
    if (configBox) {
      configBox.hidden = false;
      configBox.textContent = message;
    }
    showGate('', 'error');
  }

  function normalizeEmail(value) {
    const v = String(value || '').trim();
    if (!v) return '';
    if (v.indexOf('@') !== -1) return v.toLowerCase();
    const domain = String(config.studentEmailDomain || '').trim().replace(/^@+/, '');
    return domain ? (v + '@' + domain).toLowerCase() : '';
  }

  function translateAuthError(error) {
    const message = String((error && error.message) || error || '');
    const lower = message.toLowerCase();
    if (lower.indexOf('invalid login credentials') !== -1) return '邮箱或密码不正确。';
    if (lower.indexOf('email not confirmed') !== -1) return '邮箱尚未验证，请先在邮箱中完成验证。';
    if (lower.indexOf('invalid email') !== -1) return '邮箱格式不正确。';
    if (lower.indexOf('too many requests') !== -1 || lower.indexOf('rate limit') !== -1) return '尝试过于频繁，请稍后再试。';
    if (lower.indexOf('signups not allowed') !== -1) return '该账号尚未开通，请联系管理员。';
    if (lower.indexOf('failed to fetch') !== -1 || lower.indexOf('network') !== -1) return '无法连接认证服务，请检查网络或 Supabase 配置。';
    return message || '登录失败，请稍后再试。';
  }

  async function loadAccess(user) {
    const profileResult = await client
      .from('profiles')
      .select('id,email,display_name,role,status,expires_at')
      .eq('id', user.id)
      .maybeSingle();

    if (profileResult.error) {
      throw new Error('读取用户资料失败：' + profileResult.error.message);
    }
    if (!profileResult.data) {
      throw new Error('账号尚未开通，请联系管理员。');
    }
    if (profileResult.data.status !== 'active') {
      throw new Error('账号已被停用，请联系管理员。');
    }
    if (profileResult.data.expires_at && new Date(profileResult.data.expires_at).getTime() <= Date.now()) {
      throw new Error('账号已过期，请联系管理员续期。');
    }

    profile = Object.assign({}, profileResult.data, {
      email: profileResult.data.email || user.email || ''
    });

    const aclResult = await client
      .from('document_acl')
      .select('document_id,can_view,can_download')
      .eq('user_id', user.id);

    if (aclResult.error) {
      throw new Error('读取文档权限失败：' + aclResult.error.message);
    }

    acl = new Map();
    (aclResult.data || []).forEach(function (row) {
      acl.set(row.document_id, {
        can_view: row.can_view === true,
        can_download: row.can_download === true
      });
    });
    return true;
  }

  function reloadOnce() {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  }

  function bindGate() {
    if (bound) return;
    bound = true;

    form = byId('authForm');
    emailInput = byId('authEmail');
    passwordInput = byId('authPassword');
    submitBtn = byId('authSubmit');
    magicBtn = byId('authMagic');
    errorBox = byId('authError');
    configBox = byId('authConfig');

    if (form) {
      form.addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!client) return;

        const email = normalizeEmail(emailInput ? emailInput.value : '');
        const password = passwordInput ? passwordInput.value : '';

        if (!email) {
          setMessage(config.studentEmailDomain
            ? '请输入邮箱，或输入学号（将自动补全 @' + config.studentEmailDomain + '）。'
            : '请输入邮箱。', 'error');
          if (emailInput) emailInput.focus();
          return;
        }
        if (!password) {
          setMessage('请输入密码。', 'error');
          if (passwordInput) passwordInput.focus();
          return;
        }

        setMessage('');
        setBusy(true, '登录中…');
        try {
          const result = await client.auth.signInWithPassword({ email: email, password: password });
          if (result.error) {
            setMessage(translateAuthError(result.error), 'error');
            setBusy(false);
            return;
          }
          reloadOnce();
        } catch (error) {
          setMessage(translateAuthError(error), 'error');
          setBusy(false);
        }
      });
    }

    if (magicBtn) {
      magicBtn.addEventListener('click', async function () {
        if (!client) return;
        const email = normalizeEmail(emailInput ? emailInput.value : '');
        if (!email) {
          setMessage('请先填写邮箱，再发送登录链接。', 'error');
          if (emailInput) emailInput.focus();
          return;
        }
        setMessage('');
        setBusy(true, '发送中…');
        try {
          const result = await client.auth.signInWithOtp({
            email: email,
            options: {
              emailRedirectTo: window.location.origin + window.location.pathname,
              shouldCreateUser: false
            }
          });
          if (result.error) {
            setMessage(translateAuthError(result.error), 'error');
            setBusy(false);
            return;
          }
          setBusy(false);
          setMessage('登录链接已发送，请到邮箱中打开。', 'ok');
        } catch (error) {
          setMessage(translateAuthError(error), 'error');
          setBusy(false);
        }
      });
    }

    const toggle = byId('authTogglePassword');
    if (toggle && passwordInput) {
      toggle.addEventListener('click', function () {
        const show = passwordInput.type === 'password';
        passwordInput.type = show ? 'text' : 'password';
        toggle.textContent = show ? '隐藏' : '显示';
        toggle.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      });
    }

    [emailInput, passwordInput].forEach(function (input) {
      if (input) {
        input.addEventListener('input', function () {
          if (errorBox && !errorBox.hidden && errorBox.classList.contains('error')) setMessage('');
        });
      }
    });
  }

  async function init() {
    gate = byId('authGate');
    if (!enabled) {
      hideGate();
      initializing = false;
      return { enabled: false, authenticated: true };
    }

    // 门禁启用后不再让搜索引擎索引资料页；旧链接仍需单独清理。
    if (!document.querySelector('meta[name="robots"]')) {
      const robots = document.createElement('meta');
      robots.name = 'robots';
      robots.content = 'noindex,nofollow,noarchive';
      document.head.appendChild(robots);
    }

    bindGate();
    showGate();

    if (!configured) {
      showConfigError('登录功能已开启，但尚未填写 Supabase URL 与 anon key。请编辑 assets/config.js，或先关闭 enabled。');
      initializing = false;
      return { enabled: true, authenticated: false, error: 'not-configured' };
    }

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      showConfigError('supabase-js 未加载，请检查 vendor/supabase/supabase.js。');
      initializing = false;
      return { enabled: true, authenticated: false, error: 'sdk-missing' };
    }

    try {
      client = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'ncut861.auth.v1'
        }
      });
    } catch (error) {
      showConfigError('Supabase 初始化失败：' + translateAuthError(error));
      initializing = false;
      return { enabled: true, authenticated: false, error: 'init-failed' };
    }

    client.auth.onAuthStateChange(function (event) {
      if (event === 'SIGNED_OUT' && !initializing) reloadOnce();
      if (event === 'SIGNED_IN' && !initializing) reloadOnce();
    });

    let session = null;
    try {
      const result = await client.auth.getSession();
      if (result.error) throw result.error;
      session = result.data ? result.data.session : null;
    } catch (error) {
      showGate('无法读取登录状态：' + translateAuthError(error), 'error');
      initializing = false;
      return { enabled: true, authenticated: false, error: 'session-failed' };
    }

    if (!session) {
      initializing = false;
      showGate();
      return { enabled: true, authenticated: false };
    }

    try {
      await loadAccess(session.user);
    } catch (error) {
      initializing = false;
      showGate(error.message || '账号无权访问。', 'error');
      return { enabled: true, authenticated: false, error: 'no-access' };
    }

    initializing = false;
    hideGate();
    recordAudit(null, 'login', null);
    return { enabled: true, authenticated: true, user: session.user, profile: profile };
  }

  function filterDocs(docs) {
    if (!enabled) return docs.slice();
    if (profile && profile.role === 'admin') return docs.slice();
    return docs.filter(function (doc) {
      const row = acl.get(doc.id);
      return !!(row && row.can_view);
    });
  }

  function canDownload(docId) {
    if (!enabled) return true;
    if (profile && profile.role === 'admin') return true;
    const row = acl.get(docId);
    return !!(row && row.can_download);
  }

  async function getDocumentUrl(doc) {
    if (!enabled) return encodeURIComponent(doc.file);
    if (!client || !profile) throw new Error('登录状态已失效，请刷新页面重新登录。');
    const path = doc.storagePath || doc.file;
    const result = await client.storage.from(config.bucket).createSignedUrl(path, Number(config.signedUrlTtl) || 300);
    if (result.error) throw new Error('无法获取文档：' + result.error.message);
    if (!result.data || !result.data.signedUrl) throw new Error('无法获取文档签名地址。');
    return result.data.signedUrl;
  }

  async function recordAudit(documentId, action, page) {
    if (!enabled || !client || !profile) return;
    try {
      await client.from('audit_log').insert({
        user_id: profile.id,
        document_id: documentId || null,
        action: action,
        page: Number.isFinite(page) ? page : null,
        user_agent: String(navigator.userAgent || '').slice(0, 400)
      });
    } catch (error) {
      /* 审计失败不阻塞阅读 */
    }
  }

  async function signOut() {
    if (!client) return;
    try {
      await recordAudit(null, 'logout', null);
      await client.auth.signOut({ scope: 'local' });
    } finally {
      window.location.reload();
    }
  }

  window.DRM861Auth = {
    enabled: enabled,
    configured: configured,
    init: init,
    filterDocs: filterDocs,
    canDownload: canDownload,
    getDocumentUrl: getDocumentUrl,
    recordAudit: recordAudit,
    signOut: signOut,
    getClient: function () { return client; },
    get user() { return profile; },
    get profile() { return profile; },
    get role() { return profile ? profile.role : 'viewer'; }
  };
})();
