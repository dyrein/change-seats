// 자리 바꾸기: 화면과 무관한 계산 (배치 생성, 섞기, 짝·모둠, 자석)
(function (root) {
  'use strict';
  var W = 60, H = 40;                 // 책상 가로, 세로
  var ROOM = { w: 960, h: 640 };      // 교실 좌표. 칠판은 위쪽
  var TOP = 110;                      // 첫 줄 책상의 가운데 y

  function rad(r) { return r * Math.PI / 180; }
  function norm(r) { return ((r % 360) + 360) % 360; }

  // 명단 글 → [{no, name}]. 숫자 하나만 있으면 그 수만큼 번호만 만든다.
  function parseRoster(text) {
    var lines = String(text || '').split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (lines.length === 1 && /^\d{1,2}$/.test(lines[0])) {
      var n = Math.min(+lines[0], 40), out = [];
      for (var i = 1; i <= n; i++) out.push({ no: i, name: '' });
      return out;
    }
    return lines.slice(0, 40).map(function (s, i) {
      var t = s.replace(/^\d+\s*[.)번]?\s*/, ''), sex = null, m = t.match(/[\s(]+(남|여)\)?$/);
      if (m) { sex = m[1] === '남' ? 'm' : 'f'; t = t.slice(0, m.index); }
      var st = { no: i + 1, name: t.trim().slice(0, 10) };
      if (sex) st.sex = sex;
      return st;
    });
  }

  function genBasic(c, n) {
    var S = c.sections, C = c.cols, R = Math.max(1, Math.ceil(n / (S * C))), gap = 4, aisle = 44, pitchY = H + 34;
    var total = S * C * W + S * (C - 1) * gap + (S - 1) * aisle;
    var x0 = ROOM.w / 2 - total / 2 + W / 2, desks = [];
    for (var r = 0; r < R; r++) for (var s = 0; s < S; s++) for (var k = 0; k < C; k++) {
      desks.push({
        x: x0 + s * (C * W + (C - 1) * gap + aisle) + k * (W + gap), y: TOP + r * pitchY, r: 0,
        p: C > 1 ? 'b' + r + '-' + s : null, g: null
      });
    }
    return desks;
  }

  function groupSizes(n, count) {
    var sizes = [];
    for (var i = 0; i < count; i++) sizes.push(Math.floor(n / count) + (i < n % count ? 1 : 0));
    return sizes;
  }

  function defaultGroupPos(count) {
    var rows = count <= 3 ? 1 : count <= 8 ? 2 : 3, cols = Math.ceil(count / rows), pos = [];
    for (var i = 0; i < count; i++) {
      var r = Math.floor(i / cols), c = i % cols;
      pos.push({ x: ROOM.w / 2 + (c - (cols - 1) / 2) * 200, y: 170 + r * 210 });
    }
    return pos;
  }

  // 모둠: 두 줄이 마주 보고, 홀수의 마지막 한 명은 모둠 뒤쪽 끝에서 앞을 본다.
  function genGroup(c, n) {
    var sizes = groupSizes(n, c.count), desks = [], step = W + 2;
    sizes.forEach(function (s, gi) {
      var pos = c.pos[gi], rows = Math.floor(s / 2), odd = s % 2;
      var height = rows * step + (odd ? H + 2 : 0), top = pos.y - height / 2;
      for (var r = 0; r < rows; r++) {
        var y = top + r * step + step / 2;
        desks.push({ x: pos.x - H / 2 - 1, y: y, r: 90, p: 'g' + gi + '-' + r, g: gi });
        desks.push({ x: pos.x + H / 2 + 1, y: y, r: 270, p: 'g' + gi + '-' + r, g: gi });
      }
      if (odd) desks.push({ x: pos.x, y: top + rows * step + H / 2 + 1, r: 0, p: null, g: gi });
    });
    return desks;
  }

  function genExam(c, n) {
    var px = 110, py = 80, desks = [], rows = Math.max(1, Math.ceil(n / c.cols));
    var x0 = ROOM.w / 2 - (c.cols - 1) * px / 2;
    for (var k = 0; k < c.cols; k++) for (var r = 0; r < rows; r++) {   // 왼쪽 열부터 앞에서 뒤로 번호를 매긴다
      desks.push({ x: x0 + k * px, y: TOP + r * py, r: 0, p: null, g: null });
    }
    return desks;
  }

  // U자 두 줄: 안쪽 U를 먼저, 같은 수의 바깥 U를 한 칸 바깥에 나란히 놓는다(모서리는 비운다).
  // 한 겹은 왼쪽 줄(앞→뒤), 뒷줄(왼→오), 오른쪽 줄(뒤→앞) 차례
  function genU(c) {
    var step = W + 4, A = c.side, B = c.back, desks = [], top = TOP - H / 2;
    var backW = B * step - 4, left = ROOM.w / 2 - backW / 2, yb = top + A * step + H / 2;
    var backs = [];                    // 옆줄(안쪽 왼·오른, 바깥 왼·오른, 앞에서 뒤로)을 먼저, 뒷줄을 나중에 채운다
    [0, step].forEach(function (out) {
      var i;
      for (i = 0; i < A; i++) desks.push({ x: left - 4 - H / 2 - out, y: top + i * step + W / 2, r: 90, p: null, g: null });
      for (i = 0; i < A; i++) desks.push({ x: left + backW + 4 + H / 2 + out, y: top + i * step + W / 2, r: 270, p: null, g: null });
      for (i = 0; i < B; i++) backs.push({ x: left + i * step + W / 2, y: yb + out, r: 0, p: null, g: null });
    });
    return desks.concat(backs);
  }

  function half(d) {
    var a = rad(d.r), c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    return { w: (W * c + H * s) / 2, h: (W * s + H * c) / 2 };
  }

  // 사용자 지정: 붙어 있는 책상에서 짝(p)과 모둠(g)을 찾는다.
  function relations(list) {
    var desks = list.map(function (d) { return { x: d.x, y: d.y, r: norm(d.r), p: null, g: null }; });
    var n = desks.length, i, j, tol = 10;
    for (i = 0; i < n; i++) {
      if (desks[i].p) continue;
      for (j = i + 1; j < n; j++) {
        if (desks[j].p) continue;
        var a = desks[i], b = desks[j], t = rad(a.r), dx = b.x - a.x, dy = b.y - a.y;
        var side = dx * Math.cos(t) + dy * Math.sin(t), front = dx * Math.sin(t) - dy * Math.cos(t);
        var diff = norm(b.r - a.r);
        var beside = (diff < 1 || diff > 359) && Math.abs(front) <= tol && Math.abs(Math.abs(side) - W) <= tol;
        var facing = Math.abs(diff - 180) < 1 && Math.abs(side) <= tol && Math.abs(front - H) <= tol;
        if (beside || facing) { a.p = b.p = 'c' + i; break; }
      }
    }
    var parent = desks.map(function (_, k) { return k; });
    function find(k) { while (parent[k] !== k) k = parent[k] = parent[parent[k]]; return k; }
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
      var hi = half(desks[i]), hj = half(desks[j]);
      if (Math.abs(desks[i].x - desks[j].x) - hi.w - hj.w <= 12 &&
          Math.abs(desks[i].y - desks[j].y) - hi.h - hj.h <= 12) parent[find(i)] = find(j);
    }
    var size = {}, ids = {}, next = 0;
    for (i = 0; i < n; i++) size[find(i)] = (size[find(i)] || 0) + 1;
    for (i = 0; i < n; i++) {
      var f = find(i);
      if (size[f] >= 3) { if (!(f in ids)) ids[f] = next++; desks[i].g = ids[f]; }
    }
    return desks;
  }

  function buildDesks(mode, cfg, n) {
    if (mode === 'basic') return genBasic(cfg, n);
    if (mode === 'group') return genGroup(cfg, n);
    if (mode === 'exam') return genExam(cfg, n);
    if (mode === 'u') return genU(cfg);
    return relations(cfg.desks);
  }

  function shuffled(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // key(p 또는 g)가 같은 책상에 앉은 학생 묶음
  function bundles(desks, seats, key) {
    var m = {}, out = [];
    desks.forEach(function (d, i) {
      if (d[key] === null || d[key] === undefined || seats[i] == null) return;
      (m[d[key]] = m[d[key]] || []).push(seats[i]);
    });
    Object.keys(m).forEach(function (k) { if (m[k].length > 1) out.push(m[k]); });
    return out;
  }
  function eachPair(list, fn) {
    for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
      fn(Math.min(list[i], list[j]) + '-' + Math.max(list[i], list[j]));
    }
  }

  // 기록 → {pair: {"a-b": 횟수}, group: {...}}
  function history(records) {
    var h = { pair: {}, group: {} };
    records.forEach(function (rec) {
      bundles(rec.desks, rec.seats, 'p').forEach(function (b) { eachPair(b, function (k) { h.pair[k] = (h.pair[k] || 0) + 1; }); });
      bundles(rec.desks, rec.seats, 'g').forEach(function (b) { eachPair(b, function (k) { h.group[k] = (h.group[k] || 0) + 1; }); });
    });
    return h;
  }

  function score(desks, seats, h) {
    var s = 0;
    bundles(desks, seats, 'p').forEach(function (b) { eachPair(b, function (k) { s += 3 * (h.pair[k] || 0); }); });
    bundles(desks, seats, 'g').forEach(function (b) { eachPair(b, function (k) { s += (h.group[k] || 0); }); });
    return s;
  }

  // 조건 어김 수. rules: {sex: {번호: 'm'|'f'}, mix: 짝은 남녀로, apart: [[a, b], ...] 떨어뜨릴 학생}
  function violations(desks, seats, rules) {
    var out = { mix: 0, apart: 0 };
    if (!rules) return out;
    var sex = rules.sex || {};
    if (rules.mix) bundles(desks, seats, 'p').forEach(function (b) {
      if (b.length === 2 && sex[b[0]] && sex[b[0]] === sex[b[1]]) out.mix++;
    });
    if (rules.apart && rules.apart.length) {
      var at = {};
      seats.forEach(function (no, i) { if (no != null) at[no] = i; });
      rules.apart.forEach(function (pr) {
        var i = at[pr[0]], j = at[pr[1]];
        if (i == null || j == null) return;
        var a = desks[i], b = desks[j];
        var near = Math.hypot(a.x - b.x, a.y - b.y) < 80;
        var same = (a.p != null && a.p === b.p) || (a.g != null && a.g === b.g);
        if (near || same) out.apart++;
      });
    }
    return out;
  }

  // 섞기. opt: pins {책상: 번호}, secret {번호: 책상}, records, avoid, rng
  function shuffleSeats(desks, nos, opt) {
    opt = opt || {};
    var rng = opt.rng || Math.random, fixed = {}, used = {}, k;
    function fix(idx, no) {
      idx = +idx; no = +no;
      if (idx >= 0 && idx < desks.length && nos.indexOf(no) >= 0 && !(idx in fixed) && !used[no]) { fixed[idx] = no; used[no] = true; }
    }
    for (k in (opt.pins || {})) fix(k, opt.pins[k]);
    for (k in (opt.secret || {})) fix(opt.secret[k], k);
    var rest = nos.filter(function (no) { return !used[no]; });
    var free = [];
    for (var i = 0; i < desks.length; i++) if (!(i in fixed)) free.push(i);
    var rules = opt.rules, ruled = rules && (rules.mix || (rules.apart && rules.apart.length));
    var h = opt.avoid ? history(opt.records || []) : null, tries = h || ruled ? 300 : 1, best = null, bestScore = Infinity;
    function total(seats) {
      var sc = h ? score(desks, seats, h) : 0;
      if (ruled) { var v = violations(desks, seats, rules); sc += 100 * (v.mix + v.apart); }
      return sc;
    }
    for (var t = 0; t < tries && bestScore > 0; t++) {
      var order = shuffled(rest, rng), seats = desks.map(function () { return null; });
      for (k in fixed) seats[k] = fixed[k];
      free.forEach(function (idx, j) { if (j < order.length) seats[idx] = order[j]; });
      var sc = total(seats);
      if (sc < bestScore) { bestScore = sc; best = { seats: seats, unseated: order.slice(free.length) }; }
    }
    // 그래도 겹치면 고정 안 된 두 자리를 바꿔 가며 줄인다 (빈자리는 앞에서부터 채운 그대로 둔다)
    var filled = free.filter(function (idx) { return best.seats[idx] != null; });
    for (t = 0; t < 4000 && bestScore > 0 && filled.length > 1; t++) {
      var a = filled[Math.floor(rng() * filled.length)], b = filled[Math.floor(rng() * filled.length)];
      if (a === b) continue;
      var st = best.seats, tmp = st[a]; st[a] = st[b]; st[b] = tmp;
      var ns = total(st);
      if (ns <= bestScore) bestScore = ns; else { st[b] = st[a]; st[a] = tmp; }
    }
    best.repeats = h ? bundles(desks, best.seats, 'p').reduce(function (acc, b) {
      eachPair(b, function (key) { if (h.pair[key]) acc++; }); return acc;
    }, 0) : 0;
    best.broken = violations(desks, best.seats, ruled ? rules : null);
    return best;
  }

  // 한 학생의 기록별 짝·모둠원과 누적 횟수
  function track(records, no) {
    var rows = [], pairCount = {}, groupCount = {};
    records.forEach(function (rec) {
      var idx = rec.seats.indexOf(no);
      if (idx < 0) return;
      var d = rec.desks[idx], partners = [], mates = [];
      rec.desks.forEach(function (o, i) {
        var other = rec.seats[i];
        if (i === idx || other == null) return;
        if (d.p != null && o.p === d.p) { partners.push(other); pairCount[other] = (pairCount[other] || 0) + 1; }
        if (d.g != null && o.g === d.g) { mates.push(other); groupCount[other] = (groupCount[other] || 0) + 1; }
      });
      rows.push({ id: rec.id, date: rec.date, title: rec.title, partners: partners, mates: mates });
    });
    return { rows: rows, pairCount: pairCount, groupCount: groupCount };
  }

  // 자석: 다른 책상의 가장자리·가운데 선에 붙이고, 없으면 격자(10)에 맞춘다.
  function snap(d, others, thr) {
    thr = thr || 8;
    var me = half(d), out = { x: Math.round(d.x / 10) * 10, y: Math.round(d.y / 10) * 10, gx: null, gy: null };
    var bx = thr + 0.01, by = thr + 0.01;
    others.forEach(function (o) {
      var h = half(o);
      if (Math.abs(o.y - d.y) < 200) {
        [[o.x - h.w - me.w, o.x - h.w], [o.x + h.w + me.w, o.x + h.w], [o.x - h.w + me.w, o.x - h.w], [o.x + h.w - me.w, o.x + h.w], [o.x, o.x]]
          .forEach(function (c) { var dist = Math.abs(c[0] - d.x); if (dist < bx) { bx = dist; out.x = c[0]; out.gx = c[1]; } });
      }
      if (Math.abs(o.x - d.x) < 200) {
        [[o.y - h.h - me.h, o.y - h.h], [o.y + h.h + me.h, o.y + h.h], [o.y - h.h + me.h, o.y - h.h], [o.y + h.h - me.h, o.y + h.h], [o.y, o.y]]
          .forEach(function (c) { var dist = Math.abs(c[0] - d.y); if (dist < by) { by = dist; out.y = c[0]; out.gy = c[1]; } });
      }
    });
    return out;
  }

  function splitGroups(nos, count, rng) {
    var order = shuffled(nos, rng || Math.random), out = [], at = 0;
    groupSizes(order.length, count).forEach(function (s) { out.push(order.slice(at, at + s)); at += s; });
    return out;
  }

  var XS = [['왼쪽', 180], ['가운데', 480], ['오른쪽', 780]], YS = [['앞', 190], ['중간', 365], ['뒤', 540]];
  function posLabel(x, y) {
    return XS[x < 320 ? 0 : x < 640 ? 1 : 2][0] + ' ' + YS[y < 273 ? 0 : y < 457 ? 1 : 2][0];
  }
  function anchors() {
    var out = [];
    YS.forEach(function (y) { XS.forEach(function (x) { out.push({ label: x[0] + ' ' + y[0], x: x[1], y: y[1] }); }); });
    return out;
  }

  var api = {
    W: W, H: H, ROOM: ROOM, parseRoster: parseRoster, buildDesks: buildDesks, defaultGroupPos: defaultGroupPos,
    groupSizes: groupSizes, relations: relations, half: half, shuffled: shuffled, shuffleSeats: shuffleSeats,
    bundles: bundles, history: history, violations: violations, track: track, snap: snap, splitGroups: splitGroups,
    posLabel: posLabel, anchors: anchors, norm: norm
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ENGINE = api;
})(this);
