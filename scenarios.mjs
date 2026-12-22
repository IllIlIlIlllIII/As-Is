// 개발 지침서 7절의 T01~T11 중 모델 없이 확인할 수 있는 부분
import assert from 'node:assert/strict';
import * as core from './core.js';
import { findSkip, findDate } from './time.js';
const { fresh, merge, build, hide, restore, pending, sceneFor, clock, status, resolve, stamp } = core;
const count = async s => Math.ceil(s.length / 2);
let clockId = 0;
const say = (mes, is_user = false) => ({ mes, is_user, name: is_user ? '나' : '캐릭터', send_date: 't' + clockId++ });
const reply = (changes, skips = []) => JSON.stringify({ complete: true, changes, skips });
const fact = (o) => ({ type: '인물', role: '기타', who: '', place: '', links: [], basis: '서술', ...o });
const prompt = async (db, chat, budget = 800, o) => build(db, sceneFor(chat, clock(db, chat)).scene, budget, count, chat, 0, { hubs: ['나'], ...o });
const of = (db, key) => db.facts.find(f => f.key === key);
const test = async (name, fn) => { await fn(); console.log('✓', name); };

const emily = fact({ key: '에밀리 근무지', who: '에밀리', place: '본가', role: '근무지', text: '본가 전속 직원', links: ['에밀리', '본가', '부모님 댁'], source: 0 });
const maria = fact({ key: '마리아 근무지', who: '마리아', place: '내 집', role: '근무지', text: '내 집 전속 직원', links: ['마리아', '내 집'], source: 0 });
const father = fact({ key: '아버지 부재', who: '아버지', place: '일본', role: '부재', type: '부재', text: '일본 출장 중', links: ['아버지', '일본'], source: 0 });

await test('시간 표현 감지', () => {
  for (const [t, d] of [['세 달 뒤, 나는 돌아왔다', 90], ['3개월 후', 90], ['사흘이 지났다.', 3], ['일주일 뒤 부모님 댁에 갔다', 7], ['그로부터 삼 년이 흘렀다', 1095], ['다음 날 아침', 1], ['***두 시간 뒤***', 2 / 24], ['Three weeks later, he left.', 21], ['십오 일 뒤 다시 만났다', 15], ['"내일 봐." 보름이 지나고 봄이 왔다', 15]]) assert.ok(Math.abs(findSkip(t)?.days - d) < 1e-9, t);
  for (const t of ['"세 달 뒤에 결혼하자."', '이틀 뒤에 돌아온다고 했다', '3일 후에 시험이 있다', '결혼한 지 3년이 지났다', '오일 후추를 뿌렸다', '제한 시간 후회', '세 달 뒤면 졸업이다', '내일 귀국할 예정이다', '“3년 후엔 어떨까?”']) assert.equal(findSkip(t), null, t);
  assert.deepEqual(findDate('[2025년 3월 4일 화요일 | 거실]\n본문'), { y: 2025, mo: 3, d: 4 });
  assert.equal(findDate('그는 1995-03-02에 태어났다'), null);
  const chat = ['[11월 4일] 아침', '[11월 4일] 저녁', '[11월 9일] 아침', '[10월 1일] 회상', '[1월 2일] 겨울'].map(m => say(m));
  assert.deepEqual([...core.clock(fresh(), chat).at], [0, 0, 5, 5, 59]);
});

