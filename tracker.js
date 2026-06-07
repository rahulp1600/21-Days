(function () {
  'use strict';

  // ── SAFE STORAGE ──
  // Prevents blank page in private/restricted environments (e.g. Safari ITP, iframes)
  var store = {
    get: function (key, fallback) {
      try {
        var v = localStorage.getItem(key);
        return v !== null ? v : fallback;
      } catch (e) {
        return fallback;
      }
    },
    set: function (key, value) {
      try { localStorage.setItem(key, value); } catch (e) {}
    }
  };

  // ── THEME ──
  var dark = store.get('theme', '') === 'dark';

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : '');
    var btn = document.querySelector('.theme-btn');
    if (btn) btn.textContent = dark ? '\u2600\uFE0F Light' : '\uD83C\uDF19 Dark';
  }

  function toggleTheme() {
    dark = !dark;
    store.set('theme', dark ? 'dark' : 'light');
    applyTheme();
  }

  // ── DAY TRACKER ──
  var savedDays = [];
  try { savedDays = JSON.parse(store.get('doneDays', '[]')); } catch (e) {}
  var doneDays = new Set(savedDays);

  function updateStats() {
    var d = doneDays.size;
    var statDone   = document.getElementById('stat-done');
    var statLeft   = document.getElementById('stat-left');
    var statPct    = document.getElementById('stat-pct');
    var trackerTxt = document.getElementById('tracker-text');
    var progBar    = document.getElementById('prog-bar');
    if (statDone)   statDone.textContent   = d;
    if (statLeft)   statLeft.textContent   = Math.max(0, 21 - d);
    if (statPct)    statPct.textContent    = Math.round((d / 21) * 100) + '%';
    if (trackerTxt) trackerTxt.textContent = d + ' of 21 days complete';
    if (progBar)    progBar.style.width    = Math.round((d / 21) * 100) + '%';
  }

  function buildGrid() {
    var grid = document.getElementById('day-grid');
    if (!grid) return;
    for (var i = 1; i <= 21; i++) {
      (function (day) {
        var dot = document.createElement('div');
        dot.className = 'day-dot' + (doneDays.has(day) ? ' done' : '');
        dot.textContent = day;
        dot.title = 'Day ' + day;
        dot.onclick = function () {
          if (doneDays.has(day)) doneDays.delete(day);
          else doneDays.add(day);
          dot.classList.toggle('done');
          store.set('doneDays', JSON.stringify(Array.from(doneDays)));
          updateStats();
        };
        grid.appendChild(dot);
      })(i);
    }
    updateStats();
  }

  // ── DAILY LOG ──
  var logs = [];
  try { logs = JSON.parse(store.get('logs21', '[]')); } catch (e) {}

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderLogs() {
    var statLogs = document.getElementById('stat-logs');
    if (statLogs) statLogs.textContent = logs.length;

    var el = document.getElementById('log-history');
    if (!el) return;

    if (logs.length === 0) {
      el.innerHTML = '<p class="empty-state">No entries yet \u2014 fill your first log tonight.</p>';
      return;
    }

    var html = '';
    for (var ri = logs.length - 1; ri >= 0; ri--) {
      var l   = logs[ri];
      var idx = ri;
      html += '<div class="log-entry">';
      html += '<div class="log-entry-head">';
      html += '<span class="log-day-badge">Day ' + (l.day || '?') + '</span>';
      html += '<span style="display:flex;align-items:center;gap:8px">';
      html += '<span class="log-date">' + (l.date || '') + '</span>';
      html += '<button class="del-btn" title="Delete" onclick="window._tracker.deleteLog(' + idx + ')">&times;</button>';
      html += '</span></div>';
      if (l.win)   html += '<div class="log-row"><span class="log-chip win">\uD83C\uDFC6 ' + esc(l.win) + '</span></div>';
      if (l.tasks) html += '<div style="font-size:12px;color:var(--text2);margin-top:5px;white-space:pre-line">' + esc(l.tasks) + '</div>';
      html += '<div class="log-row">';
      if (l.waste) html += '<span class="log-chip waste">\u274C ' + esc(l.waste) + '</span>';
      if (l.fix)   html += '<span class="log-chip fix">\uD83D\uDD27 ' + esc(l.fix) + '</span>';
      html += '</div></div>';
    }
    el.innerHTML = html;
  }

  function saveLog() {
    var dayEl   = document.getElementById('log-day');
    var winEl   = document.getElementById('log-win');
    var tasksEl = document.getElementById('log-tasks');
    var wasteEl = document.getElementById('log-waste');
    var fixEl   = document.getElementById('log-fix');
    var day   = dayEl   ? dayEl.value.trim()   : '';
    var win   = winEl   ? winEl.value.trim()   : '';
    var tasks = tasksEl ? tasksEl.value.trim() : '';
    var waste = wasteEl ? wasteEl.value.trim() : '';
    var fix   = fixEl   ? fixEl.value.trim()   : '';
    if (!day) { alert('Please enter the day number.'); return; }
    var entry = {
      day: day, win: win, tasks: tasks, waste: waste, fix: fix,
      date: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    };
    logs.push(entry);
    store.set('logs21', JSON.stringify(logs));
    ['log-day', 'log-win', 'log-tasks', 'log-waste', 'log-fix'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = '';
    });
    renderLogs();
  }

  function deleteLog(i) {
    if (!confirm('Delete this log entry?')) return;
    logs.splice(i, 1);
    store.set('logs21', JSON.stringify(logs));
    renderLogs();
  }

  // ── INIT ──
  function init() {
    applyTheme();
    buildGrid();
    renderLogs();
  }

  // Expose globals for inline onclick handlers in HTML
  window._tracker   = { deleteLog: deleteLog };
  window.saveLog    = saveLog;
  window.toggleTheme = toggleTheme;

  // Run safely after DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
