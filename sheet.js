import {findDate} from './time.js?v=0804';
export function fields(x){
 const c=x.characters?.[x.characterId];
 return {description:c?.description||'',personality:c?.personality||'',scenario:c?.scenario||'',persona:x.powerUserSettings?.persona_description||''};
}
export function ages(source,chat,days){
 const result=[];
 let date;
 for(const m of chat){
  if(/회상|플래시백|flashback/i.test(m.mes))continue;
  const d=findDate(m.mes);
  if(d?.y&&(!date||Date.UTC(d.y,d.mo-1,d.d)>=Date.UTC(date.y,date.mo-1,date.d)))date=d;
 }
 for(const field of ['description','persona']){
  const body=source[field]||'';
  const matches=[...body.matchAll(/(?<![a-z가-힣])(?:나이|age)\s*[:：=-]?\s*(?:만\s*)?(\d{1,3})(?!\d)|(?<!\d)(\d{1,3})\s*(?:세|살|years? old)(?![가-힣a-z]|\s*(?:때|당시|시절|무렵))/gi)];
  if(matches.length!==1)continue;
  const m=matches[0],number=m[1]||m[2],base=Number(number);
  const birth=body.match(/(?:생년월일|생일|출생|birthday|birth date|dob|born)\s*[:：]?\s*(\d{4})[.년/-]\s*(\d{1,2})[.월/-]\s*(\d{1,2})/i);
  let age=base+Math.floor(days/365);
  if(birth&&date){
   const b=Number(birth[2])*100+Number(birth[3]);
   age=date.y-Number(birth[1])-Number(date.mo*100+date.d<b);
  }
  if(!Number.isFinite(age)||age<0||age>150||age===base)continue;
  result.push({field,original:m[0],revised:m[0].replace(number,String(age)),reason:birth&&date?'생년월일 기준':'경과일 기준 추정'});
 }
 return result;
}
export function swap(text,source,changes,expand=s=>s){
 if(typeof text!=='string')return text;
 for(const [field,body] of Object.entries(source)){
  if(!body.trim())continue;
  let patched=body;
  for(const item of changes){
   if(item.field!==field||!item.original||patched.split(item.original).length!==2)continue;
   patched=patched.replace(item.original,()=>item.revised);
  }
  if(patched===body)continue;
  const raw=text.includes(body),a=raw?body:expand(body),b=raw?patched:expand(patched);
  if(a&&text.split(a).length===2)text=text.replace(a,()=>b);
 }
 return text;
}
export function lore(book,data){
 return Object.values(data?.entries||{}).filter(e=>e&&!e.disable&&typeof e.content==='string'&&e.content.trim()).map(e=>{
  const links=[...new Set([...(Array.isArray(e.key)?e.key:[]),...(Array.isArray(e.keysecondary)?e.keysecondary:[])].filter(t=>typeof t==='string'&&t.trim()))];
  return {branch:'main',group:book,optional:true,f:{key:book+' · '+(e.comment||links[0]||e.uid),text:e.content,type:'설정',role:'기타',place:'',who:'',links,pin:false,lock:true,origin:'lore'}};
 });
}
