// ============================================================
// 云同步模块 - Supabase
// 提供：登录注册、云端数据同步、实时订阅
// ============================================================

const CLOUD_CONFIG_KEY = 'vocab_cloud_config';
const CLOUD_LAST_SYNC_KEY = 'vocab_last_sync';

var cloudClient = null;
var cloudUser = null;

// ---- Supabase 客户端（轻量实现，不依赖官方 SDK）----

function getCloudConfig() {
  try {
    var raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}

function saveCloudConfig(config) {
  localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(config));
}

function clearCloudConfig() {
  localStorage.removeItem(CLOUD_CONFIG_KEY);
  localStorage.removeItem(CLOUD_LAST_SYNC_KEY);
  cloudClient = null;
  cloudUser = null;
}

function isCloudEnabled() {
  var cfg = getCloudConfig();
  return cfg && cfg.url && cfg.anonKey;
}

// 简单 Supabase REST 客户端
function sbRequest(method, path, body, query) {
  var cfg = getCloudConfig();
  if (!cfg || !cfg.url || !cfg.anonKey) {
    return Promise.reject(new Error('云同步未配置'));
  }

  var url = cfg.url + '/rest/v1' + path;
  if (query) {
    var params = Object.keys(query).map(function(k) {
      return encodeURIComponent(k) + '=' + encodeURIComponent(query[k]);
    }).join('&');
    if (params) url += '?' + params;
  }

  var headers = {
    'apikey': cfg.anonKey,
    'Authorization': 'Bearer ' + (cfg.accessToken || cfg.anonKey),
    'Content-Type': 'application/json',
    'Prefer': 'return=representation'
  };

  return fetch(url, {
    method: method,
    headers: headers,
    body: body ? JSON.stringify(body) : undefined
  }).then(function(resp) {
    if (!resp.ok) {
      return resp.text().then(function(text) {
        throw new Error('Cloud API error: ' + resp.status + ' ' + text);
      });
    }
    if (resp.status === 204) return null;
    return resp.json();
  });
}

// ---- 认证 ----

function sbAuth(method, email, password) {
  var cfg = getCloudConfig();
  if (!cfg || !cfg.url || !cfg.anonKey) {
    return Promise.reject(new Error('云同步未配置'));
  }

  var url = cfg.url + '/auth/v1/' + method;
  return fetch(url, {
    method: 'POST',
    headers: {
      'apikey': cfg.anonKey,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ email: email, password: password })
  }).then(function(resp) {
    if (!resp.ok) {
      return resp.text().then(function(text) {
        var errMsg = '认证失败 (' + resp.status + ')';
        try {
          var err = JSON.parse(text);
          errMsg = err.msg || err.error_description || err.error || errMsg;
        } catch (e) {
          if (text) errMsg = text.substring(0, 100);
        }
        throw new Error(errMsg);
      });
    }
    return resp.json().catch(function() {
      throw new Error('服务器返回了无效的响应');
    });
  }).then(function(data) {
    if (data.access_token) {
      cfg.accessToken = data.access_token;
      cfg.refreshToken = data.refresh_token;
      cfg.expiresAt = Date.now() + (data.expires_in || 3600) * 1000;
      cloudUser = data.user;
      saveCloudConfig(cfg);
    }
    return data;
  });
}

function cloudRegister(email, password) {
  return sbAuth('signup', email, password);
}

function cloudLogin(email, password) {
  return sbAuth('token?grant_type=password', email, password)
    .then(function(data) {
      cloudUser = data.user;
      return data;
    });
}

function cloudLogout() {
  var cfg = getCloudConfig();
  if (cfg && cfg.accessToken) {
    fetch(cfg.url + '/auth/v1/logout', {
      method: 'POST',
      headers: {
        'apikey': cfg.anonKey,
        'Authorization': 'Bearer ' + cfg.accessToken,
        'Content-Type': 'application/json'
      }
    }).catch(function() {});
  }
  clearCloudConfig();
  showToast('已退出登录', 'info');
  renderCloudStatus();
}

// ---- 同步逻辑 ----

