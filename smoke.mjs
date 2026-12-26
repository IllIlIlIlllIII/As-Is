// 모의 화면에서 저장 실패·채팅 전환·숨김·재생성 경계를 검사한다.
import assert from 'node:assert/strict';
class Element {
  children = []; dataset = {}; value = '';
  appendChild(e) { return this.append(e); } append(e) { this.children.push(e); return e; }
  before() {} replaceChildren() { this.children = []; } add() {} close() { this.open = false; } showModal() { this.open = true; }
  setAttribute() {} contains() { return false; }
  all() { return this.children.flatMap(e => [e, ...e.all()]); }
  querySelectorAll(tag) { return this.all().filter(e => e.tag === tag); }
}
const storage=new Map();globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
const root = new Element(), handlers = {}, errors = [], warnings = [];
let badge; root.append = e => { if (e.tag === 'button' && !badge) badge = e; return Element.prototype.append.call(root, e); };
globalThis.document = { body: root, createElement: tag => Object.assign(new Element(), { tag }), querySelector: s => s === '#send_textarea' ? { value: '' } : root };
globalThis.Option = class {}; globalThis.confirm = () => true;
globalThis.toastr = { error: e => errors.push(e), success() {}, info() {}, warning: e => warnings.push(e) };
let chatId = 1, server = async () => ({ ok: true, status: 200 }), vector = async () => ({ ok: false, status: 500 });
globalThis.fetch = async (url, o) => url.startsWith('/api/vector') ? vector(url, JSON.parse(o.body)) : server(url);
const model = f => { ctx.ConnectionManagerRequestService.sendRequest = f; };
const changes = (list, extra = {}) => ({ content: JSON.stringify({ complete: true, changes: list, ...extra }) });
const ctx = {
  name1: '나', chatMetadata: {}, chat: [{ mes: '본가', name: '나', is_user: true }, { mes: '도착' }], getCurrentChatId: () => chatId, saveSettingsDebounced() {}, getRequestHeaders: () => ({}),
  extensionSettings: { asIsNext: { step: 20, approval:'balanced', budget: 500, profile: 'test', includeHidden:false, dedupe: false } }, prompts: {}, setExtensionPrompt(k, p) { this.prompts[k] = p; }, getTokenCountAsync: async s => s.length,
  eventTypes: Object.fromEntries(['CHAT_CHANGED','MESSAGE_DELETED','MESSAGE_EDITED','MESSAGE_SWIPED', 'GENERATION_AFTER_COMMANDS', 'MESSAGE_RECEIVED', 'MESSAGE_SENT', 'CHAT_COMPLETION_PROMPT_READY', 'GENERATION_STOPPED'].map(k => [k, k])),
  eventSource: { on: (k, f) => { handlers[k] = f; } },
  // 실제 SillyTavern처럼 저장 실패를 삼킨다.
  saveChat: async () => { try { const r = await fetch('/api/chats/save', {}); if (!r.ok) throw 0; } catch { /* 무시 */ } },
  ConnectionManagerRequestService: {}, swipe: { right: async () => { ctx.swiped = (ctx.swiped || 0) + 1; ctx.fix = ctx.prompts.as_is_next_fix; ctx.chat[ctx.chat.length - 1] = { mes: '아버지가 여전히 거실에 있었다', send_date: 's' + ctx.swiped }; } },
};
globalThis.SillyTavern = { getContext: () => ctx };
const nativeFetch = globalThis.fetch;
await import('./index.js');
assert.match(badge.innerHTML,/svg/);
assert.equal(badge.children.at(-1).textContent,'2');
const wait = ms => new Promise(r => setTimeout(r, ms));

