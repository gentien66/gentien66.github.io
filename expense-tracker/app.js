/*!
 * expense-tracker/app.js — 지출정리 대시보드 UI
 */
(function () {
  'use strict';
  var P = window.ExpenseParser;
  var STORE_KEY = 'expense-tracker.v1';
  var fmt = new Intl.NumberFormat('ko-KR');
  var ISSUERS = ['삼성카드', '현대카드', '롯데카드', '우리카드', '신한카드', 'KB국민카드', '하나카드', 'NH농협카드', 'BC카드',
    'NH농협', '신협', '새마을금고', 'KB국민', '신한', '하나', '우리', 'IBK기업', '카카오뱅크', '토스뱅크', '케이뱅크', '카드', '은행'];

  var state = {
    rows: [],
    files: [],        // {name, source, count, sum, canceled}
    month: 'all',
    q: '',
    source: '',
    category: '',
    sort: { key: 'date', dir: 'desc' },
    excludeDuplicates: true,
    showDeposits: false,
    myName: '',
    overrides: {}
  };

  var el = {};
  function $(id) { return document.getElementById(id); }

  /* ---------------- 유틸 ---------------- */
  function money(n) { return fmt.format(Math.round(n || 0)) + '원'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function monthLabel(m) { var p = m.split('-'); return p[0] + '년 ' + parseInt(p[1], 10) + '월'; }
  function merchantKey(r) { return (r.merchant || '').replace(/\s+/g, '').toLowerCase(); }

  /* ---------------- 저장 ---------------- */
  function persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        rows: state.rows.slice(0, 8000),
        overrides: state.overrides,
        files: state.files,
        settings: { excludeDuplicates: state.excludeDuplicates, showDeposits: state.showDeposits, myName: state.myName },
        savedAt: new Date().toISOString()
      }));
    } catch (e) { /* 용량 초과 등은 무시 */ }
  }
  function restore() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d.rows && d.rows.length) {
        state.rows = d.rows;
        state.files = d.files || [];
        state.overrides = d.overrides || {};
      }
      if (d.settings) {
        if (d.settings.excludeDuplicates === false) state.excludeDuplicates = false;
        state.showDeposits = !!d.settings.showDeposits;
        state.myName = d.settings.myName || '';
      }
    } catch (e) { /* 손상된 저장값 무시 */ }
  }

  /* ---------------- XLSX 로더 ---------------- */
  var xlsxPromise = null;
  function ensureXLSX() {
    if (window.XLSX) return Promise.resolve(true);
    if (xlsxPromise) return xlsxPromise;
    xlsxPromise = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = 'vendor/xlsx.full.min.js';
      s.onload = function () { resolve(!!window.XLSX); };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
    return xlsxPromise;
  }

  function reanalyze() {
    P.analyzeProgress(state.rows, { myName: state.myName });
  }

  /* ---------------- 파일 가져오기 ---------------- */
  function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var pending = files.map(function (f) {
      return new Promise(function (resolve) {
        var reader = new FileReader();
        reader.onload = function () {
          try {
            resolve({ file: f, result: P.parseBuffer(reader.result, f.name) });
          } catch (e) {
            resolve({ file: f, error: e && e.message ? e.message : String(e) });
          }
        };
        reader.onerror = function () { resolve({ file: f, error: '파일을 읽지 못했습니다.' }); };
        reader.readAsArrayBuffer(f);
      });
    });
    Promise.all(pending).then(function (list) {
      var added = 0, messages = [];
      list.forEach(function (item) {
        if (item.error) { messages.push('⚠ ' + item.file.name + ' — ' + item.error); return; }
        var res = item.result;
        if (state.files.some(function (x) { return x.name === item.file.name; })) {
          messages.push('· ' + item.file.name + ' — 이미 불러온 파일이라 건너뛰었습니다.');
          return;
        }
        if (!res.rows.length) {
          messages.push('⚠ ' + item.file.name + ' — 거래 행을 찾지 못했습니다. (지원 형식 확인)');
          return;
        }
        var existing = {};
        state.rows.forEach(function (r) { existing[r.key] = true; });
        var newRows = res.rows.filter(function (r) { return !existing[r.key]; });
        var skipped = res.rows.length - newRows.length;
        newRows.forEach(function (r) {
          var k = merchantKey(r);
          if (state.overrides[k]) { r.category = state.overrides[k]; r.userCategory = true; }
        });
        state.rows = state.rows.concat(newRows);
        added += newRows.length;
        var sum = newRows.reduce(function (a, r) { return r.flow === 'in' ? a : a + r.amount; }, 0);
        var income = newRows.reduce(function (a, r) { return r.flow === 'in' ? a + r.amount : a; }, 0);
        state.files.push({
          name: item.file.name, source: res.source, type: res.type,
          count: newRows.filter(function (r) { return r.flow !== 'in'; }).length,
          sum: sum, income: income, canceled: res.canceledCount || 0
        });
        messages.push('✓ ' + res.source + (res.type === 'bank' ? ' (은행)' : '') + ' · ' +
          newRows.length + '건 · 지출 ' + money(sum) + (income ? ' · 입금 ' + money(income) : '') +
          (res.canceledCount ? ' · 취소 ' + res.canceledCount + '건 제외' : '') +
          (skipped ? ' · 중복 ' + skipped + '건 건너뜀' : ''));
      });
      if (added) {
        reanalyze();
        if (state.month === 'all') {
          var ms = months();
          if (ms.length) state.month = ms[0];
        }
        persist();
      }
      render();
      toast(messages.join('\n'), added ? 'ok' : 'warn');
    });
  }

  /* ---------------- 파생 데이터 ---------------- */
  function months() {
    var set = {};
    state.rows.forEach(function (r) { set[r.date.slice(0, 7)] = true; });
    return Object.keys(set).sort().reverse();
  }

  function inMonth(r) { return state.month === 'all' || r.date.slice(0, 7) === state.month; }
  function isDupExcluded(r) { return state.excludeDuplicates && r.flow !== 'in' && !!r.dupReason; }

  function baseRows() {
    return state.rows.filter(function (r) {
      if (!inMonth(r)) return false;
      if (isDupExcluded(r)) return false;
      if (r.isDuplicate) return false;
      if (r.flow === 'in' && !state.showDeposits) return false;
      return true;
    });
  }

  function filteredRows() {
    var list = baseRows().filter(function (r) {
      if (state.source && r.source !== state.source) return false;
      if (state.category && r.category !== state.category) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        var hay = (r.merchant + ' ' + r.category + ' ' + r.source + ' ' + r.industry + ' ' + r.inst).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var k = state.sort.key, dir = state.sort.dir === 'asc' ? 1 : -1;
    list.sort(function (a, b) {
      var va, vb;
      if (k === 'amount') { va = a.amount; vb = b.amount; }
      else if (k === 'merchant') { va = a.merchant; vb = b.merchant; }
      else if (k === 'source') { va = a.source; vb = b.source; }
      else if (k === 'category') { va = a.category; vb = b.category; }
      else { va = a.date + (a.time || ''); vb = b.date + (b.time || ''); }
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return 0;
    });
    return list;
  }

  /* ---------------- 렌더 ---------------- */
  function render() {
    renderFiles();
    renderMonthOptions();
    renderSourceOptions();
    var rows = filteredRows();
    renderKpis(rows);
    renderCharts(rows);
    renderTable(rows);
    renderStatus();
    el.empty.style.display = state.rows.length ? 'none' : 'block';
    el.dashboard.style.display = state.rows.length ? 'block' : 'none';
  }

  function renderFiles() {
    if (!state.files.length) { el.files.innerHTML = ''; el.files.style.display = 'none'; return; }
    el.files.style.display = 'flex';
    el.files.innerHTML = state.files.map(function (f, i) {
      var generic = (f.source === '카드' || f.source === '은행' || f.source === '알 수 없음');
      var nameHtml = generic
        ? '<select class="src-select" data-file="' + i + '" title="카드사·은행을 골라 주세요">' +
        ['<option value="">카드사 선택</option>'].concat(ISSUERS.map(function (n) {
          return '<option value="' + esc(n) + '"' + (f.source === n ? ' selected' : '') + '>' + esc(n) + '</option>';
        })).join('') + '</select>'
        : '<b>' + esc(f.source) + '</b>';
      return '<span class="chip" title="' + esc(f.name) + '">' + nameHtml + ' ' + f.count + '건 · ' + money(f.sum) +
        (f.income ? ' <em class="in">입금 ' + money(f.income) + '</em>' : '') +
        (f.canceled ? ' <em>취소 ' + f.canceled + '</em>' : '') +
        '<button class="chip-x" data-file="' + i + '" aria-label="이 파일 빼기">×</button></span>';
    }).join('');
  }

  function renderMonthOptions() {
    var ms = months();
    if (state.month !== 'all' && ms.indexOf(state.month) < 0) state.month = ms[0] || 'all';
    el.month.innerHTML = ['<option value="all">전체 기간</option>'].concat(ms.map(function (m) {
      return '<option value="' + m + '">' + monthLabel(m) + '</option>';
    })).join('');
    el.month.value = state.month;
  }

  function renderSourceOptions() {
    var set = {};
    state.rows.forEach(function (r) { set[r.source] = true; });
    var names = Object.keys(set).sort();
    el.source.innerHTML = ['<option value="">결제수단 전체</option>'].concat(names.map(function (n) {
      return '<option value="' + esc(n) + '">' + esc(n) + '</option>';
    })).join('');
    el.source.value = state.source;
  }

  function renderKpis(rows) {
    var spendRows = rows.filter(function (r) { return r.flow !== 'in'; });
    var total = spendRows.reduce(function (a, r) { return a + r.amount; }, 0);
    var count = spendRows.length;
    var income = state.rows.filter(function (r) { return r.flow === 'in' && inMonth(r); })
      .reduce(function (a, r) { return a + r.amount; }, 0);
    var days = {};
    spendRows.forEach(function (r) { days[r.date] = true; });
    var dayCount = Object.keys(days).length || 1;
    var cats = {};
    spendRows.forEach(function (r) { cats[r.category] = (cats[r.category] || 0) + r.amount; });
    var topCat = Object.keys(cats).sort(function (a, b) { return cats[b] - cats[a]; })[0] || '—';
    var maxRow = spendRows.reduce(function (a, r) { return (!a || r.amount > a.amount) ? r : a; }, null);
    var excluded = state.rows.filter(function (r) {
      return inMonth(r) && state.excludeDuplicates && r.flow !== 'in' && !!r.dupReason;
    }).length;

    var cards = [
      kpiCard('총 지출', money(total), state.month === 'all' ? '전체 기간' : monthLabel(state.month), 'main'),
      kpiCard('거래 건수', fmt.format(count) + '건', '카드 · 은행 합산'),
      kpiCard('사용한 날', dayCount + '일', '하루 평균 ' + money(total / dayCount)),
      kpiCard('가장 큰 지출', maxRow ? money(maxRow.amount) : '—', maxRow ? esc(maxRow.merchant) : ''),
      kpiCard('최다 카테고리', topCat, cats[topCat] ? money(cats[topCat]) : '')
    ];
    if (income) cards.push(kpiCard('입금 합계', money(income), '지출에서 제외됨', 'income'));
    el.kpi.innerHTML = cards.join('');

    el.note.innerHTML = excluded
      ? '카드대금 출금·본인 계좌이체 등 중복 의심 ' + excluded + '건을 합계에서 뺐습니다. 표 위 <b>중복 제외</b>를 끄면 함께 보입니다.'
      : '';
  }

  function kpiCard(label, value, sub, cls) {
    return '<div class="kpi ' + (cls || '') + '"><span class="kpi-label">' + label + '</span>' +
      '<strong class="kpi-value">' + value + '</strong>' +
      '<span class="kpi-sub">' + (sub || '') + '</span></div>';
  }

  function renderCharts(rows) {
    var bySource = {}, byCat = {};
    var spendRows = rows.filter(function (r) { return r.flow !== 'in'; });
    spendRows.forEach(function (r) {
      bySource[r.source] = (bySource[r.source] || 0) + r.amount;
      byCat[r.category] = (byCat[r.category] || 0) + r.amount;
    });
    var total = spendRows.reduce(function (a, r) { return a + r.amount; }, 0) || 1;

    var srcList = Object.keys(bySource).sort(function (a, b) { return bySource[b] - bySource[a]; });
    var maxSrc = Math.max.apply(null, srcList.map(function (s) { return bySource[s]; }).concat([1]));
    el.bars.innerHTML = srcList.length ? srcList.map(function (s) {
      var pct = bySource[s] / total * 100;
      return '<div class="bar-row"><div class="bar-head"><span>' + esc(s) + '</span>' +
        '<span class="num">' + money(bySource[s]) + ' <em>' + pct.toFixed(1) + '%</em></span></div>' +
        '<div class="bar-track"><div class="bar-fill" style="width:' + (bySource[s] / maxSrc * 100).toFixed(1) + '%"></div></div></div>';
    }).join('') : '<p class="muted">표시할 내역이 없습니다.</p>';

    var cats = P.CATEGORY_KEYS.filter(function (c) { return byCat[c]; })
      .map(function (c) {
        return { key: c, value: byCat[c], color: (P.CATEGORIES.filter(function (x) { return x.key === c; })[0] || {}).color };
      })
      .sort(function (a, b) { return b.value - a.value; });

    var R = 54, C = 2 * Math.PI * R, offset = 0;
    var arcs = cats.map(function (c) {
      var len = c.value / total * C;
      var seg = '<circle r="' + R + '" cx="70" cy="70" fill="none" stroke="' + c.color + '" stroke-width="22" ' +
        'stroke-dasharray="' + Math.max(len - 1.5, 0.5) + ' ' + (C - Math.max(len - 1.5, 0.5)) + '" ' +
        'stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 70 70)"></circle>';
      offset += len;
      return seg;
    }).join('');

    el.donut.innerHTML =
      '<svg viewBox="0 0 140 140" class="donut-svg" role="img" aria-label="카테고리별 비중">' +
      '<circle r="' + R + '" cx="70" cy="70" fill="none" stroke="#eef2f7" stroke-width="22"></circle>' + arcs +
      '<text x="70" y="66" text-anchor="middle" class="donut-total">' + fmt.format(Math.round(total)) + '</text>' +
      '<text x="70" y="84" text-anchor="middle" class="donut-sub">원</text>' +
      '</svg>';

    el.legend.innerHTML = cats.map(function (c) {
      return '<li><i style="background:' + c.color + '"></i><span class="lg-name">' + esc(c.key) + '</span>' +
        '<span class="lg-val num">' + money(c.value) + '</span>' +
        '<span class="lg-pct num">' + (c.value / total * 100).toFixed(1) + '%</span></li>';
    }).join('') || '<li class="muted">표시할 내역이 없습니다.</li>';
  }

  function renderTable(rows) {
    var arrow = function (k) {
      if (state.sort.key !== k) return '<span class="arrow">↕</span>';
      return '<span class="arrow on">' + (state.sort.dir === 'asc' ? '↑' : '↓') + '</span>';
    };
    var head = '<tr>' +
      '<th class="sortable" data-sort="date">일자 ' + arrow('date') + '</th>' +
      '<th class="sortable" data-sort="source">결제수단 ' + arrow('source') + '</th>' +
      '<th class="sortable" data-sort="merchant">가맹점 / 내용 ' + arrow('merchant') + '</th>' +
      '<th class="sortable" data-sort="category">카테고리 ' + arrow('category') + '</th>' +
      '<th class="num sortable" data-sort="amount">금액 ' + arrow('amount') + '</th>' +
      '<th>구분</th>' +
      '<th>상태</th>' +
      '</tr>';

    var catOpts = P.CATEGORY_KEYS.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');

    var body = rows.map(function (r) {
      var dup = !!r.dupReason, isIn = r.flow === 'in';
      var badge = dup
        ? '<span class="badge dup" title="' + esc(r.dupReason) + '">중복 제외</span>'
        : (isIn ? '<span class="badge in">입금</span>' : '<span class="badge ok">정상</span>');
      if (r.userCategory) badge += ' <span class="badge manual" title="직접 지정한 카테고리">수동</span>';
      var inst = r.inst || (isIn ? '입금' : '출금');
      if (r.months && r.months !== '0') inst = (inst ? inst + ' ' : '') + r.months + '개월';
      return '<tr class="' + (dup ? 'is-dup' : (isIn ? 'is-in' : '')) + '" data-id="' + r.id + '">' +
        '<td class="nowrap">' + r.date.slice(5).replace('-', '.') +
        '<span class="t-time">' + (r.time || '') + '</span></td>' +
        '<td class="nowrap"><span class="src">' + esc(r.source) + '</span>' +
        (r.cardLabel ? '<span class="card-mask">' + esc(r.cardLabel) + '</span>' : '') + '</td>' +
        '<td><span class="merchant">' + esc(r.merchant) + '</span>' +
        ((r.industry || r.kind || r.note) ? '<span class="industry">' +
          esc([r.industry || r.kind, r.note].filter(Boolean).join(' · ')) + '</span>' : '') + '</td>' +
        '<td><select class="cat-select" data-id="' + r.id + '">' +
        catOpts.replace('value="' + esc(r.category) + '"', 'value="' + esc(r.category) + '" selected') + '</select></td>' +
        '<td class="num amount' + (isIn ? ' in' : '') + '">' + (isIn ? '+' : '') + fmt.format(r.amount) + '</td>' +
        '<td class="nowrap muted small">' + esc(inst) + '</td>' +
        '<td class="nowrap">' + badge + '</td>' +
        '</tr>';
    }).join('');

    el.table.innerHTML = '<thead>' + head + '</thead><tbody>' +
      (body || '<tr><td colspan="7" class="empty-row">조건에 맞는 내역이 없습니다.</td></tr>') + '</tbody>';

    el.tableInfo.textContent = rows.length + '건 표시' +
      (state.rows.length !== rows.length ? ' / 전체 ' + state.rows.length + '건' : '');
  }

  function renderStatus() {
    var dupCount = state.rows.filter(function (r) { return inMonth(r) && !!r.dupReason; }).length;
    var bits = [];
    if (dupCount) bits.push('중복 의심 ' + dupCount + '건');
    if (state.myName) bits.push('본인 이름: ' + state.myName);
    if (state.files.length) bits.push('불러온 파일 ' + state.files.length + '개');
    el.status.textContent = bits.join(' · ');
  }

  /* ---------------- 내보내기 ---------------- */
  function toTable(sep) {
    var head = ['일자', '시간', '결제수단', '카드', '가맹점내용', '업종', '카테고리', '구분', '금액', '결제구분', '할부개월', '승인번호', '비고'];
    var lines = [head.join(sep)];
    filteredRows().forEach(function (r) {
      var inst = r.inst || (r.flow === 'in' ? '입금' : '출금');
      var note = [r.dupReason, r.note, r.userCategory ? '카테고리 수동' : ''].filter(Boolean).join(' / ');
      lines.push([r.date, r.time, r.source, r.cardLabel, r.merchant, r.industry,
        r.category, r.flow === 'in' ? '입금' : '출금', r.amount, inst, r.months, r.approvalNo, note]
        .map(function (v) { return String(v == null ? '' : v).replace(/"/g, '""'); }).join(sep));
    });
    return lines.join('\r\n');
  }

  function downloadCSV() {
    if (!state.rows.length) { toast('내보낼 내역이 없습니다.', 'warn'); return; }
    var csv = '\uFEFF' + toTable(',');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var a = document.createElement('a');
    var name = '지출내역_' + (state.month === 'all' ? '전체' : state.month) + '.csv';
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('CSV 파일을 내려받았습니다: ' + name, 'ok');
  }

  function copyTSV() {
    if (!state.rows.length) { toast('복사할 내역이 없습니다.', 'warn'); return; }
    var tsv = toTable('\t');
    var done = function () { toast('구글 시트에 붙여넣을 수 있게 복사했습니다. (Ctrl+V)', 'ok'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(tsv).then(done, function () { fallbackCopy(tsv, done); });
    } else fallbackCopy(tsv, done);
  }

  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); }
    catch (e) { toast('복사가 차단되었습니다. CSV 내려받기를 이용해 주세요.', 'warn'); }
    ta.remove();
  }

  /* ---------------- 토스트 ---------------- */
  var toastTimer = null;
  function toast(msg, kind) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.className = 'toast show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.className = 'toast'; }, 6000);
  }

  /* ---------------- 이벤트 ---------------- */
  function bind() {
    var dz = el.dropzone;
    el.fileInput.addEventListener('change', function (e) {
      ensureXLSX().then(function () { addFiles(e.target.files); e.target.value = ''; });
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('over'); });
    });
    dz.addEventListener('drop', function (e) {
      if (e.dataTransfer && e.dataTransfer.files) {
        ensureXLSX().then(function () { addFiles(e.dataTransfer.files); });
      }
    });
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) { e.preventDefault(); });
    dz.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.fileInput.click(); }
    });
    dz.addEventListener('click', function (e) {
      if (e.target.closest('label')) return; // 라벨이 직접 엽니다
      el.fileInput.click();
    });

    el.files.addEventListener('click', function (e) {
      var btn = e.target.closest('.chip-x');
      if (!btn) return;
      removeFile(parseInt(btn.getAttribute('data-file'), 10));
    });
    el.files.addEventListener('change', function (e) {
      var sel = e.target.closest('.src-select');
      if (!sel || !sel.value) return;
      var idx = parseInt(sel.getAttribute('data-file'), 10);
      var f = state.files[idx];
      if (!f) return;
      var old = f.source;
      state.rows.forEach(function (r) { if (r.fileName === f.name) r.source = sel.value; });
      f.source = sel.value;
      reanalyze(); persist(); render();
      toast(old + ' → ' + sel.value + ' 로 이름을 바꿨습니다.', 'ok');
    });

    el.month.addEventListener('change', function () { state.month = el.month.value; render(); });
    el.source.addEventListener('change', function () { state.source = el.source.value; render(); });
    el.category.addEventListener('change', function () { state.category = el.category.value; render(); });

    var searchTimer = null;
    el.search.addEventListener('input', function () {
      clearTimeout(searchTimer);
      var v = el.search.value;
      searchTimer = setTimeout(function () { state.q = v.trim(); render(); }, 150);
    });

    el.dupToggle.addEventListener('change', function () {
      state.excludeDuplicates = el.dupToggle.checked; persist(); render();
    });
    el.depositToggle.addEventListener('change', function () {
      state.showDeposits = el.depositToggle.checked; persist(); render();
    });
    var nameTimer = null;
    el.myName.addEventListener('input', function () {
      clearTimeout(nameTimer);
      var v = el.myName.value.trim();
      nameTimer = setTimeout(function () {
        state.myName = v; reanalyze(); persist(); render();
      }, 400);
    });

    el.table.addEventListener('click', function (e) {
      var th = e.target.closest('th[data-sort]');
      if (!th) return;
      var k = th.getAttribute('data-sort');
      if (state.sort.key === k) state.sort.dir = state.sort.dir === 'asc' ? 'desc' : 'asc';
      else state.sort = { key: k, dir: k === 'amount' || k === 'date' ? 'desc' : 'asc' };
      render();
    });
    el.table.addEventListener('change', function (e) {
      var sel = e.target.closest('.cat-select');
      if (!sel) return;
      var id = sel.getAttribute('data-id');
      var row = state.rows.filter(function (r) { return r.id === id; })[0];
      if (!row) return;
      row.category = sel.value;
      row.userCategory = true;
      state.overrides[merchantKey(row)] = sel.value;
      persist(); render();
      toast('카테고리를 바꿨습니다. 같은 가맹점은 앞으로도 이 분류로 들어갑니다.', 'ok');
    });

    $('btnCsv').addEventListener('click', downloadCSV);
    $('btnTsv').addEventListener('click', copyTSV);
    $('btnReset').addEventListener('click', function () {
      if (!confirm('불러온 내역과 직접 바꾼 카테고리를 모두 지웁니다. 계속할까요?')) return;
      state.rows = []; state.files = []; state.overrides = {}; state.month = 'all';
      state.source = ''; state.category = ''; state.q = '';
      el.search.value = '';
      try { localStorage.removeItem(STORE_KEY); } catch (e) { }
      render();
      toast('모두 지웠습니다.', 'ok');
    });
    $('btnReclassify').addEventListener('click', function () {
      state.overrides = {};
      state.rows.forEach(function (r) {
        r.category = P.classify(r.merchant, r.industry, null);
        r.userCategory = false;
      });
      persist(); render();
      toast('가맹점·업종 기준으로 자동 분류를 다시 적용했습니다.', 'ok');
    });
  }

  function removeFile(idx) {
    var f = state.files[idx];
    if (!f) return;
    state.files.splice(idx, 1);
    state.rows = state.rows.filter(function (r) { return r.fileName !== f.name; });
    reanalyze();
    persist(); render();
    toast(f.source + ' 파일을 뺐습니다.', 'ok');
  }

  /* ---------------- 시작 ---------------- */
  document.addEventListener('DOMContentLoaded', function () {
    el.dropzone = $('dropzone');
    el.fileInput = $('fileInput');
    el.files = $('fileChips');
    el.month = $('monthSelect');
    el.source = $('sourceSelect');
    el.category = $('categorySelect');
    el.search = $('searchInput');
    el.dupToggle = $('dupToggle');
    el.depositToggle = $('depositToggle');
    el.myName = $('myNameInput');
    el.kpi = $('kpiGrid');
    el.bars = $('sourceBars');
    el.donut = $('donut');
    el.legend = $('legend');
    el.table = $('txTable');
    el.tableInfo = $('tableInfo');
    el.note = $('note');
    el.status = $('status');
    el.toast = $('toast');
    el.empty = $('emptyState');
    el.dashboard = $('dashboard');

    el.category.innerHTML = ['<option value="">카테고리 전체</option>'].concat(
      P.CATEGORY_KEYS.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; })
    ).join('');

    bind();
    restore();
    el.dupToggle.checked = state.excludeDuplicates;
    el.depositToggle.checked = state.showDeposits;
    el.myName.value = state.myName;
    reanalyze();
    render();
    ensureXLSX();
  });
})();