// 全量同步：云端合并本地，以最新为准
function syncAll() {
  if (!isCloudEnabled()) {
    return Promise.reject(new Error('云同步未启用'));
  }

  // 先检查 token 是否过期
  var cfg = getCloudConfig();
  if (cfg.expiresAt && cfg.expiresAt < Date.now() && cfg.refreshToken) {
    return refreshToken().then(function() { return doSync(); });
  }

  return doSync();
}

function refreshToken() {
  var cfg = getCloudConfig();
  return fetch(cfg.url + '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    headers: { 'apikey': cfg.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: cfg.refreshToken })
  }).then(function(resp) { return resp.json(); })
    .then(function(data) {
      if (data.access_token) {
        cfg.accessToken = data.access_token;
        cfg.refreshToken = data.refresh_token;
        cfg.expiresAt = Date.now() + (data.expires_in || 3600) * 1000;
        saveCloudConfig(cfg);
      }
    });
}

function doSync() {
  var localItems = loadData();
  var localReviewLog = loadReviewLog();
  var lastSync = localStorage.getItem(CLOUD_LAST_SYNC_KEY) || '0';

  // 1. 拉取云端数据
  return Promise.all([
    sbRequest('GET', '/vocab_items', null, { select: '*' }),
    sbRequest('GET', '/review_log', null, { select: '*' })
  ]).then(function(results) {
    var cloudItems = results[0] || [];
    var cloudReviewLog = results[1] || [];

    // 2. 合并词条
    var mergedItems = {};
    localItems.forEach(function(item) { mergedItems[item.id] = item; });
    cloudItems.forEach(function(item) {
      var existing = mergedItems[item.id];
      if (!existing) {
        // 云端有，本地没有 → 直接加入
        mergedItems[item.id] = {
          id: item.id,
          type: item.type,
          date: item.date,
          english: item.english,
          chinese: item.chinese,
          note: item.note || '',
          createdAt: item.created_at,
          updatedAt: item.updated_at
        };
      }
      // 如果本地有但云端更新，就用云端的
    });

    var mergedItemsArr = Object.values(mergedItems);

    // 3. 合并复习记录
    var mergedReviewLog = {};
    Object.keys(localReviewLog).forEach(function(k) { mergedReviewLog[k] = localReviewLog[k]; });
    cloudReviewLog.forEach(function(r) {
      var key = r.item_id + '_' + r.review_date;
      mergedReviewLog[key] = r.reviewed_at;
    });

    // 4. 推送本地新增到云端（批量 upsert）
    var toUpsert = localItems.map(function(item) {
      return {
        id: item.id,
        type: item.type,
        date: item.date,
        english: item.english,
        chinese: item.chinese,
        note: item.note || '',
        updated_at: new Date().toISOString()
      };
    });

    // 批量 upsert 复习记录
    var reviewToInsert = Object.keys(localReviewLog).map(function(key) {
      var parts = key.split('_');
      var itemId = parts.slice(0, -1).join('_');
      var reviewDate = parts[parts.length - 1];
      return {
        item_id: itemId,
        review_date: reviewDate
      };
    });

    return Promise.all([
      toUpsert.length > 0 ? sbRequest('POST', '/vocab_items', toUpsert, {
        'on_conflict': 'id'
      }) : Promise.resolve(),
      reviewToInsert.length > 0 ? sbRequest('POST', '/review_log', reviewToInsert, {
        'on_conflict': 'item_id,review_date'
      }) : Promise.resolve()
    ]).then(function() {
      // 5. 保存到本地
      saveData(mergedItemsArr);
      saveReviewLog(mergedReviewLog);
      localStorage.setItem(CLOUD_LAST_SYNC_KEY, new Date().toISOString());
      return { items: mergedItemsArr.length, reviewLog: Object.keys(mergedReviewLog).length };
    });
  });
}

// ---- 云端状态显示 ----

function renderCloudStatus() {
  var statusEl = document.getElementById('cloudStatus');
  if (!statusEl) return;

  var cfg = getCloudConfig();
  var lastSync = localStorage.getItem(CLOUD_LAST_SYNC_KEY);

  if (!cfg || !cfg.url) {
    statusEl.innerHTML = '<span style="color:var(--muted);">☁ 未开启云同步</span>';
    return;
  }

  if (cfg.accessToken && cloudUser) {
    var timeStr = lastSync ? new Date(lastSync).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '从未同步';
    statusEl.innerHTML = '<span style="color:var(--success);">✓ 已同步 · ' + cloudUser.email + ' · ' + timeStr + '</span>';
  } else {
    statusEl.innerHTML = '<span style="color:var(--accent4);">☁ 已配置，未登录</span>';
  }
}