// 수집 도중 다른 채팅 열기
model(async () => { chatId++; return changes([]); });
await badge.onclick(); assert.match(errors.pop(), /채팅 변경/); assert.equal(ctx.chatMetadata.asIsNext, undefined);
// 서버 저장 실패: 예외가 없어도 알아채고 되돌린다
model(async () => changes([{ type: '장소', key: '집', text: '본가', links: ['본가'], source: 0, quote:'본가',basis:'서술' }]));
for (const bad of [async () => ({ ok: false, status: 500 }), async () => { throw Error('offline'); }]) {
  server = bad; await badge.onclick(); assert.match(errors.pop(), /저장 실패/); assert.equal(ctx.chatMetadata.asIsNext, undefined); assert.ok(!ctx.chat[0].is_system);
}
assert.equal(globalThis.fetch, nativeFetch, 'fetch를 원래대로 돌려놓는다');
server=async()=>({ok:true});await badge.onclick();
assert.equal(ctx.chatMetadata.asIsNext.facts.length, 1); assert.ok(!ctx.chat[0].is_system); assert.equal(ctx.chat[0].extra?.asIsHidden, undefined);
// 잘린 응답
server = async () => ({ ok: true }); ctx.chat.push({ mes: '새 문장' });
model(async () => ({ content: '{"complete":true,"changes":[{"key"' })); const kept = JSON.stringify(ctx.chatMetadata.asIsNext);
await badge.onclick(); assert.match(errors.pop(), /잘렸/); assert.equal(JSON.stringify(ctx.chatMetadata.asIsNext), kept);
// 수집 중 새 메시지가 추가돼도 대상 원문이 그대로면 결과를 버리지 않는다
model(async () => { ctx.chat.push({ mes: '수집 중 도착한 답변' }); return changes([{ type: '장소', key: '마당', text: '감나무가 있다', links: ['본가'], source: 2, quote:'새 문장',basis:'서술' }]); });
await badge.onclick(); assert.deepEqual(errors, []); assert.equal(ctx.chatMetadata.asIsNext.facts.length, 2); assert.ok(!ctx.chat.some(m=>m.is_system));
console.log('저장 경계 OK');

const dlg = root.querySelectorAll('dialog')[0];
const click = async (label, nth = 0) => { const el = root.all().filter(e => e.tag === 'button' && e.textContent === label)[nth]; assert.ok(el, label); await el.onclick(); };
await click('As Is · 기억 관리'); await click('수집'); await click('직전 수집 취소'); assert.ok(!ctx.chat[2].is_system); assert.equal(ctx.chatMetadata.asIsNext.facts.length, 1);
await click('기억'); await click('＋ 추가');
const input = dlg.querySelectorAll('input'), area = dlg.querySelectorAll('textarea'), sel = dlg.querySelectorAll('button').filter(e=>e.className==='as-choice');
input[0].value = '에밀리 근무지'; input[1].value = '에밀리'; input[2].value = '본가'; input[3].value = '부모님 댁'; sel[0].value = '인물'; sel[1].value = '근무지'; area[0].value = '본가 전속';
await click('저장'); assert.deepEqual(errors, []);
const search = dlg.querySelectorAll('input')[0]; search.value = '없는인물'; search.oninput(); assert.equal(dlg.querySelectorAll('article').length, 0);
await click('관계');
await click('장소');
assert.ok(dlg.all().some(e=>e.tag==='strong'&&e.textContent==='본가'));
await click('인물');
const relSearch=dlg.querySelectorAll('input')[0];
relSearch.value='검색 결과 없음';relSearch.oninput();
assert.equal(dlg.querySelectorAll('article').length,0);
relSearch.value='에밀리';relSearch.oninput();
assert.ok(dlg.all().some(e=>e.className==='rel-body'&&e.textContent==='본가 전속'));
await click('전체');await click('근무지'); await click('취소');
ctx.chat.push({ mes: '세 달 뒤 부모님 댁에 들렀다', is_user: true }); await handlers.MESSAGE_SENT();
assert.match(ctx.prompts.as_is_next, /에밀리/);
await handlers.CHAT_COMPLETION_PROMPT_READY({ chat: [{ content: ctx.prompts.as_is_next }], dryRun: false });
await click('주입'); assert.ok(dlg.all().some(e => e.textContent?.includes('최종 프롬프트에 포함됨')));
// 스와이프할 때 버려질 답변은 장면으로 읽지 않는다
ctx.chat.push({ mes: '다른 집' }); await handlers.GENERATION_AFTER_COMMANDS('swipe', {}, false); assert.match(ctx.prompts.as_is_next, /에밀리/);
for (const t of ['설정', '검사', '수집', '관계', '기억']) await click(t);
// 임베딩 서버가 실패해도 이름 검색은 유지된다
const opts = ctx.extensionSettings.asIsNext; opts.embed = true; await handlers.MESSAGE_SENT(); assert.match(ctx.prompts.as_is_next, /에밀리/); opts.embed = false;
console.log('화면 OK');

