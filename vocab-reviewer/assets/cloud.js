// ============================================================
// 云同步模块 - GitHub Gist（零配置，只需 GitHub Token）
// ============================================================

const CLOUD_CONFIG_KEY = 'vocab_cloud_config';
const CLOUD_LAST_SYNC_KEY = 'vocab_last_sync';
const GIST_FILENAME = 'vocab-data.json';
const GIST_DESCRIPTION = 'Vocab Reviewer Sync Data';

var cloudUser = null;

// ---- 配置管理 ----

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
  cloudUser = null;
}

function isCloudEnabled() {
  var cfg = getCloudConfig();
  return cfg && cfg.githubToken;
}

// ---- GitHub API 请求 ----

function ghRequest(method, url, body) {
  var cfg = getCloudConfig();
  if (!cfg || !cfg.githubToken) {
    return Promise.reject(new Error('云同步未配置'));
  }

  var headers = {
    'Authorization': 'Bearer ' + cfg.githubToken,
    'Accept': 'application/vnd.github.v3+json',
    'Content-Type': 'application/json'
  };

  return fetch(url, {
    method: method,
    headers: headers,
    body: body ? JSON.stringify(body) : undefined
  }).then(function(resp) {
    if (!resp.ok) {
      return resp.text().then(function(text) {
        var errMsg = 'GitHub API 错误 (' + resp.status + ')';
        try {
          var err = JSON.parse(text);
          errMsg = err.message || errMsg;
        } catch (e) {
          if (text) errMsg = text.substring(0, 100);
        }
        throw new Error(errMsg);
      });
    }
    if (resp.status === 204) return null;
    return resp.json();
  });
}

// ---- 获取用户信息 ----

function ghGetUser() {
  return ghRequest('GET', 'https://api.github.com/user').then(function(user) {
    cloudUser = user;
    return user;
  });
}

// ---- Gist 操作 ----

// 获取已有的同步 Gist
function getSyncGist() {
  return ghRequest('GET', 'https://api.github.com/gists?per_page=100').then(function(gists) {
    return gists.find(function(g) {
      return g.description === GIST_DESCRIPTION;
    });
  });
}

// 创建新的同步 Gist
function createSyncGist(data) {
  var body = {
    description: GIST_DESCRIPTION,
    public: false,
    files: {}
  };
  body.files[GIST_FILENAME] = {
    content: JSON.stringify(data)
  };
  return ghRequest('POST', 'https://api.github.com/gists', body);
}

// 更新已有的同步 Gist
function updateSyncGist(gistId, data) {
  var body = {
    description: GIST_DESCRIPTION,
    files: {}
  };
  body.files[GIST_FILENAME] = {
    content: JSON.stringify(data)
  };
  return ghRequest('PATCH', 'https://api.github.com/gists/' + gistId, body);
}

// 从 Gist 读取数据
function readSyncGist(gistId) {
  return ghRequest('GET', 'https://api.github.com/gists/' + gistId).then(function(gist) {
    var file = gist.files[GIST_FILENAME];
    if (!file) return null;
    try {
      return JSON.parse(file.content);
    } catch (e) {
      return null;
    }
  }).catch(function(err) {
    throw err;
  }).finally(function() {
    _syncing = false;
  });
}

// ---- 同步逻辑 ----

var _syncing = false; // 防止递归

