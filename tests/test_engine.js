// node tests/test_engine.js
const assert = require('assert');
const E = require('../engine.js');

function rng(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const nos = n => Array.from({ length: n }, (_, i) => i + 1);
let n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }

t('명단: 줄마다 이름, 앞 번호는 뗀다', () => {
  const r = E.parseRoster('1. 가람\n2 나래\n\n다솜');
  assert.deepStrictEqual(r, [{ no: 1, name: '가람' }, { no: 2, name: '나래' }, { no: 3, name: '다솜' }]);
});
t('명단: 숫자 하나면 번호만', () => {
  assert.strictEqual(E.parseRoster('26').length, 26);
});
t('기본: 분단×열×행, 같은 분단 같은 줄이 짝', () => {
  const d = E.buildDesks('basic', { sections: 3, cols: 2 }, 24);
  assert.strictEqual(d.length, 24);
  assert.strictEqual(E.buildDesks('basic', { sections: 3, cols: 2 }, 25).length, 30, '행은 학생 수에 맞춰 늘어난다');
  assert.strictEqual(d[0].p, d[1].p);
  assert.notStrictEqual(d[1].p, d[2].p);
  assert.ok(d[2].x - d[1].x > d[1].x - d[0].x, '분단 사이 통로');
  assert.ok(d[6].y > d[0].y, '앞줄부터');
});
t('모둠: 인원을 고르게 나누고 마주 본다', () => {
  const cfg = { count: 6, pos: E.defaultGroupPos(6) };
  const d = E.buildDesks('group', cfg, 26);
  assert.strictEqual(d.length, 26);
  assert.deepStrictEqual(E.groupSizes(26, 6), [5, 5, 4, 4, 4, 4]);
  assert.deepStrictEqual([d[0].r, d[1].r], [90, 270]);
  assert.strictEqual(d[0].p, d[1].p);
  assert.strictEqual(d[4].r, 0); assert.strictEqual(d[4].p, null); assert.strictEqual(d[4].g, 0);
});
t('시험: 짝 없음, U자: 두 줄', () => {
  assert.ok(E.buildDesks('exam', { cols: 5 }, 25).every(d => d.p === null));
  const ex = E.buildDesks('exam', { cols: 5 }, 26);
  assert.strictEqual(ex.length, 30, '행은 학생 수에 맞춰 늘어난다');
  assert.ok(ex[1].y > ex[0].y && ex[1].x === ex[0].x && ex[6].x > ex[0].x && ex[6].y === ex[0].y, '왼쪽 열부터 앞에서 뒤로');
  const u = E.buildDesks('u', { side: 3, back: 6 }, 24);
  assert.strictEqual(u.length, 24, '안쪽 12 + 바깥 12');
  assert.deepStrictEqual(u.map(d => d.r), [90, 90, 90, 270, 270, 270, 90, 90, 90, 270, 270, 270, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], '옆줄(안쪽, 바깥) 먼저, 뒷줄 나중');
  assert.ok(u[0].y < u[1].y && u[3].y === u[0].y, '옆줄은 앞에서 뒤로');
  assert.ok(u[6].x < u[0].x && u[9].x > u[3].x, '바깥 옆줄이 더 바깥');
  assert.strictEqual(u[6].y, u[0].y, '바깥 옆줄은 안쪽과 나란히');
  assert.ok(u[18].y > u[12].y, '바깥 뒷줄이 더 뒤');
  assert.strictEqual(u[18].x, u[12].x, '바깥 뒷줄은 안쪽과 같은 수, 같은 자리');
  for (let i = 0; i < u.length; i++) for (let j = i + 1; j < u.length; j++) {
    const a = E.half(u[i]), b = E.half(u[j]);
    assert.ok(Math.abs(u[i].x - u[j].x) >= a.w + b.w || Math.abs(u[i].y - u[j].y) >= a.h + b.h, '책상이 겹치지 않는다');
  }
});
t('사용자 지정: 붙은 책상에서 짝과 모둠을 찾는다', () => {
  const d = E.relations([
    { x: 100, y: 100, r: 0 }, { x: 160, y: 100, r: 0 },      // 옆 짝
    { x: 400, y: 100, r: 90 }, { x: 440, y: 100, r: 270 },   // 마주 보는 짝
    { x: 400, y: 162, r: 90 }, { x: 440, y: 162, r: 270 },   // 위와 붙어 4명 모둠
    { x: 800, y: 500, r: 30 }                                 // 혼자
  ]);
  assert.strictEqual(d[0].p, d[1].p); assert.ok(d[0].p);
  assert.strictEqual(d[2].p, d[3].p); assert.notStrictEqual(d[2].p, d[4].p);
  assert.strictEqual(d[0].g, null);
  assert.ok(d[2].g !== null && [3, 4, 5].every(i => d[i].g === d[2].g));
  assert.strictEqual(d[6].p, null); assert.strictEqual(d[6].g, null);
});
t('섞기: 모두 한 번씩 앉고 앞에서부터 채운다', () => {
  const d = E.buildDesks('basic', { sections: 3, cols: 2 }, 26);
  const r = E.shuffleSeats(d, nos(26), { rng: rng(7) });
  assert.deepStrictEqual(r.seats.filter(x => x != null).sort((a, b) => a - b), nos(26));
  assert.ok(r.seats.slice(26).every(x => x === null));
  assert.deepStrictEqual(r.unseated, []);
});
t('섞기: 책상이 모자라면 남는 학생을 알려 준다', () => {
  const d = E.buildDesks('custom', { desks: [0, 1, 2, 3].map(i => ({ x: 100 + i * 200, y: 300, r: 0 })) }, 6);
  assert.strictEqual(E.shuffleSeats(d, nos(6), { rng: rng(3) }).unseated.length, 2);
});
t('고정 자리와 비밀 고정', () => {
  const d = E.buildDesks('basic', { sections: 3, cols: 2 }, 24);
  for (let s = 1; s < 30; s++) {
    const r = E.shuffleSeats(d, nos(24), { pins: { 0: 5, 3: 9 }, secret: { 12: 7, 20: 0, 9: 8 }, rng: rng(s) });
    assert.strictEqual(r.seats[0], 5, '고정');
    assert.strictEqual(r.seats[3], 9, '고정');
    assert.strictEqual(r.seats[7], 12, '비밀 고정');
    assert.notStrictEqual(r.seats[8], 9, '이미 고정된 학생의 비밀 고정은 무시');
    assert.strictEqual(r.seats.filter(x => x === 20).length, 1, '고정 자리가 비밀 고정을 이긴다');
    assert.deepStrictEqual(r.seats.slice().sort((a, b) => a - b), nos(24));
  }
});
t('전에 만난 짝 피하기', () => {
  const d = E.buildDesks('basic', { sections: 2, cols: 2 }, 12);
  const first = E.shuffleSeats(d, nos(12), { rng: rng(11) });
  const rec = [{ id: 'a', date: '2026-03-02', title: '3월', desks: d, seats: first.seats }];
  const next = E.shuffleSeats(d, nos(12), { avoid: true, records: rec, rng: rng(5) });
  assert.strictEqual(next.repeats, 0);
  const h = E.history(rec);
  assert.strictEqual(Object.keys(h.pair).length, 6);
});
t('추적: 기록별 짝과 모둠원, 누적 횟수', () => {
  const cfg = { count: 2, pos: E.defaultGroupPos(2) };
  const d = E.buildDesks('group', cfg, 8);
  const recs = [
    { id: 'a', date: '2026-03-02', title: '3월', desks: d, seats: [1, 2, 3, 4, 5, 6, 7, 8] },
    { id: 'b', date: '2026-04-01', title: '4월', desks: d, seats: [1, 2, 5, 6, 3, 4, 7, 8] }
  ];
  const tr = E.track(recs, 1);
  assert.deepStrictEqual(tr.rows.map(r => r.partners), [[2], [2]]);
  assert.deepStrictEqual(tr.rows[0].mates, [2, 3, 4]);
  assert.deepStrictEqual(tr.rows[1].mates, [2, 5, 6]);
  assert.strictEqual(tr.pairCount[2], 2);
  assert.deepStrictEqual(tr.groupCount, { 2: 2, 3: 1, 4: 1, 5: 1, 6: 1 });
});
t('자석: 옆 책상에 붙고, 멀면 격자', () => {
  const other = [{ x: 200, y: 200, r: 0 }];
  const s = E.snap({ x: 263, y: 204, r: 0 }, other);
  assert.deepStrictEqual([s.x, s.y], [260, 200]);
  assert.strictEqual(s.gx, 230);
  const rot = E.snap({ x: 252, y: 203, r: 90 }, other);
  assert.strictEqual(rot.x, 250, '돌린 책상은 폭 40으로 붙는다');
  const far = E.snap({ x: 613, y: 487, r: 0 }, other);
  assert.deepStrictEqual([far.x, far.y, far.gx], [610, 490, null]);
});
t('모둠 뽑기와 위치 이름', () => {
  const g = E.splitGroups(nos(26), 6, rng(2));
  assert.deepStrictEqual(g.map(x => x.length), [5, 5, 4, 4, 4, 4]);
  assert.deepStrictEqual(g.flat().sort((a, b) => a - b), nos(26));
  assert.strictEqual(E.posLabel(480, 150), '가운데 앞');
  assert.strictEqual(E.posLabel(100, 600), '왼쪽 뒤');
  assert.strictEqual(E.anchors().length, 9);
});
t('명단: 이름 뒤 남/여는 성별', () => {
  const r = E.parseRoster('김가람 여\n이남\n박하늘(남)\n3. 최솔 남');
  assert.deepStrictEqual(r.map(x => [x.name, x.sex]), [['김가람', 'f'], ['이남', undefined], ['박하늘', 'm'], ['최솔', 'm']]);
});
t('조건: 남녀 짝, 떨어뜨릴 학생', () => {
  const d = E.buildDesks('basic', { sections: 2, cols: 2 }, 12), sex = {};
  for (let i = 1; i <= 12; i++) sex[i] = i % 2 ? 'm' : 'f';
  const rules = { sex, mix: true, apart: [[1, 3], [2, 4]] };
  for (let s = 1; s < 8; s++) {
    const r = E.shuffleSeats(d, nos(12), { rules, rng: rng(s) });
    assert.deepStrictEqual(r.broken, { mix: 0, apart: 0 });
    E.bundles(d, r.seats, 'p').forEach(b => assert.notStrictEqual(sex[b[0]], sex[b[1]]));
  }
  const v = E.violations(d, [1, 3, 5, 7, 2, 4, 6, 8, 9, 10, 11, 12], rules);
  assert.deepStrictEqual(v, { mix: 4, apart: 2 });
  assert.deepStrictEqual(E.shuffleSeats(d, nos(12), { rng: rng(1) }).broken, { mix: 0, apart: 0 }, '조건이 없으면 0');
});
console.log(n + '개 통과');