await test('T01 본가 방문만으로 에밀리 선택, 마리아 제외', async () => {
  const chat = [say('에밀리는 본가, 마리아는 내 집 전속이다.')];
  let db = merge(fresh(), chat, [0], reply([emily, maria]));
  for (let i = 0; i < 30; i++) chat.push(say('잡담 ' + i));
  chat.push(say('부모님 댁에 갔다', true));
  const r = await prompt(db, chat);
  assert.match(r.prompt, /에밀리/); assert.doesNotMatch(r.prompt, /마리아/);
  assert.ok(r.log.some(l => /✓ 직접 언급 “부모님댁” · 에밀리 근무지/.test(l)), r.log.join('\n'));
  // 별칭 항목 하나만 있어도 대표명으로 이어진다.
  db = merge(fresh(), chat, [0], reply([{ ...emily, links: ['에밀리', '본가'] }, maria, fact({ key: '본가 별칭', type: '장소', role: '장소 별칭', place: '본가', text: '성북동 집이라고도 부른다', links: ['성북동 집'], source: 0 })]));
  chat.push(say('성북동 집 대문을 열었다', true)); chat.splice(-2, 1);
  assert.match((await prompt(db, chat)).prompt, /본가 전속 직원/);
  assert.doesNotMatch((await build(db, '기본가격을 물었다', 800, count)).prompt, /에밀리/);
  // 전속 직원을 근거 없이 다른 집 직원으로 바꾸지 않는다.
  chat.push(say('별장 직원 에밀리가 맞이했다'));
  const moved = merge(db, chat, [chat.length - 1], reply([{ ...emily, place: '별장', text: '별장 상주 직원', source: chat.length - 1 }]));
  assert.equal(of(moved, '에밀리 근무지').place, '본가'); assert.equal(moved.held.length, 1);
});

await test('T02 영상통화로 위치가 바뀌지 않음', async () => {
  const chat = [say('아버지는 일본 출장 중이다.'), say('서울 집에서 아버지와 영상통화했다', true)];
  let db = merge(fresh(), chat, [0], reply([father]));
  assert.match((await prompt(db, chat)).prompt, /일본 출장 중/);
  // 수집 모델이 실수로 위치를 바꿔도 보류한다.
  db = merge(db, chat, [1], reply([fact({ key: '아버지 위치', who: '아버지', role: '현 위치', place: '서울 집', text: '서울 집에 있음', source: 1 })]));
  assert.equal(of(db, '아버지 위치'), undefined); assert.match(db.held[0].why, /통화/);
});

await test('T03 근거 없는 등장은 충돌 후보로 보류', async () => {
  const chat = [say('아버지는 일본 출장 중이다.'), say('거실 소파에 아버지가 앉아 있었다.'), say('아버지가 공항에서 돌아와 거실에 들어섰다.')];
  let db = merge(fresh(), chat, [0], reply([father]));
  const at = (source, basis) => fact({ key: '아버지 위치', who: '아버지', role: '현 위치', place: '서울 거실', text: '서울 거실에 있음', source, basis });
  assert.deepEqual(core.conflictCandidates(db, chat.slice(0, 2), chat[1].mes).map(c => c.key), ['아버지 부재']);
  db = merge(db, chat, [1], reply([at(1, '서술')]));
  assert.equal(db.held.length, 1); assert.equal(db.facts.length, 1); assert.ok(!db.eligible[1]);
  assert.match((await prompt(db, chat.slice(0, 2))).prompt, /일본/);
  // 이동 과정이 나오면 받아들이고, 예전 부재는 더 이상 주입하지 않는다.
  db = merge(db, chat, [2], reply([at(2, '변경')]));
  const p = (await prompt(db, chat)).prompt; assert.match(p, /서울 거실/); assert.doesNotMatch(p, /일본/);
  // 전화 속 거짓말은 확정 근거가 아니다.
  const lie = [say('민준은 부산에 있다.'), say('"나 지금 서울이야." 민준이 말했다.', true)];
  db = merge(fresh(), lie, [0], reply([{ ...father, key: '민준 부재', who: '민준', place: '부산', text: '부산 체류', source: 0 }]));
  db = merge(db, lie, [1], reply([fact({ key: '민준 위치', who: '민준', role: '현 위치', place: '서울', text: '서울에 있음', source: 1, basis: '대사' })]));
  assert.match(db.held[0].why, /발언/);
});