// 충돌 검사 → 자동 재생성은 한 번만
ctx.chatMetadata.asIsNext.facts.push({ key: '아버지 부재', type: '부재', role: '부재', who: '아버지', place: '일본', text: '일본 출장 중', links: ['아버지'], at: ctx.chat.length - 1 });
Object.assign(opts, { judge: true, regen: true, auto: false });
ctx.chat.push({ mes: '아버지가 거실에 있었다' }); let judged = 0;
model(async () => { judged++; return { content: JSON.stringify({ items: [{ key: '아버지 부재', verdict: 'conflict', quote: '거실에 있었다', reason: '귀국 근거 없음' }] }) }; });
handlers.MESSAGE_RECEIVED(0, 'normal'); await wait(1600);
assert.equal(ctx.swiped, 1); assert.match(ctx.fix, /일본 출장/);
handlers.MESSAGE_RECEIVED(0, 'swipe'); assert.equal(ctx.prompts.as_is_next_fix, ''); await wait(1600);
assert.equal(judged, 2); assert.equal(ctx.swiped, 1); assert.deepEqual(errors, []);
// 관련 인물이 없으면 모델을 부르지 않는다. 검사 실패는 채팅을 막지 않는다.
ctx.chat.push({ mes: '바람이 불었다' }); handlers.MESSAGE_RECEIVED(0, 'normal'); await wait(1500); assert.equal(judged, 2);
model(async () => { throw Error('timeout'); }); ctx.chat.push({ mes: '아버지가 보였다' }); handlers.MESSAGE_RECEIVED(0, 'normal'); await wait(1500); assert.deepEqual(errors, []);
// 자동 수집은 방금 받은 답변을 제외한다
let sentIds; Object.assign(opts, { judge: false, auto: true, step: 3 }); model(async (_p, m) => { sentIds = JSON.parse(m[1].content).messages.map(x => x.id); return changes([]); });
handlers.MESSAGE_RECEIVED(0, 'normal'); await wait(1600); assert.ok(sentIds?.length && !sentIds.includes(ctx.chat.length - 1)); assert.deepEqual(errors, []);
console.log('검사·자동 수집 OK');
// Jev 설정 화면과 판정 경로. 키를 채팅이나 확장 설정에 쓰지 않는다.
Object.assign(opts,{judgeMode:'jev',regen:false,auto:false});
await click('설정');
const secret=dlg.querySelectorAll('input').find(e=>e.type==='password');
secret.value='dummy-jev-token';await click('키 저장');
let requests=0;
globalThis.fetch=async(url,options)=>{
 assert.equal(url,'/api/backends/chat-completions/generate');
 const payload=JSON.parse(options.body);
 const {questions}=JSON.parse(payload.custom_include_body);
 requests++;
 return {ok:true,json:async()=>({answers:Object.fromEntries(Object.keys(questions).map(k=>[k,{noul:.98}]))})};
};
await click('연결 테스트');
ctx.chat.push({mes:'아빠가 서울 거실에 있었다'});
await click('검사');await click('마지막 답변 검사');
assert.equal(requests,2);
assert.ok(dlg.all().some(e=>e.textContent?.includes('Jev 충돌 점수')));
assert.ok(!JSON.stringify([ctx.chatMetadata,ctx.extensionSettings]).includes('dummy-jev-token'));
await click('설정');await click('키 지우기');
assert.deepEqual(errors,[]);
console.log('Jev 설정 및 검사 연결 OK');
await click('Jev · TypeSafe');
const popup=root.children.find(e=>e.id==='asis-choices');
const find=popup.querySelectorAll('input')[0];find.value='nano';find.oninput();
assert.equal(popup.querySelectorAll('button').length,2);
await click('Jev · NanoGPT');assert.equal(opts.judgeMode,'nano');
assert.ok(dlg.querySelectorAll('input').some(e=>e.placeholder==='NanoGPT API 키'));
const nanoInput=dlg.querySelectorAll('input').find(e=>e.type==='password');
nanoInput.value='nano-testing';nanoInput.oninput();
await click('연결 테스트');
assert.ok([...storage.values()].includes('nano-testing'));
assert.match(nanoInput.placeholder,/ting$/);
globalThis.fetch=async()=>({ok:false,status:401});
nanoInput.value='wrong';nanoInput.oninput();await click('연결 테스트');
assert.equal(nanoInput.value,'wrong');assert.ok([...storage.values()].includes('nano-testing'));
const reload=await import('./jev.js?simulate-reload');
reload.configure(opts.keySpace);assert.ok(reload.hasKey('nano'));assert.ok(!reload.hasKey('jev'));
await click('키 지우기');assert.ok(!reload.hasKey('nano'));
console.log('Picker + save + reload + failed replacement + delete OK');
ctx.characters=[{avatar:'Emily.png'}];ctx.characterId=0;
opts.auto=false;opts.embed=false;
const old=JSON.stringify(ctx.chat),size=ctx.chatMetadata.asIsNext.facts.length;
globalThis.fetch=async(url,o)=>url.startsWith('/user/files/')?
 {ok:true,text:async()=>JSON.stringify(url.includes('grain')?{world:{people:[{name:'민준',intro:'본가 직원'}]}}:{memories:[{text:'우유 선호',category:'habit'}]})}:nativeFetch(url,o);
