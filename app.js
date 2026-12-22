// 자리 바꾸기: 화면과 저장
(function () {
  'use strict';
  var E = window.ENGINE, NS = 'http://www.w3.org/2000/svg';
  var MODES = [['basic', '기본'], ['group', '모둠'], ['exam', '시험'], ['u', 'U자'], ['custom', '사용자 지정']];
  var PARAMS = {
    basic: [['sections', '분단', 1, 6], ['cols', '열', 1, 3]],
    group: [['count', '모둠 수', 1, 12]],
    exam: [['cols', '열', 1, 10]],
    u: [['side', '옆줄', 1, 8], ['back', '뒷줄', 1, 12]],
    custom: []
  };
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    for (k in (attrs || {})) { if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); }
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  function sv(tag, attrs, text) {
    var n = document.createElementNS(NS, tag), k;
    for (k in (attrs || {})) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function fillNumbers(select, min, max, value) {   // 숫자 드롭다운
    clear(select);
    for (var v = min; v <= max; v++) { var o = el('option', { value: v, text: v }); if (v === value) o.selected = true; select.appendChild(o); }
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ---------- 상태 ----------
  function defaults() {
    var roster = [], order = [];
    for (var i = 1; i <= 24; i++) { roster.push({ no: i, name: '' }); order.push(i); }
    return {
      example: true, roster: roster, mode: 'basic', avoid: true,
      cfg: {
        basic: { sections: 3, cols: 2 }, group: { count: 6, pos: E.defaultGroupPos(6), names: [] },
        exam: { cols: 5, v: 2 }, u: { side: 3, back: 6, v: 4 }, custom: { desks: [] }
      },
      pins: {}, secret: {}, seats: { basic: order }, templates: [],
      flip: false, mix: false, apart: []
    };
  }
  var S = defaults();       // 저장하는 상태
  var R = [];               // 자리 기록 (새 것이 앞)
  var U = { tab: 'seat', pin: false, edit: false, sel: null, selGroup: null, secretOpen: false, guides: null, magnet: true,
            left: null, picked: [], order: null, groups: null, rec: null, trackNo: null, drag: null };

  function nos() { return S.roster.map(function (s) { return s.no; }); }
  function nameOf(no) { var s = S.roster[no - 1]; return s && s.name ? s.name : no + '번'; }
  function full(no) { var s = S.roster[no - 1]; return s && s.name ? no + ' ' + s.name : no + '번'; }
  function cfg() { return S.cfg[S.mode]; }
  function desks() { return E.buildDesks(S.mode, cfg(), S.roster.length); }
  function examByColumn(d) {
    var cols = d.cfg.exam.cols, len = (d.seats.exam || []).length, rows = Math.ceil(len / cols) || 1, map = [];
    for (var i = 0; i < rows * cols; i++) map.push((i % cols) * rows + Math.floor(i / cols));
    if (d.seats.exam) { var s = d.seats.exam; d.seats.exam = map.map(function () { return null; }); s.forEach(function (no, i) { if (map[i] != null) d.seats.exam[map[i]] = no; }); }
    var p = {}; for (var k in (d.pins.exam || {})) if (map[k] != null) p[map[k]] = d.pins.exam[k];
    if (d.pins.exam) d.pins.exam = p;
    for (k in (d.secret.exam || {})) if (map[d.secret.exam[k]] != null) d.secret.exam[k] = map[d.secret.exam[k]];
    d.cfg.exam.v = 2;
  }
  function uSidesFirst(d) {
    var A = d.cfg.u.side, B = d.cfg.u.back, ring = 2 * A + B, map = [];
    for (var o = 0; o < 2; o++) for (var j = 0; j < ring; j++)
      map.push(j < A ? o * 2 * A + j : j < A + B ? 4 * A + o * B + j - A : o * 2 * A + A + (A - 1 - (j - A - B)));
    if (d.seats.u) { var s = []; d.seats.u.forEach(function (no, i) { if (map[i] != null) s[map[i]] = no; }); d.seats.u = Array.from({ length: 2 * ring }, function (_, i) { return s[i] == null ? null : s[i]; }); }
    var p = {}; for (var k in (d.pins.u || {})) if (map[k] != null) p[map[k]] = d.pins.u[k];
    if (d.pins.u) d.pins.u = p;
    for (k in (d.secret.u || {})) if (map[d.secret.u[k]] != null) d.secret.u[k] = map[d.secret.u[k]];
    d.cfg.u.v = 4;
  }
  function seats() {
    var n = desks().length, s = S.seats[S.mode] || (S.seats[S.mode] = nos().slice(0, n));  // 처음 쓰는 모드는 번호 순서로 앉힌다
    while (s.length < n) s.push(null);
    s.length = n;
    return s;
  }
  function pins() { return S.pins[S.mode] || (S.pins[S.mode] = {}); }
  function secret() { return S.secret[S.mode] || (S.secret[S.mode] = {}); }
  function prune() {      // 없어진 책상의 고정을 지운다
    var n = desks().length, p = pins(), s = secret(), k;
    for (k in p) if (+k >= n) delete p[k];
    for (k in s) if (s[k] >= n) delete s[k];
  }
  function gnames() {
    if (S.mode !== 'group') return null;
    var c = cfg(), out = [];
    for (var i = 0; i < c.count; i++) out.push(c.names[i] || (i + 1) + '모둠');
    return out;
  }
  function rules() {
    var sex = {};
    S.roster.forEach(function (st) { if (st.sex) sex[st.no] = st.sex; });
    return { sex: sex, mix: S.mix, apart: S.apart };
  }
  function today() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function msg(id, text) { $(id).textContent = text || ''; }

  // 두 번 눌러야 실행되는 단추 (confirm 대신)
  function twice(btn, label, fn) {
    if (btn.hasAttribute('data-armed')) { disarm(btn); fn(); return; }
    btn.setAttribute('data-armed', btn.textContent);
    btn.textContent = label;
  }
  function disarm(btn) {
    if (!btn.hasAttribute('data-armed')) return;
    btn.textContent = btn.getAttribute('data-armed');
    btn.removeAttribute('data-armed');
  }

  // ---------- 저장 ----------
  // 학급 목록 문서(classes)와 학급마다 상태 문서·기록 모음. 첫 학급(c1)은 예전 자리(main)를 그대로 쓴다.
  var store = { mode: 'wait', db: null, uid: null, main: null, col: null }, saveTimer = null, chain = Promise.resolve();
  var C = { list: [{ id: 'c1', name: '우리 반' }], current: 'c1' };
  function docName(cid) { return cid === 'c1' ? 'main' : 'class-' + cid; }
  function localKey(kind, cid) { return 'seat.' + kind + (cid === 'c1' ? '' : '.' + cid); }
  function timeout(p, ms) {
    return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, ms); })]);
  }
  function status(t) { $('status').textContent = t; }
  function apply(main, records) {
    S = defaults();
    if (main) {
      var d = defaults(), m = clone(main), k;
      for (k in m) if (k !== 'cfg') d[k] = m[k];
      for (k in (m.cfg || {})) d.cfg[k] = m.cfg[k];
      if (d.cfg.exam.v !== 2) examByColumn(d);  // 줄마다 왼→오로 매기던 시험 책상 순서를 열마다 앞→뒤로 옮긴다
      if (d.cfg.u.v === 3) uSidesFirst(d);   // 뒷줄부터 이어지던 책상 순서를 옆줄 먼저로 옮긴다
      if (d.cfg.u.v !== 4) {         // 예전 U자 모양으로 저장한 설정은 지금 기본값으로 바꾼다
        d.cfg.u = defaults().cfg.u;
        delete d.seats.u; delete d.pins.u; delete d.secret.u;
      }
      S = d;
    }
    R = records.map(clone).sort(function (a, b) { return a.id < b.id ? 1 : -1; });
  }
  function readLocal(key, empty) {
    try { return JSON.parse(localStorage.getItem(key)) || empty; } catch (e) { return empty; }
  }
  async function readClass(cid) {
    if (store.mode === 'db') {
      var main = store.db.doc('data/users/' + store.uid + '/' + docName(cid)), col = main.collection('records');
      var snap = await timeout(main.get(), 10000);
      if (!snap.exists && snap.metadata && snap.metadata.fromCache) throw new Error('cache only');
      var rs = await timeout(col.get(), 10000);
      store.main = main; store.col = col;
      apply(snap.exists ? snap.data() : null, rs.docs.map(function (d) { return d.data(); }));
    } else {
      apply(readLocal(localKey('main', cid), null), readLocal(localKey('records', cid), []));
    }
  }
  async function load() {
    try {
      if (!window.claude || !window.claude.use) throw new Error('no claude');
      var got = await timeout(Promise.all([window.claude.use('db'), window.claude.use('user')]), 10000);
      var id = got[1] && await got[1].id();
      if (!got[0] || !id) throw new Error('no db');
      store.db = got[0]; store.uid = id; store.mode = 'db';
      var idx = await timeout(store.db.doc('data/users/' + id + '/classes').get(), 10000);
      if (!idx.exists && idx.metadata && idx.metadata.fromCache) throw new Error('cache only');
      if (idx.exists) C = clone(idx.data());
      await readClass(C.current);
    } catch (e) {
      store.mode = 'local';
      var pg = window.SEAT_PAGES, first = localStorage.getItem('seat.classes') === null && localStorage.getItem('seat.main') === null;
      if (pg && first && pg.className) C = { list: [{ id: 'c1', name: pg.className }], current: 'c1' };
      C = readLocal('seat.classes', C);
      await readClass(C.current);
      if (pg && first && pg.roster) {       // 웹 페이지 판: 처음 열면 정해 둔 학급 명단으로 시작한다
        S.roster = E.parseRoster(pg.roster); S.example = false; S.seats = {};
        saveIndex(); writeState();
      }
      $('notice').textContent = pg ? '이 페이지는 이 기기의 브라우저에만 저장합니다. 다른 기기와는 공유되지 않습니다.'
        : '저장소에 연결하지 못했습니다. 지금 바꾸는 내용은 이 기기의 브라우저에만 저장합니다.';
      $('notice').hidden = false;
    }
    status('');
    $('main').classList.remove('loading');
    afterLoad();
  }
  function afterLoad() {
    U.sel = null; U.selGroup = null; U.pin = false; U.edit = S.mode === 'custom' && !S.cfg.custom.desks.length;
    U.left = null; U.picked = []; U.order = null; U.groups = null; U.rec = null; U.trackNo = null;
    renderClasses(); renderAll();
    msg('seatMsg', S.example ? '예시 명단(1~24번)입니다. 오른쪽 위 명단 단추로 우리 반 이름을 넣으세요.' : '');
  }
  function saveIndex() {
    var body = clone(C);
    write(function () {
      if (store.mode === 'db') return store.db.doc('data/users/' + store.uid + '/classes').set(body);
      localStorage.setItem('seat.classes', JSON.stringify(body));
    });
  }
  function flush() {        // 학급을 바꾸기 전에 기다리던 저장을 바로 한다
    if (!saveTimer) return chain;
    clearTimeout(saveTimer); saveTimer = null;
    return writeState();
  }
  function write(fn) {
    status('저장 중');
    chain = chain.then(fn).then(function () { status('저장됨'); }, function () { status('저장하지 못했습니다'); });
    return chain;
  }
  function writeState() {
    var body = clone(S), cid = C.current, main = store.main;
    return write(function () {
      if (store.mode === 'db') return main.set(body);
      localStorage.setItem(localKey('main', cid), JSON.stringify(body));
    });
  }
  function save() {
    if (store.mode === 'wait') return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { saveTimer = null; writeState(); }, 600);
  }
  function saveRecords(rec, remove) {
    var col = store.col, cid = C.current, all = JSON.stringify(R);
    write(function () {
      if (store.mode === 'db') return remove ? col.doc(rec.id).delete() : col.doc(rec.id).set(clone(rec));
      localStorage.setItem(localKey('records', cid), all);
    });
  }

  // ---------- 구글 시트 ----------
  // 기록을 남기거나 지울 때 모든 학급의 기록을 '자리 기록' 탭에 학생 한 명당 한 줄로 다시 쓴다.
  var SHEET_ID = '1_TTfOVWHx3-69Go9OUmP7c-I1u1gq3W95g6Fuab7PrU', SHEET_SERVER = 'Google Sheets', TAB = "'자리 기록'";
  var SHEET_ERR = {
    needs_reauth: '구글 시트 커넥터 로그인이 만료됐습니다. claude.ai 설정의 커넥터에서 다시 연결해 주세요.',
    server_not_connected: '구글 시트 커넥터가 연결되어 있지 않습니다. claude.ai 설정의 커넥터에서 Google Sheets를 연결해 주세요.',
    not_in_manifest: '이 앱에서 구글 시트 사용을 허용하지 않았습니다. "시트에 다시 쓰기"를 누르면 허용 창이 다시 뜹니다.',
    approval_required: '구글 시트 사용 승인이 필요합니다. "시트에 다시 쓰기"를 눌러 승인해 주세요.',
    server_unavailable: '구글 시트가 잠시 응답하지 않습니다. 조금 뒤 "시트에 다시 쓰기"를 눌러 주세요.'
  };
  var sheetBusy = null, sheetAgain = false;
  async function sheetCall(tool, input) {
    var m = window.claude && window.claude.use ? await window.claude.use('mcp') : null;
    if (!m) throw { code: 'unavailable' };
    return m.callTool(SHEET_SERVER, tool, input, { cache: false });
  }
  function rowsFor(cname, roster, rec) {
    var name = function (no) { var st = roster[no - 1]; return st && st.name ? st.name : no + '번'; };
    var out = [];
    rec.seats.forEach(function (no, i) {
      if (no == null) return;
      var d = rec.desks[i], pr = [], gm = [];
      rec.desks.forEach(function (o, j) {
        var other = rec.seats[j];
        if (j === i || other == null) return;
        if (d.p != null && o.p === d.p) pr.push(name(other));
        if (d.g != null && o.g === d.g) gm.push(name(other));
      });
      out.push(["'" + cname, "'" + rec.date, "'" + rec.title, modeName(rec.mode), i + 1, no, "'" + name(no), "'" + pr.join(', '), "'" + gm.join(', '), "'" + rec.id]);
    });
    return out.sort(function (a, b) { return a[5] - b[5]; });
  }
  async function classData(c) {           // 다른 학급의 명단과 기록
    if (c.id === C.current) return { roster: S.roster, records: R };
    if (store.mode === 'db') {
      var main = store.db.doc('data/users/' + store.uid + '/' + docName(c.id));
      var snap = await main.get(), rs = await main.collection('records').get();
      return { roster: snap.exists ? (snap.data().roster || []) : [], records: rs.docs.map(function (d) { return d.data(); }) };
    }
    return { roster: (readLocal(localKey('main', c.id), {}) || {}).roster || [], records: readLocal(localKey('records', c.id), []) };
  }
  async function sheetRows() {
    var rows = [];
    for (var k = 0; k < C.list.length; k++) {
      var c = C.list[k], data = await classData(c);
      data.records.slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : 1; })
        .forEach(function (rec) { rows = rows.concat(rowsFor(c.name, data.roster, rec)); });
    }
    return rows;
  }
  async function writeSheet(rows) {
    await sheetCall('batch_clear_values', { spreadsheetId: SHEET_ID, ranges: [TAB + '!A2:J'] });
    if (!rows.length) return;
    try {
      await sheetCall('update_values', { spreadsheetId: SHEET_ID, range: TAB + '!A2', values: rows });
    } catch (e) {          // 시트 줄이 모자라면 들어가는 만큼 쓰고 나머지는 덧붙인다(덧붙이기는 줄을 늘린다)
      var m = (String((e && e.message) || '') + JSON.stringify((e && e.result) || '')).match(/Max rows: (\d+)/);
      if (!m) throw e;
      var fit = Math.max(0, +m[1] - 1);
      if (fit) await sheetCall('update_values', { spreadsheetId: SHEET_ID, range: TAB + '!A2', values: rows.slice(0, fit) });
      await sheetCall('append_values', { spreadsheetId: SHEET_ID, range: TAB + '!A1', values: rows.slice(fit) });
    }
  }
  function sheetNote(t) { msg('sheetMsg', t); }
  // 한 번에 하나만 쓰고, 쓰는 중에 또 바뀌면 끝난 뒤 한 번 더 쓴다
  function syncSheet() {
    if (store.mode === 'wait' || window.SEAT_PAGES) return Promise.resolve();
    if (sheetBusy) { sheetAgain = true; return sheetBusy; }
    sheetNote('구글 시트에 쓰는 중');
    sheetBusy = sheetRows().then(writeSheet).then(function () {
      sheetNote('구글 시트에 맞췄습니다 (' + new Date().toTimeString().slice(0, 5) + ')');
    }, function (e) {
      sheetNote(SHEET_ERR[e && e.code] || (e && e.code === 'unavailable' ? '이 화면에서는 구글 시트를 쓸 수 없습니다. claude.ai에서 앱을 열어 주세요.' : '구글 시트에 쓰지 못했습니다. 잠시 뒤 "시트에 다시 쓰기"를 눌러 주세요.'));
    }).then(function () {
      sheetBusy = null;
      if (sheetAgain) { sheetAgain = false; return syncSheet(); }
    });
    return sheetBusy;
  }

  // 시트에서 불러오기: 기록 ID로 앱의 기록을 찾아 날짜·기록 이름·자리(책상↔번호)를 시트대로 바꾸고,
  // 시트에 줄이 하나도 없는 기록은 지운다. 짝·같은 모둠·이름·모드 열은 앱이 계산하므로 읽지 않는다.
  function applyRows(rec, rows) {          // 시트 줄대로 바꾼 기록. 책상·번호가 틀리면 null
    var seats = rec.desks.map(function () { return null; }), used = {};
    for (var k = 0; k < rows.length; k++) {
      var desk = Number(rows[k][4]), no = Number(rows[k][5]);
      if (!(desk % 1 === 0 && desk >= 1 && desk <= seats.length) || !(no % 1 === 0 && no >= 1 && no <= 40)) return null;
      if (used[no] || seats[desk - 1] != null) return null;
      used[no] = true; seats[desk - 1] = no;
    }
    var out = clone(rec);
    out.date = String(rows[0][1] || '').trim() || rec.date;
    out.title = String(rows[0][2] || '').trim() || rec.title;
    out.seats = seats;
    return out;
  }
  function putRecords(c, list, changed, removed) {
    if (c.id === C.current) {
      R = list;
      changed.forEach(function (r) { saveRecords(r); });
      removed.forEach(function (r) { saveRecords(r, true); });
      return;
    }
    if (store.mode === 'db') {
      var col = store.db.doc('data/users/' + store.uid + '/' + docName(c.id)).collection('records');
      return write(function () {
        return Promise.all(changed.map(function (r) { return col.doc(r.id).set(clone(r)); })
          .concat(removed.map(function (r) { return col.doc(r.id).delete(); })));
      });
    }
    localStorage.setItem(localKey('records', c.id), JSON.stringify(list));
  }
  async function loadSheet() {
    if (sheetBusy) await sheetBusy;
    sheetNote('구글 시트를 읽는 중');
    var res;
    try {
      res = await sheetCall('get_values', { spreadsheetId: SHEET_ID, range: TAB + '!A2:J' });
    } catch (e) {
      sheetNote(SHEET_ERR[e && e.code] || (e && e.code === 'unavailable' ? '이 화면에서는 구글 시트를 쓸 수 없습니다. claude.ai에서 앱을 열어 주세요.' : '구글 시트를 읽지 못했습니다. 잠시 뒤 다시 눌러 주세요.'));
      return;
    }
    var p = res && res.payload, by = {}, known = {}, n = { changed: 0, removed: 0 }, bad = [];
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch (e) { p = null; } }
    ((p && p.values) || []).forEach(function (r) {
      var id = String(r[9] || '').trim();
      if (id) (by[id] = by[id] || []).push(r);
    });
    if (!Object.keys(by).length) { sheetNote('시트에 기록 ID가 있는 줄이 없어 불러오지 않았습니다.'); return; }
    for (var k = 0; k < C.list.length; k++) {
      var c = C.list[k], data = await classData(c), list = [], changed = [], removed = [];
      data.records.forEach(function (rec) {
        known[rec.id] = true;
        if (!by[rec.id]) { removed.push(rec); n.removed++; return; }
        var nr = applyRows(rec, by[rec.id]);
        if (!nr) { bad.push(rec.title); list.push(rec); return; }
        if (JSON.stringify(nr) !== JSON.stringify(rec)) { changed.push(nr); n.changed++; }
        list.push(nr);
      });
      if (changed.length || removed.length) await putRecords(c, list, changed, removed);
    }
    var unknown = Object.keys(by).filter(function (id) { return !known[id]; }).length;
    U.rec = null;
    renderLog();
    var t = '시트에서 불러왔습니다: 바뀐 기록 ' + n.changed + '개, 지운 기록 ' + n.removed + '개.';
    if (bad.length) t += ' 책상·번호가 틀려 건너뛴 기록: ' + bad.join(', ') + '.';
    if (unknown) t += ' 앱에 없는 기록 ID ' + unknown + '개는 건너뛰었습니다.';
    if (bad.length || unknown) { sheetNote(t + ' 시트를 고친 뒤 다시 불러오세요.'); return; }
    await syncSheet();                     // 짝·같은 모둠 열을 새 자리대로 다시 쓴다
    sheetNote(t);
  }

  // ---------- 학급 ----------
  function className() { return (C.list.filter(function (c) { return c.id === C.current; })[0] || {}).name || ''; }
  function renderClasses() {
    var pick = $('classPick');
    clear(pick);
    C.list.forEach(function (c) { var o = el('option', { value: c.id, text: c.name }); if (c.id === C.current) o.selected = true; pick.appendChild(o); });
    var list = $('classList');
    clear(list);
    C.list.forEach(function (c) { list.appendChild(el('li', { text: c.name + (c.id === C.current ? ' (지금 학급)' : '') })); });
    $('className').value = className();
    $('btnClassDel').disabled = C.list.length < 2;
  }
  async function switchClass(cid) {
    if (cid === C.current) return;
    await flush();
    C.current = cid;
    saveIndex();
    $('main').classList.add('loading');
    try { await readClass(cid); } catch (e) { msg('seatMsg', '학급 자료를 불러오지 못했습니다. 잠시 뒤 다시 고르세요.'); }
    $('main').classList.remove('loading');
    afterLoad();
    msg('seatMsg', '"' + className() + '" 학급을 열었습니다.' + (S.example ? ' 명단 단추로 이름을 넣으세요.' : ''));
  }
  async function addClass() {
    var name = $('classNew').value.trim();
    if (!name) { msg('classMsg', '새 학급 이름을 적으세요.'); return; }
    var n = 2;
    while (C.list.some(function (c) { return c.id === 'c' + n; })) n++;
    C.list.push({ id: 'c' + n, name: name.slice(0, 16) });
    $('classNew').value = '';
    msg('classMsg', '');
    $('classDlg').hidden = true;
    await switchClass('c' + n);
  }
  function renameClass() {
    var name = $('className').value.trim().slice(0, 16), c = C.list.filter(function (x) { return x.id === C.current; })[0];
    if (!name || !c) return;
    c.name = name;
    saveIndex(); renderClasses(); syncSheet();
    msg('classMsg', '학급 이름을 바꿨습니다.');
  }
  async function deleteClass() {
    if (C.list.length < 2) return;
    var cid = C.current, main = store.main, col = store.col, recs = R.slice();
    clearTimeout(saveTimer); saveTimer = null;
    write(function () {
      if (store.mode === 'db') {
        return Promise.all(recs.map(function (r) { return col.doc(r.id).delete(); })).then(function () { return main.delete(); });
      }
      localStorage.removeItem(localKey('main', cid)); localStorage.removeItem(localKey('records', cid));
    });
    C.list = C.list.filter(function (c) { return c.id !== cid; });
    C.current = '';
    $('classDlg').hidden = true;
    await switchClass(C.list[0].id);
    syncSheet();
  }

  // ---------- 교실 그림 ----------
  // 교탁에서 보기: 교실을 반 바퀴 돌려 칠판이 아래로 간다
  function flipped(ds) {
    return ds.map(function (d) { return { x: E.ROOM.w - d.x, y: E.ROOM.h - d.y, r: E.norm(d.r + 180), p: d.p, g: d.g }; });
  }
  function drawRoom(svg, ds, st, o) {
    o = o || {};
    clear(svg);
    if (o.flip) ds = flipped(ds);
    var by = o.flip ? E.ROOM.h - 42 : 14;
    // 편집 중에는 교실 전체, 아니면 칠판과 책상이 꽉 차게 보여 준다
    var x0 = 0, y0 = 0, x1 = E.ROOM.w, y1 = E.ROOM.h;
    if (!o.whole) { x0 = 300; x1 = 660; y0 = by - 14; y1 = by + 46; }
    ds.forEach(function (d) {
      x0 = Math.min(x0, d.x - 60); x1 = Math.max(x1, d.x + 60); y0 = Math.min(y0, d.y - 60); y1 = Math.max(y1, d.y + 60);
    });
    svg.setAttribute('viewBox', [x0, y0, x1 - x0, y1 - y0].join(' '));
    svg.appendChild(sv('rect', { 'class': 'board', x: 330, y: by, width: 300, height: 28, rx: 4 }));
    svg.appendChild(sv('text', { 'class': 'board-text', x: 480, y: by + 19, 'text-anchor': 'middle' }, '칠판'));

    if (o.gnames) {
      var box = {};
      ds.forEach(function (d) {
        if (d.g == null) return;
        var h = E.half(d), b = box[d.g] || (box[d.g] = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 });
        b.x0 = Math.min(b.x0, d.x - h.w); b.x1 = Math.max(b.x1, d.x + h.w); b.y0 = Math.min(b.y0, d.y - h.h); b.y1 = Math.max(b.y1, d.y + h.h);
      });
      Object.keys(box).forEach(function (g) {
        var b = box[g], cx = (b.x0 + b.x1) / 2, label = o.gnames[g] || '';
        var cy = (b.y0 + b.y1) / 2;
        if (o.where) label += ' · ' + (o.flip ? E.posLabel(E.ROOM.w - cx, E.ROOM.h - cy) : E.posLabel(cx, cy));
        svg.appendChild(sv('text', { 'class': 'glabel' + (o.selGroup === +g ? ' sel' : ''), x: cx, y: b.y0 - 8 }, label));
      });
    }
    if (o.guides) {
      if (o.guides.gx != null) svg.appendChild(sv('line', { 'class': 'guide', x1: o.guides.gx, x2: o.guides.gx, y1: y0, y2: y1 }));
      if (o.guides.gy != null) svg.appendChild(sv('line', { 'class': 'guide', y1: o.guides.gy, y2: o.guides.gy, x1: x0, x2: x1 }));
    }
    ds.forEach(function (d, i) {
      var no = st[i], h = E.half(d);
      var g = sv('g', {
        'class': 'desk' + (no == null ? ' empty' : '') + (o.sel === i ? ' sel' : ''), 'data-i': i,
        transform: 'translate(' + d.x + ' ' + d.y + ') rotate(' + d.r + ')'
      });
      if (o.interactive) { g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); }
      g.appendChild(sv('title', null, (i + 1) + '번 책상' + (no == null ? ', 빈자리' : ', ' + full(no))));
      g.appendChild(sv('rect', { 'class': 'chair', x: -15, y: E.H / 2 + 2, width: 30, height: 7, rx: 3 }));
      g.appendChild(sv('rect', { 'class': 'top', x: -E.W / 2, y: -E.H / 2, width: E.W, height: E.H, rx: 5 }));
      var inner = sv('g', { transform: 'rotate(' + (-d.r) + ')' });
      if (no != null) {
        var s = S.roster[no - 1], name = s && s.name;
        if (name) {
          inner.appendChild(sv('text', { 'class': 'no', y: -7 }, no));
          var t = sv('text', { 'class': 'name', y: 9 }, name), room = 2 * h.w - 6;
          if (name.length * 13 > room) { t.setAttribute('textLength', room); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
          inner.appendChild(t);
        } else {
          inner.appendChild(sv('text', { 'class': 'big', y: 6 }, no));
        }
        if (o.pins && o.pins[i] === no) {
          inner.appendChild(sv('path', { 'class': 'lock', transform: 'translate(' + (h.w - 11) + ' ' + (-h.h + 4) + ')',
            d: 'M0 5h8v6H0z M1.5 5V3.5a2.5 2.5 0 0 1 5 0V5H5V3.5a1 1 0 0 0-2 0V5z' }));
        }
      }
      if (o.numbers) {
        inner.appendChild(sv('circle', { 'class': 'badge', cx: -h.w + 9, cy: -h.h + 9, r: 7.5 }));
        inner.appendChild(sv('text', { 'class': 'badge-t', x: -h.w + 9, y: -h.h + 12 }, i + 1));
      }
      g.appendChild(inner);
      if (o.handle === i) {
        g.appendChild(sv('line', { 'class': 'handle-line', x1: 0, y1: -E.H / 2, x2: 0, y2: -E.H / 2 - 20 }));
        g.appendChild(sv('circle', { 'class': 'handle', cx: 0, cy: -E.H / 2 - 24, r: 7 }));
      }
      svg.appendChild(g);
    });
  }

  // ---------- 자리 탭 ----------
  function renderParams() {
    var box = $('params'), c = cfg();
    clear(box);
    PARAMS[S.mode].forEach(function (p) {
      var input = el('select', { id: 'p-' + p[0] });
      fillNumbers(input, p[2], p[3], c[p[0]]);
      input.addEventListener('change', function () {
        var v = +input.value;
        if (c[p[0]] === v) return;
        c[p[0]] = v;
        if (S.mode === 'group') { c.pos = E.defaultGroupPos(v); U.selGroup = null; renderEditBar(); }
        prune(); save(); renderSeat();
      });
      box.appendChild(el('label', { text: p[1] + ' ' }, [input]));
    });
  }
  function renderSeat() {
    var ds = desks(), st = seats(), custom = S.mode === 'custom', canEdit = custom || S.mode === 'group';
    Array.prototype.forEach.call($('modes').children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === S.mode); });
    $('avoid').checked = !!S.avoid;
    $('btnPin').setAttribute('aria-pressed', U.pin);
    $('btnEdit').hidden = !canEdit;
    $('btnEdit').setAttribute('aria-pressed', U.edit && canEdit);
    $('btnToCustom').hidden = custom;
    $('editBar').hidden = !(U.edit && canEdit);
    $('room').setAttribute('class', 'room' + (U.edit && canEdit ? ' editing' : ''));
    $('flip').checked = !!S.flip;
    $('mix').checked = !!S.mix;
    $('btnApart').textContent = '떨어뜨리기' + (S.apart.length ? ' ' + S.apart.length + '쌍' : '');
    drawRoom($('room'), ds, st, {
      interactive: true, whole: U.edit && canEdit, flip: S.flip && !(U.edit && canEdit), gnames: gnames(), where: true, pins: pins(), numbers: U.secretOpen || (U.edit && custom),
      sel: U.sel, selGroup: U.edit ? U.selGroup : null, handle: U.edit && custom ? U.sel : null, guides: U.guides
    });
    if (custom && !ds.length) msg('seatMsg', '배치 편집에서 책상을 추가하거나, 다른 모드의 배치를 가져오세요.');
    $('btnRoster').textContent = '명단 ' + S.roster.length + '명';
    $('rosterCount').value = S.roster.length;
  }
  function setMode(m) {
    S.mode = m; U.sel = null; U.selGroup = null; U.guides = null; U.pin = false;
    U.edit = m === 'custom' && !cfg().desks.length;
    msg('seatMsg', '');
    disarm($('btnToCustom'));
    renderParams(); renderEditBar(); renderSecret(); renderSeat(); save();
  }
  function doShuffle() {
    var r = E.shuffleSeats(desks(), nos(), { pins: pins(), secret: secret(), avoid: S.avoid, records: R, rules: rules() });
    S.seats[S.mode] = r.seats; U.sel = null;
    var notes = [];
    if (S.avoid && R.length) notes.push('전에 짝이었던 쌍 ' + r.repeats + '쌍');
    if (r.broken.mix) notes.push('남녀 짝이 안 된 쌍 ' + r.broken.mix + '쌍');
    if (r.broken.apart) notes.push('떨어뜨리지 못한 쌍 ' + r.broken.apart + '쌍');
    if (r.unseated.length) msg('seatMsg', '책상이 모자라 ' + r.unseated.length + '명이 앉지 못했습니다: ' + r.unseated.map(full).join(', '));
    else msg('seatMsg', '섞었습니다.' + (notes.length ? ' ' + notes.join(', ') + '.' : ''));
    if (S.example) msg('seatMsg', '예시 명단으로 섞었습니다. 명단 단추로 우리 반 이름을 넣으세요.');
    save(); renderSeat();
  }
  // 번호순: 출석번호 순서대로 책상 순서에 앉힌다(고정·조건은 보지 않는다)
  function seatByNumber() {
    if (shuffling) return;
    var n = desks().length, all = nos();
    S.seats[S.mode] = all.slice(0, n); U.sel = null;
    msg('seatMsg', all.length > n ? '책상이 모자라 ' + (all.length - n) + '명이 앉지 못했습니다: ' + all.slice(n).map(full).join(', ') : '번호 순서대로 앉혔습니다.');
    save(); renderSeat();
  }
  // 섞기 효과: 3초 동안 자리를 빠르게 바꿔 보여 주며 가운데에 3·2·1을 띄운 뒤 실제로 섞는다
  var shuffling = null;
  function shuffleWithCount() {
    if (shuffling) return;
    if (!window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.__noSpin) { doShuffle(); return; }
    var m = S.mode, real = S.seats[m].slice(), ticks = 0, cd = $('countdown'), btn = $('btnShuffle');
    function show(n) { cd.textContent = n; }
    btn.disabled = true; cd.hidden = false; show(3);
    shuffling = setInterval(function () {
      ticks++;
      if (ticks < 30) {
        if (ticks % 10 === 0) show(3 - ticks / 10);
        if (S.mode === m) { S.seats[m] = E.shuffled(real, Math.random); renderSeat(); }
        return;
      }
      clearInterval(shuffling); shuffling = null;
      S.seats[m] = real; cd.hidden = true; btn.disabled = false;
      if (S.mode === m) doShuffle(); else renderSeat();
    }, 100);
  }
  function clickDesk(i) {
    if (shuffling) return;
    var st = seats(), p = pins();
    if (U.pin) {
      if (st[i] == null) { msg('seatMsg', '빈 책상은 고정할 수 없습니다.'); return; }
      if (p[i] === st[i]) delete p[i]; else p[i] = st[i];
      msg('seatMsg', p[i] ? full(st[i]) + ' 자리를 고정했습니다.' : '고정을 풀었습니다.');
    } else if (U.sel == null) {
      U.sel = i; msg('seatMsg', '바꿀 책상을 하나 더 누르세요.');
    } else {
      if (U.sel !== i) {
        var t = st[i]; st[i] = st[U.sel]; st[U.sel] = t;
        delete p[i]; delete p[U.sel];
        msg('seatMsg', '두 자리를 바꿨습니다.');
      } else msg('seatMsg', '');
      U.sel = null;
    }
    save(); renderSeat();
  }
  function record() {
    if (shuffling) return;
    var st = seats();
    if (!st.some(function (x) { return x != null; })) { msg('seatMsg', '앉은 학생이 없어 기록하지 않았습니다.'); return; }
    var rec = {
      id: 'r' + Date.now(), date: today(), title: $('recTitle').value.trim() || (new Date().getMonth() + 1) + '월 자리', mode: S.mode,
      desks: desks().map(function (d) { return { x: d.x, y: d.y, r: d.r, p: d.p, g: d.g }; }), seats: st.slice(), gnames: gnames()
    };
    R.unshift(rec);
    saveRecords(rec);
    syncSheet();
    msg('seatMsg', '"' + rec.title + '" 기록을 남겼습니다. 기록 탭에서 볼 수 있습니다.');
  }
  function toCustom() {
    var ds = desks();
    S.seats.custom = seats().slice(); S.pins.custom = clone(pins()); S.secret.custom = clone(secret());
    S.cfg.custom.desks = ds.map(function (d) { return { x: d.x, y: d.y, r: d.r }; });
    setMode('custom');
  }

  // 배치 편집 줄: 모둠은 이름·위치, 사용자 지정은 책상 도구와 템플릿
  function renderEditBar() {
    var bar = $('editBar');
    clear(bar);
    if (S.mode === 'group') {
      if (U.selGroup == null) { bar.appendChild(el('span', { 'class': 'msg', text: '모둠을 끌어 옮기거나, 눌러서 이름과 위치를 고치세요.' })); return; }
      var c = cfg(), gi = U.selGroup;
      var name = el('input', { type: 'text', id: 'gName', maxlength: 10, size: 10, value: gnames()[gi] });
      name.addEventListener('input', function () { c.names[gi] = name.value.trim(); save(); renderSeat(); });
      var where = el('select', { id: 'gPos' }), now = E.posLabel(c.pos[gi].x, c.pos[gi].y);
      E.anchors().forEach(function (a, k) { var o = el('option', { value: k, text: a.label }); if (a.label === now) o.selected = true; where.appendChild(o); });
      where.addEventListener('change', function () { var a = E.anchors()[+where.value]; c.pos[gi] = { x: a.x, y: a.y }; save(); renderSeat(); });
      bar.appendChild(el('label', { text: '모둠 이름 ' }, [name]));
      bar.appendChild(el('label', { text: '위치 ' }, [where]));
      return;
    }
    if (S.mode !== 'custom') return;
    function tool(id, label, fn) { var b = el('button', { type: 'button', id: id, text: label }); b.addEventListener('click', fn); bar.appendChild(b); return b; }
    tool('cAdd', '책상 추가', function () { addDesk(); });
    tool('cDup', '복제', function () { if (U.sel != null) addDesk(cfg().desks[U.sel]); });
    tool('cDel', '삭제', function () { if (U.sel != null) dropDesk(U.sel); });
    tool('cLeft', '왼쪽 15°', function () { turn(-15); });
    tool('cRight', '오른쪽 15°', function () { turn(15); });
    var mag = el('input', { type: 'checkbox', id: 'magnet' });
    mag.checked = U.magnet;
    mag.addEventListener('change', function () { U.magnet = mag.checked; });
    bar.appendChild(el('label', null, [mag, document.createTextNode(' 자석')]));
    bar.appendChild(el('span', { 'class': 'grow' }));
    var pick = el('select', { id: 'tplPick', 'aria-label': '템플릿' });
    pick.appendChild(el('option', { value: '', text: S.templates.length ? '템플릿 고르기' : '저장한 템플릿 없음' }));
    S.templates.forEach(function (t, k) { pick.appendChild(el('option', { value: k, text: t.name + ' (' + t.desks.length + ')' })); });
    bar.appendChild(pick);
    tool('tplLoad', '불러오기', function () {
      var t = S.templates[pick.value];
      if (!t || pick.value === '') return;
      S.cfg.custom.desks = clone(t.desks); S.seats.custom = []; S.pins.custom = {}; S.secret.custom = {}; U.sel = null;
      msg('seatMsg', '"' + t.name + '" 템플릿을 불러왔습니다.');
      save(); renderSeat();
    });
    var delBtn = tool('tplDel', '템플릿 지우기', function () {
      if (pick.value === '') return;
      twice(delBtn, '한 번 더 누르면 지움', function () { S.templates.splice(+pick.value, 1); save(); renderEditBar(); });
    });
    var tname = el('input', { type: 'text', id: 'tplName', maxlength: 16, size: 9, placeholder: '템플릿 이름', 'aria-label': '템플릿 이름' });
    bar.appendChild(tname);
    tool('tplSave', '템플릿 저장', function () {
      var n = tname.value.trim();
      if (!n || !cfg().desks.length) { msg('seatMsg', '템플릿 이름을 적고 책상을 하나 이상 놓으세요.'); return; }
      S.templates = S.templates.filter(function (t) { return t.name !== n; });
      S.templates.push({ name: n, desks: clone(cfg().desks) });
      msg('seatMsg', '"' + n + '" 템플릿을 저장했습니다.');
      save(); renderEditBar();
    });
  }
  function addDesk(from) {
    var ds = cfg().desks, d = from ? { x: from.x + 70, y: from.y, r: from.r } : { x: 480, y: 300, r: 0 };
    while (ds.some(function (o) { return Math.abs(o.x - d.x) < 5 && Math.abs(o.y - d.y) < 5; })) { d.x += 20; d.y += 20; }
    ds.push(d); seats();
    U.sel = ds.length - 1;
    msg('seatMsg', '책상을 끌어 옮기고, 위 손잡이로 돌리세요.');
    save(); renderSeat();
  }
  function dropDesk(i) {
    var p = pins(), s = secret(), np = {}, k;
    cfg().desks.splice(i, 1);
    (S.seats.custom || []).splice(i, 1);
    for (k in p) if (+k !== i) np[+k > i ? +k - 1 : k] = p[k];
    S.pins.custom = np;
    for (k in s) { if (s[k] === i) delete s[k]; else if (s[k] > i) s[k]--; }
    U.sel = null;
    save(); renderSecret(); renderSeat();
  }
  function turn(by) {
    if (U.sel == null) return;
    var d = cfg().desks[U.sel];
    d.r = E.norm(d.r + by);
    save(); renderSeat();
  }

  // 끌기: 사용자 지정은 책상 하나, 모둠 모드는 모둠 전체
  function point(e) {
    var svg = $('room'), p = svg.createSVGPoint();
    p.x = e.clientX; p.y = e.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  }
  function deskIndex(target) {
    var g = target.closest ? target.closest('.desk') : null;
    return g ? +g.getAttribute('data-i') : null;
  }
  function dragStart(e) {
    var editing = U.edit && (S.mode === 'custom' || S.mode === 'group');
    if (!editing) return;
    var i = deskIndex(e.target);
    if (i == null) { if (S.mode === 'custom') { U.sel = null; renderSeat(); } return; }
    var p = point(e);
    if (S.mode === 'custom') {
      var d = cfg().desks[i];
      U.sel = i;
      U.drag = e.target.classList.contains('handle') ? { kind: 'turn', i: i } : { kind: 'move', i: i, dx: p.x - d.x, dy: p.y - d.y };
    } else {
      var g = desks()[i].g, pos = cfg().pos[g];
      U.drag = { kind: 'group', g: g, sx: p.x, sy: p.y, ox: pos.x, oy: pos.y, moved: false };
    }
    try { $('room').setPointerCapture(e.pointerId); } catch (err) { /* 잡기 실패는 무시 */ }
    e.preventDefault();
    renderSeat();
  }
  function dragMove(e) {
    var dr = U.drag;
    if (!dr) return;
    var p = point(e);
    if (dr.kind === 'move') moveDesk(dr.i, p.x - dr.dx, p.y - dr.dy);
    else if (dr.kind === 'turn') {
      var d = cfg().desks[dr.i], a = Math.atan2(p.y - d.y, p.x - d.x) * 180 / Math.PI + 90;
      d.r = E.norm(U.magnet ? Math.round(a / 15) * 15 : Math.round(a));
    } else {
      var nx = Math.round((dr.ox + p.x - dr.sx) / 10) * 10, ny = Math.round((dr.oy + p.y - dr.sy) / 10) * 10;
      if (nx !== dr.ox || ny !== dr.oy) dr.moved = true;
      cfg().pos[dr.g] = { x: nx, y: ny };
    }
    renderSeat();
  }
  function moveDesk(i, x, y) {
    var ds = cfg().desks, d = ds[i];
    if (U.magnet) {
      var s = E.snap({ x: x, y: y, r: d.r }, ds.filter(function (_, k) { return k !== i; }));
      d.x = s.x; d.y = s.y; U.guides = { gx: s.gx, gy: s.gy };
    } else { d.x = Math.round(x); d.y = Math.round(y); U.guides = null; }
  }
  function dragEnd() {
    var dr = U.drag;
    if (!dr) return;
    U.drag = null; U.guides = null;
    if (dr.kind === 'group' && !dr.moved) U.selGroup = dr.g;
    if (dr.kind === 'group') renderEditBar();
    save(); renderSeat();
  }

  // ---------- 떨어뜨릴 학생 ----------
  function renderApart() {
    var box = $('apartRows');
    clear(box);
    S.apart.forEach(function (pr, k) {
      var sels = pr.map(function (no, side) {
        var sel = el('select', { 'aria-label': side ? '둘째 학생' : '첫째 학생' });
        S.roster.forEach(function (st) { var o = el('option', { value: st.no, text: full(st.no) }); if (st.no === no) o.selected = true; sel.appendChild(o); });
        sel.addEventListener('change', function () { pr[side] = +sel.value; save(); renderSeat(); });
        return sel;
      });
      var del = el('button', { type: 'button', text: '삭제' });
      del.addEventListener('click', function () { S.apart.splice(k, 1); save(); renderApart(); renderSeat(); });
      box.appendChild(el('div', { 'class': 'row' }, [sels[0], el('span', { text: '↔' }), sels[1], del]));
    });
    if (!S.apart.length) box.appendChild(el('p', { text: '아직 없습니다. 추가를 누르세요.' }));
  }
  function apartAdd() {
    if (S.roster.length < 2) return;
    S.apart.push([1, 2]);
    save(); renderApart(); renderSeat();
  }

  // ---------- 그림 저장 ----------
  var PRINT = '.board{fill:#272729}.board-text{fill:#fff;font:600 14px sans-serif}' +
    '.desk rect.top{fill:#fff;stroke:#86868b;stroke-width:1}.desk rect.chair{fill:#d2d2d7}' +
    '.desk.empty rect.top{fill:#f5f5f7;stroke:#d2d2d7}.desk.empty rect.chair{fill:#e8e8ed}' +
    '.desk text{fill:#1d1d1f;text-anchor:middle;font-family:"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",sans-serif}' +
    '.desk .no{font-size:9px;opacity:.75}.desk .name{font-size:13px;font-weight:600}.desk .big{font-size:16px;font-weight:600}' +
    '.glabel{fill:#6e6e73;font:400 15px sans-serif;text-anchor:middle}.lock{fill:#0066cc}';
  function chartSvg() {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('xmlns', NS);
    drawRoom(svg, desks(), seats(), { gnames: gnames(), where: false, pins: pins(), flip: S.flip });
    var vb = svg.getAttribute('viewBox').split(' ').map(Number), head = 44;
    svg.setAttribute('viewBox', [vb[0], vb[1] - head, vb[2], vb[3] + head].join(' '));
    svg.setAttribute('width', vb[2] * 2); svg.setAttribute('height', (vb[3] + head) * 2);
    var bg = sv('rect', { x: vb[0], y: vb[1] - head, width: vb[2], height: vb[3] + head, fill: '#ffffff' });
    svg.insertBefore(bg, svg.firstChild);
    svg.insertBefore(sv('style', null, PRINT), svg.firstChild);
    var title = (className() ? className() + ' · ' : '') + ($('recTitle').value.trim() || (new Date().getMonth() + 1) + '월 자리') + ' · ' + today();
    svg.appendChild(sv('text', { x: vb[0] + vb[2] / 2, y: vb[1] - head + 28, 'text-anchor': 'middle', fill: '#1d1d1f',
      style: 'font:600 18px "Noto Sans KR","Apple SD Gothic Neo",sans-serif' }, title));
    return { svg: svg, w: vb[2] * 2, h: (vb[3] + head) * 2, title: title };
  }
  function toPng(c) {
    return new Promise(function (ok, fail) {
      var img = new Image(), url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c.svg)], { type: 'image/svg+xml' }));
      img.onload = function () {
        var cv = document.createElement('canvas');
        cv.width = c.w; cv.height = c.h;
        cv.getContext('2d').drawImage(img, 0, 0, c.w, c.h);
        URL.revokeObjectURL(url);
        cv.toBlob(function (b) { if (b) ok(b); else fail(new Error('png')); }, 'image/png');
      };
      img.onerror = function () { URL.revokeObjectURL(url); fail(new Error('svg')); };
      img.src = url;
    });
  }
  async function exportPng() {
    var dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
    if (!dl && !window.SEAT_PAGES) { msg('seatMsg', '이 화면에서는 파일을 저장할 수 없습니다. claude.ai에서 앱을 열어 주세요.'); return; }
    var c = chartSvg();
    if (!dl) {                             // 웹 페이지 판: 브라우저 내려받기로 저장한다
      var a = document.createElement('a');
      a.href = URL.createObjectURL(await toPng(c));
      a.download = c.title.replace(/[\\/:*?"<>|·]+/g, ' ').replace(/\s+/g, ' ').trim() + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      msg('seatMsg', '자리표 그림을 내려받았습니다.');
      return;
    }
    try {
      var blob = await toPng(c);
      await dl.save({ filename: c.title.replace(/[\\/:*?"<>|·]+/g, ' ').replace(/\s+/g, ' ').trim() + '.png', data: blob });
      msg('seatMsg', '자리표 그림을 저장했습니다.');
    } catch (e) {
      msg('seatMsg', e && e.code === 'declined' ? '저장을 취소했습니다.' : '그림을 저장하지 못했습니다. 잠시 뒤 다시 눌러 주세요.');
    }
  }

  // ---------- 전체화면 ----------
  // 화면 가득 채우기는 브라우저 전체화면을 먼저 청하고, 거절돼도 페이지 안에서 그림만 크게 보여 준다
  function setFull(on) {
    document.body.classList.toggle('full', on);
    $('btnFullClose').hidden = !on;
    if (on) {
      var el0 = document.documentElement;
      try { var p = el0.requestFullscreen && el0.requestFullscreen(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* 거절은 무시 */ }
      $('btnFullClose').focus();
    } else if (document.fullscreenElement && document.exitFullscreen) {
      try { var q = document.exitFullscreen(); if (q && q.catch) q.catch(function () {}); } catch (e) { /* 무시 */ }
    }
    renderSeat();
  }

  // ---------- 비밀 고정 ----------
  function renderSecret() {
    $('secret').hidden = !U.secretOpen;
    if (!U.secretOpen) return;
    var box = $('secretRows'), s = secret(), n = desks().length;
    clear(box);
    Object.keys(s).forEach(function (no) {
      var who = el('select', { 'aria-label': '학생' }), where = el('select', { 'aria-label': '책상 번호' });
      S.roster.forEach(function (st) { var o = el('option', { value: st.no, text: full(st.no) }); if (st.no === +no) o.selected = true; who.appendChild(o); });
      for (var i = 0; i < n; i++) { var o = el('option', { value: i, text: (i + 1) + '번 책상' }); if (i === s[no]) o.selected = true; where.appendChild(o); }
      who.addEventListener('change', function () { var idx = s[no]; delete s[no]; s[who.value] = idx; save(); renderSecret(); });
      where.addEventListener('change', function () { s[no] = +where.value; save(); });
      var del = el('button', { type: 'button', text: '삭제' });
      del.addEventListener('click', function () { delete s[no]; save(); renderSecret(); });
      box.appendChild(el('div', { 'class': 'row' }, [who, where, del]));
    });
    if (!Object.keys(s).length) box.appendChild(el('p', { text: '아직 없습니다. 추가를 누르세요.' }));
  }
  function secretAdd() {
    var s = secret(), free = nos().filter(function (no) { return !(no in s); })[0];
    if (free == null || !desks().length) return;
    s[free] = 0;
    save(); renderSecret();
  }
  function toggleSecret(open) { U.secretOpen = open; renderSecret(); renderSeat(); }

  // ---------- 명단 ----------
  function openRoster() {
    var named = S.roster.some(function (s) { return s.name; });
    var sexed = S.roster.some(function (s) { return s.sex; });
    $('rosterText').value = S.example ? '' : named || sexed ? S.roster.map(function (s) {
      return (s.name || s.no + '번') + (s.sex ? ' ' + (s.sex === 'm' ? '남' : '여') : '');
    }).join('\n') : String(S.roster.length);
    msg('rosterMsg', '');
    $('rosterDlg').hidden = false;
    $('rosterText').focus();
  }
  function saveRoster() {
    var list = E.parseRoster($('rosterText').value);
    if (!list.length) { msg('rosterMsg', '이름을 한 줄에 하나씩 넣거나 학생 수를 숫자로 적으세요.'); return; }
    $('rosterDlg').hidden = true;
    setRoster(list);
    msg('seatMsg', '명단 ' + list.length + '명을 저장했습니다.');
  }
  function setRoster(list) {
    var before = S.roster.length;
    S.roster = list; S.example = false;
    S.apart = S.apart.filter(function (pr) { return pr[0] <= list.length && pr[1] <= list.length && pr[0] !== pr[1]; });
    Object.keys(S.seats).forEach(function (m) {
      S.seats[m] = S.seats[m].map(function (no) { return no != null && no <= list.length ? no : null; });
      for (var no = before + 1; no <= list.length; no++) {     // 새 학생은 앞쪽 빈자리에 앉힌다
        var at = S.seats[m].indexOf(null);
        if (at >= 0) S.seats[m][at] = no;
      }
    });
    U.left = null; U.picked = []; U.order = null; U.groups = null;
    save(); renderAll();
  }
  // 학생 수 드롭다운: 줄이면 뒤 번호부터 빼고, 늘리면 이름 없는 번호를 더한다
  function setCount(n) {
    var list = S.example ? [] : S.roster.slice(0, n);
    for (var no = list.length + 1; no <= n; no++) list.push({ no: no, name: '' });
    var cut = S.example ? 0 : S.roster.length - n;
    setRoster(list);
    msg('seatMsg', '학생 수를 ' + n + '명으로 바꿨습니다.' + (cut > 0 ? ' 뒤 번호 ' + cut + '명을 명단에서 뺐습니다.' : ''));
  }

  // ---------- 모둠 탭 ----------
  function drawGroups() {
    var n = +$('groupCount').value;
    U.groups = E.splitGroups(nos(), n);
    renderGroups();
  }
  function renderGroups() {
    var box = $('groupOut');
    clear(box);
    (U.groups || []).forEach(function (g, i) {
      box.appendChild(el('div', { 'class': 'card' }, [
        el('h3', { text: (i + 1) + '모둠 · ' + g.length + '명' }),
        el('ul', null, g.map(function (no) { return el('li', { text: full(no) }); }))
      ]));
    });
    if (U.groups) msg('groupMsg', S.roster.length + '명을 ' + U.groups.length + '모둠으로 나눴습니다.');
  }

  // ---------- 발표 탭 ----------
  var spin = null;
  function pickOne() {
    if (spin) return;
    if (!U.left || !U.left.length) { U.left = nos(); U.picked = []; }
    var k = Math.floor(Math.random() * U.left.length), no = U.left.splice(k, 1)[0], big = $('pickBig');
    function done() { spin = null; U.picked.push(no); big.textContent = full(no); renderPick(); }
    var calm = !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.__noSpin;
    if (calm) { done(); return; }
    var ticks = 0, all = nos();
    spin = setInterval(function () {
      big.textContent = nameOf(all[Math.floor(Math.random() * all.length)]);
      if (++ticks >= 12) { clearInterval(spin); done(); }
    }, 70);
  }
  function renderPick() {
    var left = U.left ? U.left.length : S.roster.length;
    msg('pickLeft', '남은 학생 ' + left + '명' + (left === 0 ? ' · 다시 누르면 처음부터 뽑습니다' : ''));
    var out = $('pickedOut');
    clear(out);
    U.picked.forEach(function (no, i) { out.appendChild(el('span', { 'class': 'chip', text: (i + 1) + '. ' + full(no) })); });
    var ol = $('orderOut');
    clear(ol);
    (U.order || []).forEach(function (no, i) { ol.appendChild(el('li', null, [el('b', { text: i + 1 }), document.createTextNode(full(no))])); });
    if (!U.picked.length && !spin) $('pickBig').textContent = '?';
  }

  // ---------- 기록 탭 ----------
  function modeName(m) { for (var i = 0; i < MODES.length; i++) if (MODES[i][0] === m) return MODES[i][1]; return m; }
  function renderLog() {
    var list = $('recList'), rec = null;
    clear(list);
    R.forEach(function (r) {
      if (r.id === U.rec) rec = r;
      var b = el('button', { type: 'button', 'aria-pressed': r.id === U.rec, text: r.title }, []);
      b.appendChild(el('small', { text: r.date + ' · ' + modeName(r.mode) }));
      b.addEventListener('click', function () { U.rec = r.id; disarm($('btnRestore')); disarm($('btnRecDel')); renderLog(); });
      list.appendChild(b);
    });
    msg('logMsg', R.length ? '기록 ' + R.length + '개. 기록을 누르면 그때의 자리를 보여 줍니다.' : '아직 기록이 없습니다. 자리 탭에서 "기록 남기기"를 누르세요.');
    $('recActions').hidden = $('recStage').hidden = !rec;
    if (rec) drawRoom($('recRoom'), rec.desks, rec.seats, { gnames: rec.gnames, flip: S.flip });

    var sel = $('trackNo');
    clear(sel);
    S.roster.forEach(function (s) { var o = el('option', { value: s.no, text: full(s.no) }); if (s.no === U.trackNo) o.selected = true; sel.appendChild(o); });
    var no = U.trackNo || 1, tr = E.track(R, no), table = $('trackTable'), sum = $('trackSum');
    clear(table); clear(sum);
    var seen = {};
    Object.keys(tr.pairCount).concat(Object.keys(tr.groupCount)).forEach(function (k) { seen[k] = true; });
    Object.keys(seen).sort(function (a, b) {
      return (tr.pairCount[b] || 0) * 10 + (tr.groupCount[b] || 0) - (tr.pairCount[a] || 0) * 10 - (tr.groupCount[a] || 0);
    }).forEach(function (k) {
      var parts = [];
      if (tr.pairCount[k]) parts.push('짝 ' + tr.pairCount[k]);
      if (tr.groupCount[k]) parts.push('모둠 ' + tr.groupCount[k]);
      sum.appendChild(el('span', { 'class': 'chip', text: nameOf(+k) + ' · ' + parts.join(', ') }));
    });
    if (!tr.rows.length) { table.appendChild(el('caption', { text: '이 학생이 들어 있는 기록이 없습니다.' })); return; }
    table.appendChild(el('tr', null, ['날짜', '기록', '짝', '같은 모둠'].map(function (h) { return el('th', { text: h }); })));
    tr.rows.forEach(function (row) {
      table.appendChild(el('tr', null, [
        el('td', { text: row.date }), el('td', { text: row.title }),
        el('td', { text: row.partners.map(nameOf).join(', ') || '없음' }), el('td', { text: row.mates.map(nameOf).join(', ') || '없음' })
      ]));
    });
  }
  function currentRec() { return R.filter(function (r) { return r.id === U.rec; })[0]; }
  function restore() {
    var rec = currentRec();
    if (!rec) return;
    S.mode = rec.mode;
    // 책상 순서는 바뀔 수 있으므로(U자·시험 순서 변경) 번호가 아니라 위치로 기록의 책상을 찾는다
    var ds = desks(), map = null;
    if (rec.mode !== 'custom' && ds.length === rec.desks.length) {
      map = ds.map(function (d) {
        for (var j = 0; j < rec.desks.length; j++) if (Math.abs(rec.desks[j].x - d.x) < 1 && Math.abs(rec.desks[j].y - d.y) < 1) return j;
        return -1;
      });
      if (map.indexOf(-1) >= 0) map = null;
    }
    if (!map) {                // 지금 설정과 책상 모양이 다르면 기록의 배치 그대로 사용자 지정으로 연다
      S.mode = 'custom';
      S.cfg.custom.desks = rec.desks.map(function (d) { return { x: d.x, y: d.y, r: d.r }; });
      S.pins.custom = {}; S.secret.custom = {};
    }
    S.seats[S.mode] = map ? map.map(function (j) { return rec.seats[j]; }) : rec.seats.slice();
    setMode(S.mode);
    msg('seatMsg', '"' + rec.title + '" 기록의 자리로 되돌렸습니다.');
    showTab('seat');
  }
  function removeRec() {
    var rec = currentRec();
    if (!rec) return;
    R = R.filter(function (r) { return r !== rec; });
    U.rec = null;
    saveRecords(rec, true);
    syncSheet();
    renderLog();
  }

  // ---------- 탭과 시작 ----------
  function showTab(t) {
    U.tab = t;
    ['seat', 'group', 'pick', 'log'].forEach(function (k) { $('tab-' + k).hidden = k !== t; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) { b.setAttribute('aria-selected', b.getAttribute('data-tab') === t); });
    if (t === 'log') renderLog();
    if (t === 'pick') renderPick();
    if (t === 'seat') renderSeat();
  }
  function renderAll() {
    renderParams(); renderEditBar(); renderSecret(); renderSeat(); renderGroups(); renderPick();
    if (U.tab === 'log') renderLog();
  }

  function init() {
    MODES.forEach(function (m) {
      var b = el('button', { type: 'button', 'data-mode': m[0], text: m[1] });
      b.addEventListener('click', function () { setMode(m[0]); });
      $('modes').appendChild(b);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tab]'), function (b) {
      b.addEventListener('click', function () { showTab(b.getAttribute('data-tab')); });
    });
    fillNumbers($('rosterCount'), 1, 40, S.roster.length);
    fillNumbers($('groupCount'), 1, 12, 6);
    $('rosterCount').addEventListener('change', function () { setCount(+$('rosterCount').value); });
    $('recTitle').placeholder = (new Date().getMonth() + 1) + '월 자리';
    $('btnOrderSeat').addEventListener('click', seatByNumber);
    $('btnShuffle').addEventListener('click', shuffleWithCount);
    $('avoid').addEventListener('change', function () { S.avoid = $('avoid').checked; save(); });
    $('btnPin').addEventListener('click', function () { U.pin = !U.pin; U.sel = null; msg('seatMsg', U.pin ? '고정할 학생의 책상을 누르세요. 다시 누르면 풀립니다.' : ''); renderSeat(); });
    $('btnEdit').addEventListener('click', function () { U.edit = !U.edit; U.sel = null; U.selGroup = null; U.pin = false; renderEditBar(); renderSeat(); });
    $('btnToCustom').addEventListener('click', function () {
      if (S.cfg.custom.desks.length) twice($('btnToCustom'), '사용자 지정 배치를 덮어씁니다. 한 번 더 누르세요', toCustom); else toCustom();
    });
    $('btnRecord').addEventListener('click', record);
    $('flip').addEventListener('change', function () { S.flip = $('flip').checked; save(); renderSeat(); });
    $('mix').addEventListener('change', function () {
      S.mix = $('mix').checked; save();
      if (S.mix && !S.roster.some(function (st) { return st.sex; })) msg('seatMsg', '명단에서 이름 뒤에 남 또는 여를 적어야 남녀 짝을 맞춥니다.');
    });
    $('btnApart').addEventListener('click', function () { renderApart(); $('apartDlg').hidden = false; });
    $('btnApartAdd').addEventListener('click', apartAdd);
    $('btnApartClose').addEventListener('click', function () { $('apartDlg').hidden = true; });
    $('btnPng').addEventListener('click', exportPng);
    $('btnSheet').addEventListener('click', function () { syncSheet(); });
    $('btnSheetLoad').addEventListener('click', function () { twice($('btnSheetLoad'), '한 번 더 누르면 앱 기록을 시트대로 바꿈', loadSheet); });
    $('sheetLink').href = 'https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/edit';
    if (window.SEAT_PAGES) $('sheetLink').parentNode.hidden = true;   // 웹 페이지 판에는 구글 시트 연동이 없다
    $('btnFull').addEventListener('click', function () { setFull(true); });
    $('btnFullClose').addEventListener('click', function () { setFull(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('full')) setFull(false); });
    document.addEventListener('fullscreenchange', function () {
      if (!document.fullscreenElement && document.body.classList.contains('full')) setFull(false);
    });
    $('classPick').addEventListener('change', function () { switchClass($('classPick').value); });
    $('btnClass').addEventListener('click', function () { renderClasses(); msg('classMsg', ''); disarm($('btnClassDel')); $('classDlg').hidden = false; });
    $('btnClassAdd').addEventListener('click', addClass);
    $('btnClassRename').addEventListener('click', renameClass);
    $('btnClassDel').addEventListener('click', function () { twice($('btnClassDel'), '자리·기록이 모두 지워집니다. 한 번 더 누르세요', deleteClass); });
    $('btnClassClose').addEventListener('click', function () { $('classDlg').hidden = true; });
    var room = $('room');
    room.addEventListener('pointerdown', dragStart);
    room.addEventListener('pointermove', dragMove);
    room.addEventListener('pointerup', dragEnd);
    room.addEventListener('pointercancel', dragEnd);
    room.addEventListener('click', function (e) {
      var i = deskIndex(e.target);
      if (i != null && !(U.edit && (S.mode === 'custom' || S.mode === 'group'))) clickDesk(i);
    });
    room.addEventListener('keydown', function (e) {
      var i = deskIndex(e.target);
      if (i == null || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      if (U.edit && S.mode === 'custom') { U.sel = i; renderSeat(); } else if (!U.edit) clickDesk(i);
    });
    $('btnRoster').addEventListener('click', openRoster);
    $('btnRosterSave').addEventListener('click', saveRoster);
    $('btnRosterClose').addEventListener('click', function () { $('rosterDlg').hidden = true; });
    $('btnGroups').addEventListener('click', drawGroups);
    $('btnPick').addEventListener('click', pickOne);
    $('btnOrder').addEventListener('click', function () { U.order = E.shuffled(nos(), Math.random); renderPick(); });
    $('btnPickReset').addEventListener('click', function () { U.left = null; U.picked = []; U.order = null; renderPick(); });
    $('trackNo').addEventListener('change', function () { U.trackNo = +$('trackNo').value; renderLog(); });
    $('btnRestore').addEventListener('click', function () { twice($('btnRestore'), '지금 자리를 덮어씁니다. 한 번 더 누르세요', restore); });
    $('btnRecDel').addEventListener('click', function () { twice($('btnRecDel'), '한 번 더 누르면 지움', removeRec); });
    $('btnSecretAdd').addEventListener('click', secretAdd);
    $('btnSecretClose').addEventListener('click', function () { toggleSecret(false); });
    var taps = [];                     // 제목을 빠르게 세 번 누르면 비밀 고정 창
    $('title').addEventListener('click', function () {
      var now = Date.now();
      taps = taps.filter(function (t) { return now - t < 800; });
      taps.push(now);
      if (taps.length >= 3) { taps = []; toggleSecret(!U.secretOpen); }
    });
    renderClasses(); renderAll();
    return load();
  }

  window.APP = {
    get S() { return S; }, get R() { return R; }, U: U, store: store,
    get C() { return C; }, chartSvg: chartSvg, switchClass: switchClass,
    setFull: setFull, syncSheet: syncSheet, loadSheet: loadSheet, sheetRows: sheetRows, renderAll: renderAll, showTab: showTab, setMode: setMode, clickDesk: clickDesk, moveDesk: moveDesk, toggleSecret: toggleSecret,
    ready: null
  };
  window.APP.ready = init();
})();