await test('T04 시간 스킵 뒤 귀국·체류 모두 단정하지 않고 주소는 유지', async () => {
  const chat = [say('아버지는 일본에 있고 내일 귀국할 예정이다. 본가는 성북동이다.'), say('세 달 뒤 본가에서 아버지를 떠올렸다', true)];
  const db = merge(fresh(), chat, [0], reply([{ ...father, due: 1 }, fact({ key: '아버지 귀국', type: '일정', who: '아버지', text: '귀국 예정', links: ['아버지'], due: 1, source: 0 }), fact({ key: '본가 주소', type: '장소', place: '본가', text: '성북동', links: ['본가'], source: 0 })]));
  const p = (await prompt(db, chat)).prompt;
  assert.match(p, /일본 출장 중 \(약 3달 전 확인 · 현재 미확인\)/); assert.match(p, /귀국 예정 \(약 3달 전 확인 · 현재 미확인\)/); assert.match(p, /본가 — 성북동/);
  // 기간이 남은 부재는 짧은 스킵 뒤에도 유효하다.
  const trip = merge(fresh(), chat, [0], reply([{ ...father, due: 14 }])), soon = [chat[0], say('사흘 뒤, 아버지에게 전화했다', true)];
  assert.equal(status(trip.facts[0], soon, clock(trip, soon)).state, 'ok');
  // 과거 구간 재수집이 현재 상태를 무효화하지 않는다.
  const now = [...chat, say('아버지는 지금 부산 출장 중이다.')];
  let cur = merge(db, now, [2], reply([{ ...father, place: '부산', text: '부산 출장 중', source: 2, basis: '변경' }]));
  cur = merge(cur, now, [0, 1], reply([]), true);
  assert.equal(of(cur, '아버지 부재').stale, false);
  // 사용자가 잘못된 감지를 끄면 즉시 되돌아온다.
  const off = structuredClone(db); off.skips = { [stamp(chat[1])]: 0 };
  assert.equal(status(off.facts[0], chat, clock(off, chat)).state, 'ok');
});

await test('T05 약속을 잊은 장면은 검사 후보가 아님', () => {
  const chat = [say('영화를 보기로 약속했다.'), say('"어제 약속한 걸 잊었어?" 민준이 물었다.')];
  const db = merge(fresh(), chat, [0], reply([fact({ key: '영화 약속', type: '일정', who: '민준', text: '영화를 보기로 함', links: ['민준'], source: 0 })]));
  assert.deepEqual(core.conflictCandidates(db, chat, chat[1].mes), []);
});

await test('T06 스와이프·수정·중간 삭제', async () => {
  const chat = [say('민준은 서점에서 일한다.'), say('잡담'), say('민준이 카페로 이직했다.'), say('그래', true)];
  const job = (place, source, basis) => fact({ key: '민준 근무지', who: '민준', role: '근무지', place, text: place + ' 직원', links: ['민준'], source, basis });
  let db = merge(fresh(), chat, [0, 1], reply([job('서점', 0)]));
  db = merge(db, chat, [2, 3], reply([job('카페', 2, '변경')]));
  const original = chat[2];
  chat[2] = { ...original, mes: '민준은 하품했다.', send_date: 'swiped' }; chat[3].mes = '민준아';
  assert.equal(resolve(db.facts[0], chat).text, '서점 직원');
  assert.match((await prompt(db, chat)).prompt, /서점/); assert.doesNotMatch((await prompt(db, chat)).prompt, /카페/);
  chat[2] = original; assert.equal(resolve(db.facts[0], chat).text, '카페 직원');
  // 중간 메시지를 지우면 번호가 밀려도 같은 원문을 가리키고, 이미 처리한 원문은 다시 세지 않는다.
  chat.splice(1, 1);
  assert.deepEqual(pending(db, chat), [2]);
  const next = merge(db, chat, [2], reply([]));
  assert.equal(chat[next.facts[0].source].mes, '민준이 카페로 이직했다.'); assert.deepEqual(pending(next, chat), []);
});