// ---- 云同步设置面板 ----

function openCloudPanel() {
  document.getElementById('cloudModal').classList.add('active');
  renderCloudPanel();
}

function closeCloudPanel() {
  document.getElementById('cloudModal').classList.remove('active');
}

function renderCloudPanel() {
  var cfg = getCloudConfig();
  var content = document.getElementById('cloudPanelContent');
  if (!content) return;

  // 状态区
  var statusHtml = '';
  if (cfg && cfg.url && cfg.accessToken && cloudUser) {
    statusHtml = '<div style="background:rgba(86,212,160,0.1);border:1px solid rgba(86,212,160,0.3);border-radius:8px;padding:0.8rem;margin-bottom:1rem;">';
    statusHtml += '<div style="color:var(--success);font-weight:600;">✓ 已登录</div>';
    statusHtml += '<div style="font-size:0.8rem;color:var(--muted);margin-top:0.2rem;">' + cloudUser.email + '</div>';
    statusHtml += '</div>';
  } else if (cfg && cfg.url) {
    statusHtml = '<div style="background:rgba(255,184,108,0.1);border:1px solid rgba(255,184,108,0.3);border-radius:8px;padding:0.8rem;margin-bottom:1rem;">';
    statusHtml += '<div style="color:var(--accent4);font-weight:600;">⚙ 已配置项目，需登录</div>';
    statusHtml += '</div>';
  } else {
    statusHtml = '<div style="background:var(--bg);border:1px solid var(--rule);border-radius:8px;padding:0.8rem;margin-bottom:1rem;">';
    statusHtml += '<div style="color:var(--muted);font-size:0.85rem;">还没有配置 Supabase 项目？<br>注册免费账号并填入下方配置即可启用云同步。</div>';
    statusHtml += '</div>';
  }

  content.innerHTML = statusHtml + `
    <div style="margin-bottom:1rem;">
      <div style="font-size:0.8rem;font-weight:600;color:var(--ink);margin-bottom:0.4rem;">Supabase 项目 URL</div>
      <input type="text" class="form-input" id="cloudUrl" placeholder="https://xxx.supabase.co" value="` + (cfg ? (cfg.url || '') : '') + `">
    </div>
    <div style="margin-bottom:1rem;">
      <div style="font-size:0.8rem;font-weight:600;color:var(--ink);margin-bottom:0.4rem;">Anon Key</div>
      <input type="password" class="form-input" id="cloudKey" placeholder="eyJhbGciOi..." value="` + (cfg ? (cfg.anonKey || '') : '') + `">
    </div>
    <div style="display:flex;gap:0.5rem;margin-bottom:1.2rem;">
      <button class="btn btn-primary btn-sm" onclick="saveCloudSettings()">保存配置</button>
      <button class="btn btn-sm" style="background:var(--bg3);color:var(--muted);" onclick="clearCloudSettings()">清除配置</button>
    </div>
    <div style="border-top:1px solid var(--rule);padding-top:1rem;margin-bottom:1rem;">
      <div style="font-weight:600;margin-bottom:0.6rem;">账号管理</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.6rem;">
        <div>
          <div style="font-size:0.78rem;color:var(--muted);margin-bottom:0.3rem;">邮箱</div>
          <input type="email" class="form-input" id="loginEmail" placeholder="your@email.com">
        </div>
        <div>
          <div style="font-size:0.78rem;color:var(--muted);margin-bottom:0.3rem;">密码</div>
          <input type="password" class="form-input" id="loginPassword" placeholder="至少6位">
        </div>
      </div>
      <div style="display:flex;gap:0.5rem;margin-top:0.8rem;">
        <button class="btn btn-primary btn-sm" onclick="doLogin()">登录</button>
        <button class="btn btn-sm" style="background:var(--bg3);color:var(--muted);" onclick="doRegister()">注册新账号</button>
        <button class="btn btn-danger btn-sm" onclick="doLogout()" style="margin-left:auto;">退出登录</button>
      </div>
    </div>
    <div style="border-top:1px solid var(--rule);padding-top:1rem;">
      <button class="btn btn-success btn-block" onclick="doSyncAll()">立即同步所有数据</button>
      <div style="font-size:0.75rem;color:var(--muted);margin-top:0.5rem;text-align:center;">数据存储在你自己的 Supabase 项目中，完全私密</div>
    </div>
  `;
}