function syncAll() {
  if (!isCloudEnabled()) {
    return Promise.reject(new Error('云同步未启用'));
  }

  // 防止递归：syncAll 内部调 saveData 会触发 autoSync 再次调 syncAll
  if (_syncing) return Promise.resolve(null);
  _syncing = true;

  return ghGetUser().then(function() {
    return getSyncGist();
  }).then(function(existingGist) {
    var localItems = loadData();
    var localReviewLog = loadReviewLog();

    if (existingGist) {
      // 已有 Gist，读取云端数据并合并
      return readSyncGist(existingGist.id).then(function(cloudData) {
        var cloudItems = (cloudData && cloudData.items) || [];
        var cloudReviewLog = (cloudData && cloudData.reviewLog) || {};

        // 合并词条（以本地为优先）
        var mergedItems = {};
        localItems.forEach(function(item) { mergedItems[item.id] = item; });
        cloudItems.forEach(function(item) {
          if (!mergedItems[item.id]) {
            mergedItems[item.id] = item;
          }
        });

        // 合并复习记录
        var mergedReviewLog = {};
        Object.keys(localReviewLog).forEach(function(k) { mergedReviewLog[k] = localReviewLog[k]; });
        Object.keys(cloudReviewLog).forEach(function(k) {
          if (!mergedReviewLog[k]) mergedReviewLog[k] = cloudReviewLog[k];
        });

        var mergedItemsArr = Object.values(mergedItems);
        var syncData = {
          items: mergedItemsArr,
          reviewLog: mergedReviewLog,
          syncedAt: new Date().toISOString()
        };

        // 推送合并后的数据到云端
        return updateSyncGist(existingGist.id, syncData).then(function() {
          saveData(mergedItemsArr);
          saveReviewLog(mergedReviewLog);
          localStorage.setItem(CLOUD_LAST_SYNC_KEY, new Date().toISOString());
          return { items: mergedItemsArr.length, reviewLog: Object.keys(mergedReviewLog).length };
        });
      });
    } else {
      // 首次同步，直接创建 Gist
      var syncData = {
        items: localItems,
        reviewLog: localReviewLog,
        syncedAt: new Date().toISOString()
      };

      return createSyncGist(syncData).then(function(gist) {
        var cfg = getCloudConfig();
        cfg.gistId = gist.id;
        saveCloudConfig(cfg);
        localStorage.setItem(CLOUD_LAST_SYNC_KEY, new Date().toISOString());
        return { items: localItems.length, reviewLog: Object.keys(localReviewLog).length };
      });
    }
  });
}

// ---- 云端状态显示 ----

function renderCloudStatus() {
  var statusEl = document.getElementById('cloudStatus');
  if (!statusEl) return;

  var cfg = getCloudConfig();
  var lastSync = localStorage.getItem(CLOUD_LAST_SYNC_KEY);

  if (!cfg || !cfg.githubToken) {
    statusEl.innerHTML = '<span style="color:var(--muted);">☁ 未开启云同步</span>';
    return;
  }

  if (cloudUser) {
    var timeStr = lastSync ? new Date(lastSync).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }) : '从未同步';
    statusEl.innerHTML = '<span style="color:var(--success);">✓ 已连接 · ' + (cloudUser.login || 'GitHub') + ' · ' + timeStr + '</span>';
  } else {
    statusEl.innerHTML = '<span style="color:var(--accent4);">☁ 已配置，验证中...</span>';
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
  if (cfg && cfg.githubToken && cloudUser) {
    statusHtml = '<div style="background:rgba(86,212,160,0.1);border:1px solid rgba(86,212,160,0.3);border-radius:8px;padding:0.8rem;margin-bottom:1rem;">';
    statusHtml += '<div style="color:var(--success);font-weight:600;">✓ 已连接 GitHub</div>';
    statusHtml += '<div style="font-size:0.8rem;color:var(--muted);margin-top:0.2rem;">' + (cloudUser.login || '') + ' · ' + (cloudUser.avatar_url ? '<img src="' + cloudUser.avatar_url + '" style="width:20px;height:20px;border-radius:50%;vertical-align:middle;margin-left:4px;">' : '') + '</div>';
    statusHtml += '</div>';
  } else if (cfg && cfg.githubToken) {
    statusHtml = '<div style="background:rgba(255,184,108,0.1);border:1px solid rgba(255,184,108,0.3);border-radius:8px;padding:0.8rem;margin-bottom:1rem;">';
    statusHtml += '<div style="color:var(--accent4);font-weight:600;">⚙ 已配置 Token，点击验证连接</div>';
    statusHtml += '</div>';
  } else {
    statusHtml = '<div style="background:var(--bg);border:1px solid var(--rule);border-radius:8px;padding:0.8rem;margin-bottom:1rem;">';
    statusHtml += '<div style="color:var(--muted);font-size:0.85rem;">填入你的 GitHub Personal Access Token 即可启用云同步。<br>数据将保存在你 GitHub 账号下的私有 Gist 中。</div>';
    statusHtml += '</div>';
  }

  content.innerHTML = statusHtml +
    '<div style="margin-bottom:1rem;">' +
    '  <div style="font-size:0.8rem;font-weight:600;color:var(--ink);margin-bottom:0.4rem;">GitHub Token</div>' +
    '  <input type="password" class="form-input" id="cloudToken" placeholder="ghp_xxxxxxxxxxxx" value="' + (cfg ? (cfg.githubToken || '') : '') + '">' +
    '</div>' +
    '<div style="display:flex;gap:0.5rem;margin-bottom:1.2rem;">' +
    '  <button class="btn btn-primary btn-sm" onclick="saveCloudToken()">验证并保存</button>' +
    '  <button class="btn btn-sm" style="background:var(--bg3);color:var(--muted);" onclick="clearCloudSettings()">断开连接</button>' +
    '</div>' +
    '<div style="border-top:1px solid var(--rule);padding-top:1rem;">' +
    '  <button class="btn btn-success btn-block" onclick="doSyncAll()">立即同步所有数据</button>' +
    '  <div style="font-size:0.75rem;color:var(--muted);margin-top:0.5rem;text-align:center;">数据存储在你的 GitHub 私有 Gist 中，完全私密</div>' +
    '</div>' +
    '<div style="border-top:1px solid var(--rule);margin-top:1rem;padding-top:0.8rem;font-size:0.75rem;color:var(--muted);line-height:1.6;">' +
    '  <strong style="color:var(--ink);">没有 Token？</strong><br>' +
    '  打开 <a href="https://github.com/settings/tokens/new" target="_blank" style="color:var(--accent);">github.com/settings/tokens/new</a><br>' +
    '  Note 随便填 → Expiration 选 30 天 → 勾选 <code style="background:var(--bg);padding:1px 4px;border-radius:3px;">gist</code> → 生成' +
    '</div>';
}