await test('T07 잠금과 삭제 차단', () => {
  const chat = [say('민준은 고양이를 키운다.'), say('민준에게는 고양이가 있다. 고양이를 키운다.'), say('민준은 카페로 이직했다.', true)];
  let db = merge(fresh(), chat, [0], reply([fact({ key: '민준 반려동물', who: '민준', text: '고양이를 키운다', source: 0 }), fact({ key: '민준 근무지', who: '민준', role: '근무지', place: '서점', text: '서점 직원', source: 0 })]));
  of(db, '민준 근무지').lock = true; core.bury(db, of(db, '민준 반려동물'));
  db = merge(db, chat, [1, 2], reply([fact({ key: '민준의 고양이', who: '민준', text: '고양이를 키우고 있다', source: 1 }), fact({ key: '민준 직장', who: '민준', role: '근무지', place: '카페', text: '카페 직원', source: 2, basis: '변경' })]));
  assert.equal(db.facts.length, 1); assert.equal(db.facts[0].place, '서점'); assert.equal(db.held.length, 1);
  core.acceptHeld(db, chat, 0); assert.equal(db.facts[0].place, '카페');
  core.unblock(db, '민준 반려동물');
  assert.equal(merge(db, chat, [1], reply([fact({ key: '민준의 고양이', who: '민준', text: '고양이를 키우고 있다', source: 1 })])).facts.length, 2);
});

await test('T08 잘린 응답과 잘못된 형식', () => {
  const chat = [say('가'), say('나')], db = fresh(), before = JSON.stringify(db);
  for (const raw of ['', '{"complete":true,"changes":[{"key":"a"', '{"complete":false,"changes":[]}', reply([{ ...emily, source: 9 }])]) assert.throws(() => merge(db, chat, [0], raw));
  assert.equal(JSON.stringify(db), before);
  const mixed = merge(db, chat, [0], '설명\n```json\n' + reply([emily, { key: '깨짐' }]) + '\n```');
  assert.equal(mixed.facts.length, 1); assert.deepEqual(mixed.eligible, {}, '일부가 깨진 묶음은 숨기지 않는다');
});

await test('T09 직접 숨긴 원문 보존', () => {
  const chat = [0, 1, 2, 3, 4].map(i => say('본문 ' + i)); chat[1].is_system = true;
  const db = merge(fresh(), chat, [0, 2, 3, 4], reply([emily]));
  hide(db, chat, 1, 'b'); assert.deepEqual(chat.map(m => m.is_system || false), [true, true, true, true, false]);
  chat[2].is_system = false; hide(db, chat, 1, 'c'); assert.equal(chat[2].is_system, false, '사용자가 다시 켠 원문은 숨기지 않는다');
  const reopened = JSON.parse(JSON.stringify(chat)); restore(reopened);
  assert.deepEqual(reopened.map(m => m.is_system || false), [false, true, false, false, false]);
});

await test('T10 빈 결과 구간과 넘치는 고정', async () => {
  const chat = [0, 1, 2, 3].map(i => say('본문 ' + i));
  let db = merge(fresh(), chat, [0, 1], reply([])); db = merge(db, chat, [2, 3], reply([{ ...emily, source: 2 }]));
  hide(db, chat, 1, 'b'); assert.deepEqual(chat.map(m => !!m.is_system), [false, false, true, false]);
  db.facts[0].pin = true; db.facts[0].text = '근무하지 않는다 '.repeat(200);
  const r = await prompt(db, chat, 300); assert.equal(r.missing.length, 1); assert.ok(r.missing[0].tokens > 300); assert.doesNotMatch(r.prompt, /근무하지/);
  assert.equal(await core.keepCount(chat, 1, 5, count), 3); assert.equal(await core.keepCount(chat, 3, 1, count), 3);
});

