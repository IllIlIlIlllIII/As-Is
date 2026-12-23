export const phases = ['예정','진행 중','연기','완료','취소'];
export const closed = f => ['완료','취소'].includes(f?.phase);
export const tracked = f => !!f.phase || ['일정','부재'].includes(f.type) || f.role==='부재';
export const naming = 'key와 text는 한국어로 쓰되 모든 고유명사(인명, 지명, 기관명)는 원문 철자 그대로 유지. 번역·음차·새 별칭 생성 금지. 사용자 사전 dictionary > 카드·페르소나 및 speakers > 기존 표기 순. Zane은 Zane 그대로 쓴다. 동명이인은 합치지 않는다.';
export const rules = [
 '일정, 부재, 일시적 상태는 phase(예정/진행 중/완료/취소/연기)를 붙인다. 일시적 상태는 type 일정 role 기타로 추적한다. existing을 매번 대조해 후속 장면에서 바뀐 상태도 changes에 반환. 같은 건이면 반드시 기존 key, who 그대로, source는 새 근거 번호, quote는 그 메시지에서 그대로 복사한 짧은 근거 문구. text는 변경 후 사실로 새로 쓴다.',
 '면접→결과 대기·합격은 면접 완료, 출장→귀환, 입원→퇴원, 출발→도착, 주문→수령, 약속·부탁→이행, 부상→회복, 임신→출산도 해당 상태를 종료한다. 면접 가는 중은 면접 완료가 아니다. 예정일 경과, 추측, 부정, 가정, 회상만으로 종료 금지. 연기 시 새 due만 설정. 다른 인물이나 다음 회차와 구별. 새 위치 등 별개 사실은 별도 기록.'
].join('\n');
export function canonical(f, dict=[]) {
 const change = s => {
  if (!s || !dict.length) return s;
  const keys = [...dict].sort((a,b)=>b[0].length-a[0].length);
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const rx = new RegExp('(?<![\\p{L}\\p{N}])('+keys.map(([a])=>esc(a)).join('|')+')(?=(?:에게|에서|한테|으로|이랑|이가|이는|은|는|이|가|과|와|을|를|의|도|에|로|만)?(?![\\p{L}\\p{N}]))','gu');
  return s.replace(rx, m=>keys.find(([a])=>a===m)[1]);
 };
 for(const k of ['who','place','key','text']) if(f[k]) f[k]=change(f[k]);
 f.links=[...new Set((f.links||[]).map(change))];
 for(const p of f.prev||[]) canonical(p,dict);
 return f;
}
export function rename(d,to,from) {
 if(!to || !from.length || from.includes(to)) throw Error('대표명과 다른 표기를 입력하세요');
 const map=new Map(d.dictionary||[]);
 if(map.has(to)) throw Error('이미 다른 이름의 별칭입니다. 먼저 해제하세요');
 for(const a of from) {
  for(const [k,v] of map) if(v===a) map.set(k,to);
  map.set(a,to);
 }
 d.dictionary=[...map];
 const used=new Set();
 for(const f of d.facts) {
  canonical(f,d.dictionary);
  const base=f.key;
  for(let i=2;used.has(f.key);i++) f.key=base+' ('+i+')';
  used.add(f.key);
 }
 for(const h of d.held||[]) canonical(h.entry,d.dictionary);
}
