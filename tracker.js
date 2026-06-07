(function () {
  'use strict';

  // ── SAFE LOCAL STORAGE (theme preference only) ──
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

  // ── STATE ──
  var doneDays = new Set();
  var logs = [];

  // ── API HELPERS ──
  function apiGet(url, cb) {
    fetch(url)
      .then(function (r) { return r.json(); })
      .then(cb)
      .catch(function (e) { console.error('GET ' + url, e); });
  }

  function apiPost(url, data, cb) {
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    })
      .then(function (r) { return r.json(); })
      .then(cb)
      .catch(function (e) { console.error('POST ' + url, e); });
  }

  function apiDelete(url, cb) {
    fetch(url, { method: 'DELETE' })
      .then(function (r) { return r.json(); })
      .then(cb)
      .catch(function (e) { console.error('DELETE ' + url, e); });
  }

  // ── STATS ──
  function updateStats() {
    var d          = doneDays.size;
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

  // ── DAY GRID ──
  function buildGrid() {
    var grid = document.getElementById('day-grid');
    if (!grid) return;
    grid.innerHTML = ''; // clear before rebuild
    for (var i = 1; i <= 21; i++) {
      (function (day) {
        var dot = document.createElement('div');
        dot.className = 'day-dot' + (doneDays.has(day) ? ' done' : '');
        dot.textContent = day;
        dot.title = 'Day ' + day;
        dot.id = 'day-dot-' + day;
        dot.onclick = function () {
          // Optimistic UI update
          var isNowDone = !doneDays.has(day);
          if (isNowDone) { doneDays.add(day); dot.classList.add('done'); }
          else           { doneDays.delete(day); dot.classList.remove('done'); }
          updateStats();

          // Persist to server
          apiPost('/api/progress', { day: day }, function (res) {
            // Reconcile if server disagrees
            if (res.done !== isNowDone) {
              if (res.done) { doneDays.add(day); dot.classList.add('done'); }
              else          { doneDays.delete(day); dot.classList.remove('done'); }
              updateStats();
            }
          });
        };
        grid.appendChild(dot);
      })(i);
    }
    updateStats();
  }

  // ── LOGS ──
  function esc(str) {
    return String(str)
      .replace(/&/g,  '&amp;')
      .replace(/</g,  '&lt;')
      .replace(/>/g,  '&gt;')
      .replace(/"/g,  '&quot;');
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
      var l = logs[ri];
      html += '<div class="log-entry">';
      html += '<div class="log-entry-head">';
      html += '<span class="log-day-badge">Day ' + esc(l.day || '?') + '</span>';
      html += '<span style="display:flex;align-items:center;gap:8px">';
      html += '<span class="log-date">' + esc(l.date || '') + '</span>';
      html += '<button class="del-btn" title="Delete" onclick="window._tracker.deleteLog(' + l.id + ')">&times;</button>';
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

    var date = new Date().toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric'
    });

    // Disable button while saving
    var btn = document.getElementById('save-log-btn');
    if (btn) btn.disabled = true;

    apiPost('/api/logs', { day: day, win: win, tasks: tasks, waste: waste, fix: fix, date: date }, function (res) {
      logs.push({ id: res.id, day: day, win: win, tasks: tasks, waste: waste, fix: fix, date: date });

      // Clear form fields
      ['log-day', 'log-win', 'log-tasks', 'log-waste', 'log-fix'].forEach(function (id) {
        var el = document.getElementById(id);
        if (el) el.value = '';
      });

      renderLogs();
      if (btn) btn.disabled = false;
    });
  }

  function deleteLog(id) {
    if (!confirm('Delete this log entry?')) return;
    apiDelete('/api/logs/' + id, function () {
      logs = logs.filter(function (l) { return l.id !== id; });
      renderLogs();
    });
  }

  // ── INIT ──
  function init() {
    applyTheme();

    // Load done days from server, then build the grid
    apiGet('/api/progress', function (res) {
      (res.done || []).forEach(function (d) { doneDays.add(d); });
      buildGrid();
    });

    // Load logs from server
    apiGet('/api/logs', function (res) {
      logs = res.logs || [];
      renderLogs();
    });
  }

  // Expose globals for inline onclick handlers
  window._tracker    = { deleteLog: deleteLog };
  window.saveLog     = saveLog;
  window.toggleTheme = toggleTheme;

  // Run after DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