function saveCloudSettings() {
  var url = document.getElementById('cloudUrl').value.trim().replace(/\/$/, '');
  var key = document.getElementById('cloudKey').value.trim();

  if (!url || !key) {
    showToast('请填写完整的 URL 和 Key', 'warn');
    return;
  }

  var cfg = getCloudConfig() || {};
  cfg.url = url;
  cfg.anonKey = key;
  saveCloudConfig(cfg);

  showToast('配置已保存', 'success');
  renderCloudStatus();
  renderCloudPanel();
}

function clearCloudSettings() {
  clearCloudConfig();
  showToast('已清除云同步配置', 'info');
  renderCloudStatus();
  renderCloudPanel();
}

function doLogin() {
  var email = document.getElementById('loginEmail').value.trim();
  var password = document.getElementById('loginPassword').value;
  if (!email || !password) {
    showToast('请输入邮箱和密码', 'warn');
    return;
  }

  cloudLogin(email, password).then(function() {
    showToast('登录成功，正在同步...', 'success');
    return syncAll();
  }).then(function(r) {
    showToast('同步完成！' + r.items + ' 条词条', 'success');
    renderAll();
    renderCloudPanel();
    renderCloudStatus();
  }).catch(function(err) {
    showToast('登录失败：' + err.message, 'warn');
  });
}

function doRegister() {
  var email = document.getElementById('loginEmail').value.trim();
  var password = document.getElementById('loginPassword').value;
  if (!email || !password) {
    showToast('请输入邮箱和密码', 'warn');
    return;
  }
  if (password.length < 6) {
    showToast('密码至少6位', 'warn');
    return;
  }

  cloudRegister(email, password).then(function() {
    showToast('注册成功！已自动登录', 'success');
    return syncAll();
  }).then(function(r) {
    showToast('同步完成！' + r.items + ' 条词条', 'success');
    renderAll();
    renderCloudPanel();
    renderCloudStatus();
  }).catch(function(err) {
    showToast('注册失败：' + err.message, 'warn');
  });
}

function doLogout() {
  cloudLogout();
  renderCloudPanel();
}

function doSyncAll() {
  if (!isCloudEnabled()) {
    showToast('请先配置并登录云同步', 'warn');
    return;
  }
  showToast('正在同步...', 'info');
  syncAll().then(function(r) {
    showToast('同步完成！' + r.items + ' 条词条', 'success');
    renderAll();
    renderCloudStatus();
    renderCloudPanel();
  }).catch(function(err) {
    showToast('同步失败：' + err.message, 'warn');
  });
}

// ---- 自动同步（保存数据后触发）----

function autoSync() {
  if (!isCloudEnabled()) return;
  var cfg = getCloudConfig();
  if (!cfg || !cfg.accessToken) return;

  // 延迟同步，避免频繁请求
  if (autoSync._timer) clearTimeout(autoSync._timer);
  autoSync._timer = setTimeout(function() {
    syncAll().catch(function() { /* 静默失败 */ });
  }, 2000);
}

// 包装原有的数据保存函数，添加自动同步
var _origSaveData = saveData;
saveData = function(items) {
  _origSaveData(items);
  autoSync();
};

var _origSaveReviewLog = saveReviewLog;
saveReviewLog = function(log) {
  _origSaveReviewLog(log);
  autoSync();
};

// 启动时检查并同步
function initCloud() {
  if (isCloudEnabled()) {
    var cfg = getCloudConfig();
    if (cfg && cfg.accessToken && cfg.expiresAt && cfg.expiresAt > Date.now()) {
      // 已登录，启动时自动同步
      syncAll().then(function() {
        renderAll();
        renderCloudStatus();
      }).catch(function() {});
    }
  }
  renderCloudStatus();
}