await click('수집');await click('참메모리 · 참결 가져오기');
assert.equal(ctx.chatMetadata.asIsNext.facts.length,size);
await click('선택한 기억 가져오기');assert.deepEqual(errors,[]);
assert.equal(ctx.chatMetadata.asIsNext.facts.length,size+2);
assert.equal(JSON.stringify(ctx.chat),old);
await click('가져오기 취소');assert.equal(ctx.chatMetadata.asIsNext.facts.length,size);
assert.equal(JSON.stringify(ctx.chat),old);
console.log('참결 미리보기 · 저장 · 취소 OK');

const mem=await import('./core.js');
ctx.chat=['일본 출국','잡담','귀국','기타'].map(mes=>({mes}));
const sourced=(source,text)=>({key:'위치',type:'인물',who:'잭슨',role:'현 위치',text,links:[],source,proof:mem.stamp(ctx.chat[source])});
const base={...mem.fresh(),facts:[{...sourced(2,'한국'),prev:[sourced(0,'일본')]},{key:'수정',text:'보호',type:'설정',at:2,lock:true,links:[]}]};
ctx.chatMetadata={asIsNext:{...base,undo:{prev:structuredClone(base)}}};
handlers.CHAT_CHANGED();
ctx.chat.splice(1,1);await handlers.MESSAGE_DELETED();
assert.equal(ctx.chatMetadata.asIsNext.facts[0].source,1);
ctx.chat.splice(1);await handlers.MESSAGE_DELETED();
assert.equal(ctx.chatMetadata.asIsNext.facts[0].text,'일본');
assert.equal(ctx.chatMetadata.asIsNext.undo.prev.facts[0].text,'일본');
ctx.chat[0].is_system=true;handlers.MESSAGE_EDITED();
assert.equal(ctx.chatMetadata.asIsNext.facts.length,2);
ctx.chat.pop();await handlers.MESSAGE_DELETED();
assert.deepEqual(ctx.chatMetadata.asIsNext.facts.map(f=>f.key),['수정']);
ctx.chat=[{mes:'원문'}];ctx.chatMetadata={asIsNext:{...mem.fresh(),facts:[sourced(0,'보존')]}};
handlers.CHAT_CHANGED();ctx.extensionSettings.asIsNext.deleteWithSource=false;
ctx.chat.pop();await handlers.MESSAGE_DELETED();
assert.equal(ctx.chatMetadata.asIsNext.facts.length,1);
console.log('중간·일괄 삭제, 이전 값 복구, 수동 기억, 자동 삭제 끄기 OK');
ctx.extensionSettings.asIsNext.deleteWithSource=true;
ctx.chat=[{mes:'원문'},{mes:'잡담'}];handlers.CHAT_CHANGED();
ctx.chat[0].mes='수정본';handlers.MESSAGE_EDITED();
assert.ok(mem.pending(ctx.chatMetadata.asIsNext,ctx.chat).includes(0));
ctx.chat.pop();await handlers.MESSAGE_DELETED();
assert.equal(ctx.chatMetadata.asIsNext.facts.length,1);
ctx.chat[0].mes='원문';handlers.MESSAGE_SWIPED();
assert.equal(mem.resolve(ctx.chatMetadata.asIsNext.facts[0],ctx.chat).text,'보존');
ctx.chat[0].mes='다른 답변';handlers.MESSAGE_SWIPED();
ctx.chat.pop();await handlers.MESSAGE_DELETED();
assert.equal(ctx.chatMetadata.asIsNext.facts.length,0);
ctx.chat=[{mes:'자동',is_system:true,extra:{asIsHidden:'a'}},{mes:'직접',is_system:true}];
ctx.chatMetadata={asIsNext:{...mem.fresh(),worldName:'A',done:{0:mem.stamp(ctx.chat[0])},undo:{prev:mem.fresh()},facts:[sourced(0,'자동'),{key:'작성',type:'설정',text:'수동',links:[]},{key:'자료',type:'설정',text:'자료',origin:'lore',links:[]}]}};
handlers.CHAT_CHANGED();await click('As Is · 기억 관리');await click('수집');
globalThis.confirm=()=>false;await click('삭제 범위 확인');assert.equal(ctx.chatMetadata.asIsNext.facts.length,3);
globalThis.confirm=()=>true;await click('삭제 범위 확인');
const cleared=ctx.chatMetadata.asIsNext;
assert.equal(cleared.facts.length,2);assert.equal(cleared.worldName,'A');assert.equal(cleared.undo,undefined);
assert.deepEqual(cleared.done,{});assert.equal(cleared.collectionPaused,true);assert.deepEqual(ctx.chat.map(m=>m.is_system),[true,true]);
assert.equal(mem.clearCollection(cleared,true).facts.length,0);
console.log('수집 전체 삭제·확인 취소·원문 유지 OK');

