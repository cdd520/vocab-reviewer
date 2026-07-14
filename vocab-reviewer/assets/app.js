// ============================================================
// 英语词汇收集与遗忘曲线复习 - 核心逻辑
// ============================================================

const STORAGE_KEY = 'vocab_reviewer_data';
const REVIEW_LOG_KEY = 'vocab_reviewer_review_log';

// 遗忘曲线间隔（天）
const FORGETTING_CURVE_INTERVALS = [0, 1, 2, 4, 7, 15, 30];

// ---- 数据层 ----

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

function saveData(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function loadReviewLog() {
  try {
    const raw = localStorage.getItem(REVIEW_LOG_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function saveReviewLog(log) {
  localStorage.setItem(REVIEW_LOG_KEY, JSON.stringify(log));
}

// ---- 工具函数 ----

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + days);
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function daysDiff(dateStr1, dateStr2) {
  const d1 = new Date(dateStr1 + 'T00:00:00');
  const d2 = new Date(dateStr2 + 'T00:00:00');
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

function formatDate(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return (d.getMonth() + 1) + '/' + d.getDate();
}

function formatDateFull(dateStr) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
}

function isSentence(text) {
  return text.includes(' ') && text.length > 10;
}

// ---- 自动翻译 ----

// 内置常见词典（单词）
const DICT = {
  'ubiquitous': '无处不在的，普遍存在的',
  'resilience': '韧性，恢复力，适应力',
  'pragmatic': '务实的，实用主义的',
  'meticulous': '一丝不苟的，细致的',
  'eloquent': '雄辩的，有说服力的',
  'ambiguous': '模棱两可的，含糊的',
  'perpetual': '永恒的，持续的',
  'ephemeral': '短暂的，转瞬即逝的',
  'serendipity': '意外发现的惊喜，机缘巧合',
  'tenacious': '坚韧的，顽强的',
  'benevolent': '仁慈的，善意的',
  'diligent': '勤奋的，勤勉的',
  'gratitude': '感激，感恩',
  'integrity': '正直，诚实，完整性',
  'versatile': '多才多艺的，多用途的',
  'contemplate': '沉思，深思',
  'persevere': '坚持不懈',
  'articulate': '清晰表达的，口齿伶俐的',
  'innovative': '创新的，革新的',
  'compassion': '同情心，怜悯',
  'authentic': '真实的，正宗的',
  'inevitable': '不可避免的',
  'coherent': '连贯的，一致的',
  'profound': '深刻的，深远的',
  'resilient': '有韧性的，能恢复的',
  'volatile': '不稳定的，易变的',
  'conundrum': '难题，谜题',
  'unprecedented': '史无前例的',
  'nuance': '细微差别',
  'scrutinize': '仔细审查',
  'exemplify': '作为典范，例示',
  'alleviate': '减轻，缓解',
  'elaborate': '详尽阐述，精心制作',
  'formidable': '令人敬畏的，强大的',
  'impeccable': '无可挑剔的',
  'inadvertent': '无意的，不经意的',
  'magnitude': '巨大，重要性',
  'paradigm': '范式，典范',
  'quintessential': '典型的，精髓的',
  'repercussion': '反响，后果',
  'substantiate': '证实，证明',
  'tangible': '有形的，可触摸的',
  'unanimous': '一致的，全体同意的',
  'vindicate': '证明正确，为…平反',
  'warrant': '保证，授权，搜查令',
  'yield': '产出，屈服',
  'converge': '汇聚，趋同',
  'deteriorate': '恶化，退化',
  'fluctuate': '波动，起伏',
  'hypothesis': '假设，假说',
  'mundane': '平凡的，世俗的',
  'prominent': '突出的，著名的',
  'scrutiny': '仔细检查，审查',
  'threshold': '门槛，临界点',
  'adversity': '逆境，困境',
  'advocate': '提倡，倡导者',
  'autonomy': '自主权，自治',
  'catalyst': '催化剂，促进因素',
  'deference': '顺从，敬意',
  'empathy': '共情，同理心',
  'fervent': '热情的，热烈的',
  'gratify': '使满足，使高兴',
  'harness': '利用，驾驭',
  'impartial': '公正的，无偏见的',
  'jurisdiction': '管辖权，司法权',
  'legitimate': '合法的，正当的',
  'meticulous': '一丝不苟的',
  'nostalgia': '怀旧，乡愁',
  'obsessive': '强迫性的，过度的',
  'pessimistic': '悲观的',
  'redundant': '多余的，冗余的',
  'skeptical': '怀疑的',
  'tentative': '试探性的，暂定的',
  'unanimous': '全体一致的',
  'vulnerable': '脆弱的，易受伤的',
  'whimsical': '异想天开的，古怪的',
  'zealous': '热情的，狂热的',
  'abundant': '丰富的，充裕的',
  'beneath': '在…之下',
  'comprehensive': '全面的，综合的',
  'discipline': '纪律，学科',
  'endeavor': '努力，尝试',
  'facilitate': '促进，使便利',
  'generate': '产生，生成',
  'hierarchy': '等级制度，层次结构',
  'implement': '实施，执行',
  'jeopardize': '危及，损害',
  'kinetic': '运动的，动力的',
  'legislation': '立法，法规',
  'manifest': '显现，表明',
  'negotiate': '谈判，协商',
  'obligate': '使有义务',
  'prioritize': '优先考虑',
  'reluctant': '不情愿的',
  'simultaneously': '同时地',
  'transparent': '透明的，坦率的',
  'unprecedented': '前所未有的',
  'volatile': '不稳定的',
  'widespread': '广泛的',
  'aesthetic': '美学的，审美的',
  'bureaucracy': '官僚主义，官僚体制',
  'collaboration': '合作，协作',
  'deterioration': '恶化，退化',
  'entrepreneur': '企业家',
  'foundation': '基础，基金会',
  'geopolitical': '地缘政治的',
  'homogeneous': '同质的',
  'infrastructure': '基础设施',
  'jurisdiction': '管辖权',
  'landscape': '风景，格局',
  'monopoly': '垄断',
  'neutrality': '中立',
  'optimistic': '乐观的',
  'propaganda': '宣传',
  'quarantine': '隔离',
  'regulation': '规章，管理',
  'speculation': '推测，投机',
  'trajectory': '轨道，轨迹',
  'utilitarian': '实用的，功利主义的',
  'validation': '验证，确认',
  'consolidate': '巩固，合并',
  'deterrent': '威慑物',
  'embargo': '禁运',
  'feasible': '可行的',
  'hierarchy': '层级，等级',
  'interim': '临时的，过渡的',
  'jurisdiction': '司法管辖',
  'legitimacy': '合法性',
  'mitigate': '减轻，缓和',
  'nomenclature': '命名法，术语',
  'oversight': '监督，疏忽',
  'precedent': '先例',
  'reconcile': '调和，和解',
  'stipulate': '规定，约定',
  'tangible': '切实的，有形的',
  'undermine': '暗中破坏',
  'viable': '可行的',
  'withstand': '承受，经受住',
  'ambiguous': '模棱两可的',
  'compelling': '引人注目的，令人信服的',
  'contempt': '轻蔑，蔑视',
  'discrepancy': '差异，不一致',
  'eloquence': '口才，雄辩',
  'formidable': '可怕的，强大的',
  'gregarious': '爱交际的',
  'hypothesis': '假说，假设',
  'intuition': '直觉',
  'jeopardy': '危险，困境',
  'lucrative': '有利可图的',
  'meticulous': '仔细的',
  'nostalgic': '怀旧的',
  'obscure': '晦涩的，模糊的',
  'perseverance': '毅力，坚持',
  'quaint': '古雅的',
  'resilience': '韧性',
  'scrutinize': '细察',
  'tenacious': '坚韧的',
  'unprecedented': '空前的',
  'vivacious': '活泼的',
  'wary': '警惕的',
  'yearn': '渴望',
  'zealous': '热情的'
};

function autoTranslate() {
  var english = document.getElementById('inputEnglish').value.trim();
  var hint = document.getElementById('translateHint');
  if (!english) {
    showToast('请先输入英文内容', 'warn');
    return;
  }

  hint.textContent = '正在翻译...';
  hint.className = 'translate-hint visible loading';

  var lower = english.toLowerCase().replace(/[^a-z\s]/g, '');
  var lowerOrig = english.toLowerCase();

  // 先查词典（单词精确匹配）
  if (DICT[lowerOrig]) {
    document.getElementById('inputChinese').value = DICT[lowerOrig];
    hint.textContent = '已从词典匹配翻译';
    hint.className = 'translate-hint visible';
    return;
  }
  // 去标点再查
  var cleanWord = lowerOrig.replace(/[^a-z]/g, '');
  if (DICT[cleanWord]) {
    document.getElementById('inputChinese').value = DICT[cleanWord];
    hint.textContent = '已从词典匹配翻译';
    hint.className = 'translate-hint visible';
    return;
  }

  // 句子拆词查词典
  var words = lowerOrig.split(/\s+/);
  var translated = [];
  var hasDictMatch = false;
  words.forEach(function(w) {
    var cw = w.replace(/[^a-z]/g, '');
    if (DICT[cw]) {
      translated.push(DICT[cw]);
      hasDictMatch = true;
    } else if (DICT[w]) {
      translated.push(DICT[w]);
      hasDictMatch = true;
    } else {
      translated.push(w);
    }
  });

  if (hasDictMatch && translated.length > 0) {
    document.getElementById('inputChinese').value = translated.join('；');
    hint.textContent = '已基于词典逐词翻译，建议检查修改';
    hint.className = 'translate-hint visible';
    return;
  }

  // 尝试在线翻译 (MyMemory API - 免费，无需API Key)
  hint.textContent = '正在在线翻译...';
  hint.className = 'translate-hint visible loading';
  translateOnline(english, hint);
}

function translateOnline(english, hint) {
  var url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(english) + '&langpair=en|zh-CN';
  var controller = new AbortController();
  var timeout = setTimeout(function() { controller.abort(); }, 5000);

  fetch(url, { signal: controller.signal })
    .then(function(resp) { return resp.json(); })
    .then(function(data) {
      clearTimeout(timeout);
      if (data.responseStatus === 200 && data.responseData && data.responseData.translatedText) {
        var translated = data.responseData.translatedText;
        // MyMemory 有时返回大写原文表示无法翻译
        if (translated.toUpperCase() === english.toUpperCase() || translated.length < 1) {
          tryBrowserTranslate(english, hint);
        } else {
          document.getElementById('inputChinese').value = translated;
          hint.textContent = '已在线翻译，建议检查修改';
          hint.className = 'translate-hint visible';
        }
      } else {
        tryBrowserTranslate(english, hint);
      }
    })
    .catch(function() {
      clearTimeout(timeout);
      tryBrowserTranslate(english, hint);
    });
}

function tryBrowserTranslate(english, hint) {
  // 使用浏览器 Web Translation API (Chrome 131+)
  if ('translation' in navigator && navigator.translation) {
    navigator.translation.createTranslator({
      sourceLanguage: 'en',
      targetLanguage: 'zh'
    }).then(function(translator) {
      return translator.translate(english);
    }).then(function(result) {
      document.getElementById('inputChinese').value = result;
      hint.textContent = '已自动翻译，建议检查修改';
      hint.className = 'translate-hint visible';
    }).catch(function() {
      fallbackTranslate(english, hint);
    });
  } else {
    fallbackTranslate(english, hint);
  }
}

function fallbackTranslate(english, hint) {
  hint.textContent = '未找到翻译，请手动填写中文释义';
  hint.className = 'translate-hint visible';
  showToast('词典中未找到该词条，请手动填写', 'warn');
}

// ---- 遗忘曲线复习逻辑 ----

function getReviewSchedule(learnDate) {
  return FORGETTING_CURVE_INTERVALS.map(function(interval) {
    return addDays(learnDate, interval);
  });
}

function getItemsToReview(today) {
  const items = loadData();
  const reviewLog = loadReviewLog();
  const todayItems = [];

  items.forEach(function(item) {
    const schedule = getReviewSchedule(item.date);
    // 找到当前应该在哪一轮复习
    let currentRound = -1;
    for (let i = 0; i < schedule.length; i++) {
      if (schedule[i] <= today) {
        currentRound = i;
      } else {
        break;
      }
    }
    if (currentRound < 0) return; // 还没到第一次复习时间

    const reviewKey = item.id + '_' + schedule[currentRound];
    // 检查这轮是否已经复习过
    if (reviewLog[reviewKey]) return;

    todayItems.push({
      item: item,
      reviewDate: schedule[currentRound],
      round: currentRound,
      totalRounds: schedule.length,
      learnDate: item.date
    });
  });

  return todayItems;
}

function markItemReviewed(itemId, reviewDate) {
  const reviewLog = loadReviewLog();
  reviewLog[itemId + '_' + reviewDate] = todayStr();
  saveReviewLog(reviewLog);
}

function markAllReviewed() {
  const today = todayStr();
  const toReview = getItemsToReview(today);
  toReview.forEach(function(r) {
    markItemReviewed(r.item.id, r.reviewDate);
  });
  showToast('已标记 ' + toReview.length + ' 条为已复习', 'success');
  renderAll();
}

// ---- Toast通知 ----

function showToast(msg, type) {
  type = type || 'info';
  var container = document.getElementById('toastContainer');
  var toast = document.createElement('div');
  toast.className = 'toast ' + type;
  var icons = { success: '✓', info: 'ℹ', warn: '⚠' };
  toast.innerHTML = '<span>' + (icons[type] || '') + '</span> ' + msg;
  container.appendChild(toast);
  setTimeout(function() {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s';
    setTimeout(function() { toast.remove(); }, 300);
  }, 2500);
}

// ---- 添加词条 ----

function addItem() {
  var type = document.getElementById('inputType').value;
  var date = document.getElementById('inputDate').value;
  var english = document.getElementById('inputEnglish').value.trim();
  var chinese = document.getElementById('inputChinese').value.trim();
  var note = document.getElementById('inputNote').value.trim();

  if (!english || !chinese) {
    showToast('请填写英文内容和中文释义', 'warn');
    return;
  }
  if (!date) {
    showToast('请选择日期', 'warn');
    return;
  }

  var items = loadData();
  items.push({
    id: Date.now() + '_' + Math.random().toString(36).substr(2, 6),
    type: type,
    date: date,
    english: english,
    chinese: chinese,
    note: note,
    createdAt: new Date().toISOString()
  });

  saveData(items);

  // 清空表单
  document.getElementById('inputEnglish').value = '';
  document.getElementById('inputChinese').value = '';
  document.getElementById('inputNote').value = '';

  showToast('添加成功！', 'success');
  renderAll();
}

function batchAdd() {
  var text = document.getElementById('batchInput').value.trim();
  if (!text) {
    showToast('请输入批量内容', 'warn');
    return;
  }

  var lines = text.split('\n').filter(function(l) { return l.trim(); });
  var items = loadData();
  var batchDate = document.getElementById('inputDate').value || todayStr();
  var count = 0;

  // 交替行格式：奇数行英文，偶数行中文
  for (var i = 0; i + 1 < lines.length; i += 2) {
    var english = lines[i].trim();
    var chinese = lines[i + 1].trim();
    if (english && chinese) {
      var type = isSentence(english) ? 'sentence' : 'word';
      items.push({
        id: Date.now() + '_' + Math.random().toString(36).substr(2, 6) + '_' + i,
        type: type,
        date: batchDate,
        english: english,
        chinese: chinese,
        note: '',
        createdAt: new Date().toISOString()
      });
      count++;
    }
  }

  if (count > 0) {
    saveData(items);
    document.getElementById('batchInput').value = '';
    showToast('成功导入 ' + count + ' 条词条！', 'success');
    renderAll();
  } else {
    showToast('未能解析任何词条，请确保英文和中文交替排列', 'warn');
  }
}

// ---- 删除词条 ----

function deleteItem(id) {
  var items = loadData();
  items = items.filter(function(item) { return item.id !== id; });
  saveData(items);
  showToast('已删除', 'info');
  renderAll();
}

// 从复习面板删除词条（并移出不认识队列）
function deleteFromReview(itemId) {
  var el = document.getElementById('review_' + itemId);
  if (el) {
    el.style.transition = 'all 0.3s';
    el.style.opacity = '0';
    el.style.transform = 'translateX(20px)';
  }
  // 同时从 notKnownQueue 移除
  notKnownQueue = notKnownQueue.filter(function(r) { return r.item.id !== itemId; });
  setTimeout(function() {
    deleteItem(itemId);
    // 如果不认识队列有剩余，重新渲染
    if (notKnownQueue.length > 0) {
      renderNotKnownQueue();
    }
  }, 300);
}

// 从不认识队列中删除
function deleteFromUnknownQueue(idx) {
  var r = notKnownQueue[idx];
  if (!r) return;
  var el = document.getElementById('review_unknown_' + idx);
  if (el) {
    el.style.transition = 'all 0.3s';
    el.style.opacity = '0';
    el.style.transform = 'translateX(20px)';
  }
  setTimeout(function() {
    deleteItem(r.item.id);
    notKnownQueue.splice(idx, 1);
    if (notKnownQueue.length === 0) {
      renderReviewPanel();
    } else {
      renderNotKnownQueue();
    }
  }, 300);
}

// ---- 日期筛选清除 ----

function clearDateFilter() {
  document.getElementById('browseDateFrom').value = '';
  document.getElementById('browseDateTo').value = '';
  renderBrowseTable();
}

// ---- 日期快捷选择 ----

function renderDateChips() {
  var items = loadData();
  var datesMap = {};
  items.forEach(function(item) { datesMap[item.date] = true; });
  var dates = Object.keys(datesMap).sort().reverse();

  var container = document.getElementById('dateChips');
  if (!container) return;

  var activeFrom = document.getElementById('browseDateFrom').value;
  var activeTo = document.getElementById('browseDateTo').value;

  var html = '';
  dates.forEach(function(date) {
    var isActive = (activeFrom === date && activeTo === date);
    var label = formatDate(date);
    html += '<span class="date-chip' + (isActive ? ' active' : '') + '" onclick="pickDateChip(\'' + date + '\')">' + label + '</span>';
  });

  if (dates.length > 0) {
    container.innerHTML = html;
  } else {
    container.innerHTML = '';
  }
}

function pickDateChip(date) {
  var fromEl = document.getElementById('browseDateFrom');
  var toEl = document.getElementById('browseDateTo');

  // 如果已经选了这个日期，取消选择
  if (fromEl.value === date && toEl.value === date) {
    fromEl.value = '';
    toEl.value = '';
  } else {
    fromEl.value = date;
    toEl.value = date;
  }
  renderBrowseTable();
}

// ---- Tab切换 ----

function switchTab(name) {
  document.querySelectorAll('.tab-btn').forEach(function(btn) { btn.classList.remove('active'); });
  document.querySelectorAll('.panel').forEach(function(p) { p.classList.remove('active'); });
  document.getElementById('panel-' + name).classList.add('active');
  event.target.classList.add('active');

  if (name === 'stats') {
    renderStats();
  }
  if (name === 'browse') {
    renderBrowseTable();
  }
}

// ---- 渲染：浏览表格 ----

function renderBrowseTable() {
  var items = loadData();
  var search = (document.getElementById('searchInput').value || '').toLowerCase().trim();
  var dateFrom = document.getElementById('browseDateFrom').value;
  var dateTo = document.getElementById('browseDateTo').value;
  var wrap = document.getElementById('browseTableWrap');

  if (search) {
    items = items.filter(function(item) {
      return item.english.toLowerCase().includes(search) ||
             item.chinese.toLowerCase().includes(search);
    });
  }
  if (dateFrom) {
    items = items.filter(function(item) { return item.date >= dateFrom; });
  }
  if (dateTo) {
    items = items.filter(function(item) { return item.date <= dateTo; });
  }

  // 渲染日期快捷选择
  renderDateChips();

  if (items.length === 0) {
    wrap.innerHTML = '<div class="empty-state"><div class="empty-icon">📖</div><p>' +
      (search ? '未找到匹配词条' : '还没有词条，快去添加吧！') + '</p></div>';
    return;
  }

  // 按日期分组
  var groups = {};
  items.sort(function(a, b) { return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt); });

  items.forEach(function(item) {
    if (!groups[item.date]) groups[item.date] = [];
    groups[item.date].push(item);
  });

  var html = '';
  Object.keys(groups).sort(function(a, b) { return b.localeCompare(a); }).forEach(function(date) {
    html += '<div class="date-group-header"><span>' + formatDateFull(date) + '</span><span>' + groups[date].length + ' 条</span></div>';
    groups[date].forEach(function(item) {
      var typeLabel = item.type === 'word' ? '<span class="td-type type-word">单词</span>' : '<span class="td-type type-sentence">句子</span>';
      html += '<tr>' +
        '<td>' + typeLabel + '</td>' +
        '<td class="td-english">' + escapeHtml(item.english) + '</td>' +
        '<td>' + escapeHtml(item.chinese) + '</td>' +
        '<td style="color:var(--muted);font-size:0.78rem;max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="' + escapeHtml(item.note || '') + '">' + escapeHtml(item.note || '-') + '</td>' +
        '<td><div class="action-btns"><button class="btn btn-danger btn-sm" onclick="deleteItem(\'' + item.id + '\')">删除</button></div></td>' +
        '</tr>';
    });
  });

  wrap.innerHTML = '<table><thead><tr><th>类型</th><th>英文</th><th>中文</th><th>备注</th><th>操作</th></tr></thead><tbody>' + html + '</tbody></table>';
}

// 间隔标签和颜色映射
const INTERVAL_LABELS = ['当天', '+1天', '+2天', '+4天', '+7天', '+15天', '+30天'];
const INTERVAL_COLORS = ['var(--accent)', 'var(--accent)', '#8eb2ff', 'var(--accent4)', 'var(--accent2)', 'var(--danger)', '#9a6cff'];

function getIntervalTag(round) {
  var label = INTERVAL_LABELS[round] || ('+' + FORGETTING_CURVE_INTERVALS[round] + '天');
  var color = INTERVAL_COLORS[round] || 'var(--muted)';
  return '<span class="interval-tag" style="background:' + color + '18;color:' + color + ';border:1px solid ' + color + '44;padding:1px 8px;border-radius:12px;font-size:0.72rem;font-weight:700;font-family:GeistMono,monospace;">' + label + '</span>';
}

// 当前复习会话的不认识队列（内存中，不持久化）
var notKnownQueue = [];

function dontKnowItem(itemId) {
  var el = document.getElementById('review_' + itemId);
  if (el) {
    el.classList.add('item-removed');
  }

  // 找到对应数据，加入不认识队列
  var today = todayStr();
  var toReview = getItemsToReview(today);
  var target = toReview.find(function(r) { return r.item.id === itemId; });
  if (target) {
    notKnownQueue.push(target);
  }

  // 更新进度
  var remaining = getItemsToReview(today).length - notKnownQueue.length;
  if (remaining < 0) remaining = 0;
  var totalOriginal = parseInt(document.getElementById('reviewCount').textContent) || toReview.length;
  var done = totalOriginal - remaining - notKnownQueue.length;
  if (done < 0) done = 0;
  var progressEl = document.getElementById('reviewProgress');
  if (progressEl) {
    var pct = totalOriginal > 0 ? Math.round(((totalOriginal - remaining) / totalOriginal) * 100) : 0;
    progressEl.style.width = pct + '%';
  }

  // 如果普通队列都处理完了，渲染不认识队列
  setTimeout(function() {
    var normalRemaining = toReview.filter(function(r) {
      var reviewEl = document.getElementById('review_' + r.item.id);
      return reviewEl && !reviewEl.classList.contains('item-removed');
    });
    if (normalRemaining.length === 0) {
      renderNotKnownQueue();
    }
  }, 400);
}

function renderNotKnownQueue() {
  var container = document.getElementById('reviewContent');

  if (notKnownQueue.length === 0) {
    renderReviewPanel();
    return;
  }

  var html = '';
  html += '<div class="date-group-header"><span>不认识的词条，再认一遍</span><span>' + notKnownQueue.length + ' 条</span></div>';

  notKnownQueue.forEach(function(r, idx) {
    var progress = Math.round(((r.round + 1) / r.totalRounds) * 100);
    var barColor = progress < 30 ? 'var(--danger)' : progress < 70 ? 'var(--accent4)' : 'var(--success)';
    var intervalTag = getIntervalTag(r.round);

    html += '<div class="review-item" id="review_unknown_' + idx + '">';
    html += '<button class="review-delete" onclick="deleteFromUnknownQueue(' + idx + ')" title="删除此词条">&times;</button>';
    html += '<div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.2rem;flex-wrap:wrap;">';
    html += '<div class="eng" style="margin-bottom:0;">' + escapeHtml(r.item.english) + '</div>';
    html += intervalTag;
    html += '<span style="font-size:0.68rem;color:var(--danger);font-weight:600;">不认识</span>';
    html += '</div>';
    html += '<div class="chn" id="chn_unknown_' + idx + '">点击「显示释义」查看中文</div>';
    html += '<div class="meta">';
    html += '<span>学习于 ' + formatDate(r.learnDate) + '</span>';
    html += '<span>第 ' + (r.round + 1) + '/' + r.totalRounds + ' 轮</span>';
    html += '</div>';
    html += '<div class="review-actions">';
    html += '<button class="btn btn-primary btn-sm" onclick="revealUnknownAnswer(' + idx + ')">显示释义</button>';
    html += '<button class="btn btn-success btn-sm" onclick="markUnknownKnown(' + idx + ')">现在认识了</button>';
    html += '<button class="btn btn-sm btn-dont-know" onclick="keepUnknown(' + idx + ')">还是不认识</button>';
    html += '</div>';
    html += '</div>';
  });

  // 保留原有进度条
  container.innerHTML = html;
}

function revealUnknownAnswer(idx) {
  var r = notKnownQueue[idx];
  if (!r) return;
  var chnEl = document.getElementById('chn_unknown_' + idx);
  if (chnEl) {
    chnEl.textContent = r.item.chinese + (r.item.note ? '  [' + r.item.note + ']' : '');
  }
  var el = document.getElementById('review_unknown_' + idx);
  if (el) el.classList.add('revealed');
}

function markUnknownKnown(idx) {
  var r = notKnownQueue[idx];
  if (!r) return;
  revealUnknownAnswer(idx);
  markItemReviewed(r.item.id, r.reviewDate);
  notKnownQueue.splice(idx, 1);
  showToast('太好了！继续加油', 'success');

  if (notKnownQueue.length === 0) {
    setTimeout(function() { renderReviewPanel(); }, 400);
  } else {
    setTimeout(function() { renderNotKnownQueue(); }, 400);
  }
}

function keepUnknown(idx) {
  showToast('没关系，多看几遍就记住了', 'info');
  var el = document.getElementById('review_unknown_' + idx);
  if (el) {
    // 重置显示状态
    var chnEl = document.getElementById('chn_unknown_' + idx);
    if (chnEl) chnEl.textContent = '点击「显示释义」查看中文';
    el.classList.remove('revealed');
  }
}

// ---- 渲染：复习面板 ----

function renderReviewPanel() {
  // 重置不认识队列
  notKnownQueue = [];

  var today = todayStr();
  var toReview = getItemsToReview(today);
  var container = document.getElementById('reviewContent');
  var countEl = document.getElementById('reviewCount');

  countEl.textContent = toReview.length;
  document.getElementById('statToday').textContent = toReview.length;

  if (toReview.length === 0) {
    container.innerHTML = '<div class="empty-state"><div class="empty-icon">🎯</div><p>今天没有需要复习的词条</p></div>';
    return;
  }

  // 按学习日期分组
  var groups = {};
  toReview.forEach(function(r) {
    if (!groups[r.learnDate]) groups[r.learnDate] = [];
    groups[r.learnDate].push(r);
  });

  var html = '';

  // 复习进度
  var totalToday = toReview.length;

  html += '<div style="margin-bottom:1rem;">';
  html += '<div style="font-size:0.8rem;color:var(--muted);display:flex;justify-content:space-between;"><span>今日复习进度</span><span>0/' + totalToday + '</span></div>';
  html += '<div class="progress-bar-wrap"><div class="progress-bar-fill" id="reviewProgress" style="width:0%;background:var(--accent);"></div></div>';
  html += '</div>';

  Object.keys(groups).sort(function(a, b) { return a.localeCompare(b); }).forEach(function(date) {
    html += '<div class="date-group-header"><span>学习于 ' + formatDateFull(date) + '（' + formatDate(date) + '）</span><span>' + groups[date].length + ' 条</span></div>';

    groups[date].forEach(function(r) {
      var progress = Math.round(((r.round + 1) / r.totalRounds) * 100);
      var barColor = progress < 30 ? 'var(--danger)' : progress < 70 ? 'var(--accent4)' : 'var(--success)';
      var intervalTag = getIntervalTag(r.round);

      html += '<div class="review-item" id="review_' + r.item.id + '">';
      html += '<button class="review-delete" onclick="deleteFromReview(\'' + r.item.id + '\')" title="删除此词条">&times;</button>';
      html += '<div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.2rem;flex-wrap:wrap;">';
      html += '<div class="eng" style="margin-bottom:0;">' + escapeHtml(r.item.english) + '</div>';
      html += intervalTag;
      html += '</div>';
      html += '<div class="chn" id="chn_' + r.item.id + '">点击「显示释义」查看中文</div>';
      html += '<div class="meta">';
      html += '<span>第 ' + (r.round + 1) + '/' + r.totalRounds + ' 轮</span>';
      html += '<span>总进度 ' + progress + '%</span>';
      html += '<span>复习日 ' + formatDate(r.reviewDate) + '</span>';
      html += '</div>';
      html += '<div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:' + progress + '%;background:' + barColor + ';"></div></div>';
      html += '<div class="review-actions">';
      html += '<button class="btn btn-primary btn-sm" onclick="revealAnswer(\'' + r.item.id + '\')">显示释义</button>';
      html += '<button class="btn btn-success btn-sm" onclick="reviewNextRound(\'' + r.item.id + '\',\'' + r.reviewDate + '\')">已记住</button>';
      html += '<button class="btn btn-sm btn-dont-know" onclick="dontKnowItem(\'' + r.item.id + '\')">不认识</button>';
      html += '</div>';
      html += '</div>';
    });
  });

  container.innerHTML = html;
}

function revealAnswer(itemId) {
  var items = loadData();
  var item = items.find(function(i) { return i.id === itemId; });
  if (!item) return;

  var chnEl = document.getElementById('chn_' + itemId);
  if (chnEl) {
    chnEl.textContent = item.chinese + (item.note ? '  [' + item.note + ']' : '');
  }
  var reviewEl = document.getElementById('review_' + itemId);
  if (reviewEl) {
    reviewEl.classList.add('revealed');
  }
}

function reviewNextRound(itemId, reviewDate) {
  revealAnswer(itemId);
  markItemReviewed(itemId, reviewDate);

  // 更新进度
  var today = todayStr();
  var toReview = getItemsToReview(today);
  var remaining = toReview.length;
  var total = parseInt(document.getElementById('reviewCount').textContent);
  var done = total - remaining;
  var progressEl = document.getElementById('reviewProgress');
  if (progressEl) {
    var pct = total > 0 ? Math.round((done / total) * 100) : 0;
    progressEl.style.width = pct + '%';
  }

  showToast('复习完成！', 'success');

  // 如果全部完成，重新渲染
  if (remaining === 0) {
    setTimeout(function() { renderReviewPanel(); }, 600);
  }
}

// ---- 渲染：遗忘曲线预览 ----

function renderCurvePreview() {
  var container = document.getElementById('curvePreview');
  var labels = ['当天', '+1天', '+2天', '+4天', '+7天', '+15天', '+30天'];
  var heights = [100, 90, 78, 60, 42, 25, 10]; // 模拟遗忘曲线
  var colors = ['#6c8cff', '#7d9fff', '#8eb2ff', '#ffb86c', '#ff7eb3', '#ff5f6d', '#9a6cff'];

  var html = '';
  labels.forEach(function(label, i) {
    html += '<div class="curve-bar' + (i === 0 ? ' today' : '') + '" style="height:' + heights[i] + '%;background:' + colors[i] + ';">';
    html += '<span class="label">' + label + '</span>';
    html += '</div>';
  });
  container.innerHTML = html;
}

// ---- 渲染：统计 ----

function renderStats() {
  var items = loadData();
  var total = items.length;
  var words = items.filter(function(i) { return i.type === 'word'; }).length;
  var sentences = items.filter(function(i) { return i.type === 'sentence'; }).length;

  var dates = {};
  items.forEach(function(i) { dates[i.date] = true; });
  var dateCount = Object.keys(dates).length;

  var today = todayStr();
  var toReview = getItemsToReview(today);

  var reviewLog = loadReviewLog();
  var completedCount = Object.keys(reviewLog).length;

  document.getElementById('statsTotal').textContent = total;
  document.getElementById('statsWords').textContent = words;
  document.getElementById('statsSentences').textContent = sentences;
  document.getElementById('statsDates').textContent = dateCount;
  document.getElementById('statsDue').textContent = toReview.length;
  document.getElementById('statsCompleted').textContent = completedCount;

  // 每日收集量图表
  renderDailyChart(items);

  // 连续天数
  var streak = calcStreak(items);
  document.getElementById('statStreak').textContent = streak;
  document.getElementById('statTotal').parentElement.parentElement; // stat chip
  document.getElementById('statTotal').textContent = total;
}

function calcStreak(items) {
  if (items.length === 0) return 0;

  var dates = {};
  items.forEach(function(i) { dates[i.date] = true; });
  var sortedDates = Object.keys(dates).sort().reverse();

  var today = todayStr();
  var streak = 0;
  var checkDate = today;

  for (var i = 0; i < 365; i++) {
    if (dates[checkDate]) {
      streak++;
      checkDate = addDays(checkDate, -1);
    } else if (i === 0) {
      // 今天没有数据，检查昨天
      checkDate = addDays(checkDate, -1);
      continue;
    } else {
      break;
    }
  }

  return streak;
}

// ---- 渲染全部 ----

function renderAll() {
  document.getElementById('statTotal').textContent = loadData().length;
  renderReviewPanel();
  renderCurvePreview();
  renderStats();
  renderBrowseTable();
}

// ---- Modal ----

function confirmClearAll() {
  document.getElementById('confirmTitle').textContent = '确认清空';
  document.getElementById('confirmMsg').textContent = '将删除所有词条和复习记录，此操作不可撤销。';
  document.getElementById('confirmAction').onclick = function() {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(REVIEW_LOG_KEY);
    closeModal();
    showToast('已清空所有数据', 'info');
    renderAll();
  };
  document.getElementById('confirmModal').classList.add('active');
}

function closeModal() {
  document.getElementById('confirmModal').classList.remove('active');
}

// ---- 导入/导出 ----

function exportData() {
  var data = {
    items: loadData(),
    reviewLog: loadReviewLog(),
    exportedAt: new Date().toISOString()
  };
  var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = 'vocab-data-' + todayStr() + '.json';
  a.click();
  URL.revokeObjectURL(url);
  showToast('数据已导出', 'success');
}

function importData(event) {
  var file = event.target.files[0];
  if (!file) return;

  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var data = JSON.parse(e.target.result);
      if (data.items && Array.isArray(data.items)) {
        saveData(data.items);
        if (data.reviewLog) {
          saveReviewLog(data.reviewLog);
        }
        showToast('成功导入 ' + data.items.length + ' 条词条', 'success');
        renderAll();
      } else {
        showToast('无效的数据文件', 'warn');
      }
    } catch (err) {
      showToast('文件解析失败', 'warn');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

// ---- HTML转义 ----

function escapeHtml(str) {
  if (!str) return '';
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ---- 初始化 ----

function init() {
  // 设置默认日期为今天
  document.getElementById('inputDate').value = todayStr();

  // Enter键快捷添加
  document.getElementById('inputEnglish').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
      // 如果中文框为空，先尝试翻译
      if (!document.getElementById('inputChinese').value.trim()) {
        e.preventDefault();
        autoTranslate();
      } else {
        addItem();
      }
    }
  });
  document.getElementById('inputChinese').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') addItem();
  });

  // 英文输入失焦自动翻译（仅在中文为空时）
  document.getElementById('inputEnglish').addEventListener('blur', function() {
    var english = this.value.trim();
    var chinese = document.getElementById('inputChinese').value.trim();
    if (english && !chinese) {
      autoTranslate();
    }
  });

  // 渲染
  renderAll();

  // 注册 Service Worker（支持 PWA 离线）
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(function() {});
  }

  // 初始化云同步
  if (typeof initCloud === 'function') {
    initCloud();
  }
}

init();
