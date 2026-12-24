// Companion reads messages; only the main memory extension owns visibility.
export function readable(m,includeHidden=false){
 if(!m?.mes)return false;
 if(!m.is_system)return true;
 return !!includeHidden && !m.extra?.type && !m.extra?.is_system;
}
export const importance=['거주','고용','소속','관계','인지','비밀','가족','건강','소유','기타 설정'];
export const brief=[
 '장기 서사 요약은 다른 도구가 담당한다. 대화 요약, 감정선, 반복 일상, 자세, 사소한 소지품은 저장하지 않는다.',
 'NPC 직업·근무 정보·현 위치, 거주지, 인물 관계, 별칭, 소속, 지식, 공개 범위, 부재, 이행 확인이 필요한 일정과 지속 설정을 바꾼 중요 사건만 기록한다.',
 '지속 상태와 이를 변경한 사건은 서로 다른 항목으로 쓴다. 예를 들어 정식 채용은 고용 사건과 새 근무지, 부모에게 교제를 알린 일은 인지 사건과 새 인지 범위로 구별한다.',
 '사건은 impact에 '+importance.join('/')+' 중 하나를 명시한다. 장면만 서술한 사건 금지. 모든 changes에 quote(해당 메시지에 실제 존재하는 근거 구절)를 포함한다.',
 '관계 변화는 role 관계로 쓴다. 실제 장소 이동과 장기 부재를 구분하고 비밀을 안다는 사실과 공개 권한을 구분한다.'
].join('\n');
export function decision(mode,f,old,basis,quoted){
 if(!mode)return '';
 if(mode==='manual')return '직접 승인 모드';
 if(!quoted)return '근거 인용 확인 필요';
 if(!['서술','변경'].includes(basis))return '사실 여부 확인 필요';
 if(f.type==='사건'&&!f.phase&&!f.impact)return '설정에 미치는 영향 확인 필요';
 if(mode==='balanced'){
  if(old && old.text!==f.text)return '기존 설정 변경';
  if(['인지','관계','인물 별칭','장소 별칭'].includes(f.role)||f.type==='인지'||f.type==='사건')return '관계·인지·사건 검토';
 }
 return '';
}
export function copyLegacy(src){
 if(!Array.isArray(src?.facts))throw Error('기존 기억을 찾을 수 없어요');
 const copy=structuredClone(src);
 for(const k of ['eligible','emptyInputs','undo','proposals','history'])delete copy[k];
 copy.collectionPaused=true;
 return copy;
}

// Preview 1 uses a separate schema. Import its approved facts for review only.
export function fromCompanion(source,chat,hashText,stamp){
 const byProof=new Map();
 for(const [i,m] of chat.entries()){
  const mark=String(hashText(JSON.stringify([m.send_date,m.name,m.is_user,m.mes])));
  byProof.set(mark,byProof.has(mark)?null:i);
 }
 const held=[];
 for(const f of source.facts||[]){
  const i=byProof.get(f.proof);
  if(f.proof&&i==null)continue;
  const type=f.kind==='부재'?'부재':f.kind==='인지'?'인지':'인물';
  const entry={key:f.who+' '+f.kind+' · '+f.key,who:f.who,role:f.kind==='별칭'?'인물 별칭':f.kind==='설정'||f.kind==='비밀'?'기타':f.kind,
   text:f.text,links:f.links||[],place:'',type,pin:!!f.pin,lock:!!f.lock,origin:'import'};
  if(i!=null)Object.assign(entry,{source:i,proof:stamp(chat[i])});
  if(f.kind!=='비밀')held.push({entry,why:'Preview 1 · 장소와 별칭 확인'});
 }
 return held;
}