await test('카드 분석·내보내기·중복·검사 응답', async () => {
  const chat = [say('에밀리는 별장으로 옮겼다.')];
  let db = core.mergeCard(fresh(), reply([emily, maria, father]), 'm');
  assert.equal(db.facts.length, 2, '카드에서 부재는 만들지 않는다');
  db = merge(db, chat, [0], reply([{ ...emily, place: '별장', text: '별장 직원', basis: '변경' }]));
  assert.equal(of(db, '에밀리 근무지').place, '별장');
  db = core.mergeCard(db, reply([emily, maria]), 'm2'); assert.equal(of(db, '에밀리 근무지').place, '별장', '채팅 내용이 카드보다 우선');
  const copy = core.importData(fresh(), JSON.parse(JSON.stringify(core.exportData(db))), chat);
  assert.equal(copy.report.added, 2); assert.equal(core.importData(copy, core.exportData(db), chat).report.added, 0);
  assert.throws(() => core.importData(fresh(), { facts: [] }, chat));
  db.facts.push(fact({ key: 'x', who: '민준', text: '고양이를 키운다' }), fact({ key: 'y', who: '민준', text: '고양이를 키우고 있다', links: ['냥이'] }));
  assert.equal(core.duplicates(db).length, 1); core.combine(db, 'x', 'y'); assert.deepEqual(of(db, 'x').links, ['냥이']);
  const cand = [{ key: 'a', who: '아버지', text: '일본' }], v = q => core.readVerdict(JSON.stringify({ items: [{ key: 'a', verdict: 'conflict', quote: q, reason: 'r' }] }), cand, '아버지가 거실에 있었다');
  assert.equal(v('거실에 있었다').conflicts.length, 1); assert.equal(v('지어낸 문장').conflicts.length, 0);
  const near = await build(db, '산장에 갔다', 800, count, chat, 0, { semantic: new Set(['마리아 근무지']) }); assert.match(near.prompt, /마리아/);
});

await test('T11 500·5,000개 메시지', async () => {
  for (const n of [500, 5000]) {
    const chat = [say('에밀리는 본가 전속이다.')];
    for (let i = 1; i < n; i++) chat.push(say(('민준과 나는 카페에서 이야기를 나눴다. ' + i + ' ').repeat(12), i % 2 === 0));
    let db = merge(fresh(), chat, [0], reply([emily, maria]));
    for (let i = 0; i < n / 10; i++) db.facts.push({ ...fact({ key: '사건 ' + i, type: '사건', who: '인물' + i, text: '사건 내용 ' + i, links: ['나', '인물' + i], source: i }), proof: stamp(chat[i]) });
    chat.forEach((m, i) => { db.done[i] = stamp(m); });
    chat.push(say('부모님 댁에 갔다', true));
    let calls = 0; const counted = async s => { calls++; return count(s); };
    const fresh1 = JSON.parse(JSON.stringify(chat)), t0 = performance.now();
    pending(db, fresh1); const tl = clock(db, fresh1);
    const r = await build(db, sceneFor(fresh1, tl).scene, 800, counted, fresh1, 0, { hubs: ['나'], dedupe: true }), t1 = performance.now();
    pending(db, fresh1); await build(db, sceneFor(fresh1, clock(db, fresh1)).scene, 800, counted, fresh1, 0, { hubs: ['나'], dedupe: true }); const t2 = performance.now();
    assert.match(r.prompt, /에밀리/); assert.doesNotMatch(r.prompt, /마리아|사건 내용/);
    console.log(`  ${n}개: 첫 계산 ${(t1 - t0).toFixed(0)}ms, 이후 ${(t2 - t1).toFixed(0)}ms, 주입 ${r.tokens}토큰, 저장 ${(JSON.stringify(db).length / 1024).toFixed(0)}KB`);
    assert.ok(t1 - t0 < 3000);
  }
});
console.log('시나리오 OK');