function saveCloudToken() {
  var token = document.getElementById('cloudToken').value.trim();
  if (!token) {
    showToast('请填写 GitHub Token', 'warn');
    return;
  }
  if (!token.startsWith('ghp_') && !token.startsWith('github_pat_')) {
    showToast('Token 格式不正确，应以 ghp_ 或 github_pat_ 开头', 'warn');
    return;
  }

  var cfg = getCloudConfig() || {};
  cfg.githubToken = token;
  delete cfg.gistId; // 重新验证
  saveCloudConfig(cfg);

  showToast('正在验证...', 'info');
  ghGetUser().then(function(user) {
    cloudUser = user;
    showToast('连接成功！' + user.login, 'success');
    renderCloudStatus();
    renderCloudPanel();
    // 验证成功后自动同步
    return syncAll();
  }).then(function(r) {
    if (r) showToast('同步完成！' + r.items + ' 条词条', 'success');
    renderCloudStatus();
    renderCloudPanel();
  }).catch(function(err) {
    // 区分验证失败和同步失败
    if (!cloudUser) {
      showToast('验证失败：' + err.message, 'warn');
      clearCloudConfig();
    } else {
      showToast('同步失败：' + err.message, 'warn');
    }
    renderCloudStatus();
    renderCloudPanel();
  });
}

function doSyncAll() {
  if (!isCloudEnabled()) {
    showToast('请先填入 GitHub Token', 'warn');
    return;
  }
  syncAll().then(function(r) {
    showToast('同步完成！' + r.items + ' 条词条', 'success');
    renderCloudStatus();
    renderCloudPanel();
  }).catch(function(err) {
    showToast('同步失败：' + err.message, 'warn');
  });
}

// ---- 自动同步（保存数据后触发）----

function autoSync() {
  if (!isCloudEnabled()) return;

  if (autoSync._timer) clearTimeout(autoSync._timer);
  autoSync._timer = setTimeout(function() {
    syncAll().catch(function() { /* 静默失败 */ });
  }, 3000);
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
    ghGetUser().then(function() {
      renderCloudStatus();
      // 启动时自动同步
      return syncAll();
    }).then(function() {
      renderAll();
      renderCloudStatus();
    }).catch(function() {
      renderCloudStatus();
    });
  } else {
    renderCloudStatus();
  }
}