// 기존 0.6.1 일정 재판정 → 취소, 원문 노출과 수집 범위 유지
globalThis.fetch=nativeFetch;
chatId++;ctx.chatMetadata={};ctx.chat=[{mes:'카르멘은 내일 면접이 있다',name:'나'},{mes:'카르멘이 면접 결과를 기다렸다',name:'나'}];
Object.assign(ctx.extensionSettings.asIsNext,{profile:'test',embed:false,auto:false,judge:false,step:20});
server=async()=>({ok:true,status:200});
const item070={key:'카르멘 면접',text:'내일 면접 예정',who:'카르멘',role:'기타',type:'일정',links:['면접'],source:0};
ctx.chatMetadata.asIsNext={facts:[item070],blocked:[],done:{}};
handlers.CHAT_CHANGED();
model(async()=>changes([{...item070,text:'면접을 마침',quote:'면접 결과를 기다렸다',phase:'완료',source:1}]));
badge.oncontextmenu({preventDefault(){}});
const click070=async t=>root.all().find(e=>e.tag==='button'&&e.textContent===t).onclick();
await click070('수집');await click070('기존 일정·부재 재판정');
assert.equal(ctx.chatMetadata.asIsNext.facts[0].phase,'완료',errors.at(-1));
assert.deepEqual(ctx.chatMetadata.asIsNext.done,{});
await click070('직전 수집 취소');
assert.equal(ctx.chatMetadata.asIsNext.facts[0].type,'일정');
console.log('재판정 및 취소 OK');
ctx.chatMetadata.asIsNext={facts:[{key:'두 사람',who:'Zane',links:['Carmen'],role:'관계',text:'친구',type:'인물'}],done:{},blocked:[]};
handlers.CHAT_CHANGED();badge.oncontextmenu({preventDefault(){}});
await click070('관계');await click070('수정');
dlg.querySelectorAll('textarea')[0].value='학교 동창';
const oldServer=server;
let persisted;
server=async()=>({ok:false,status:500});
await click070('저장');
assert.equal(ctx.chatMetadata.asIsNext.facts[0].text,'친구');
assert.equal(dlg.querySelectorAll('textarea')[0].value,'학교 동창');
server=async()=>{persisted=JSON.stringify(ctx.chatMetadata);return {ok:true,status:200}};
await click070('저장');
ctx.chatMetadata=JSON.parse(persisted);
assert.equal(ctx.chatMetadata.asIsNext.facts[0].text,'학교 동창');
assert.equal(ctx.chatMetadata.asIsNext.facts[0].lock,true);
handlers.CHAT_CHANGED();badge.oncontextmenu({preventDefault(){}});await click070('관계');
assert.ok(dlg.all().some(e=>e.textContent?.includes('학교 동창')));
await click070('삭제');
assert.equal(JSON.parse(persisted).asIsNext.facts.length,0);
server=oldServer;
console.log('관계 저장·다시 열기·삭제 OK');
process.exit(0);
