import assert from 'node:assert/strict';
import {findSkip} from './time.js';
import {build,merge,fresh,clock,conflictCandidates,readVerdict} from './core.js';
import {evaluate,setKey,ping} from './jev.js';
const msg=mes=>({mes});
const raw=(changes,skips=[])=>JSON.stringify({complete:true,changes,skips});
for(const mes of ['세 달 뒤에 보자고 했다','3일 뒤, 돌아올 예정이다','“두 달 뒤 만나자.”','다음 날 만나기로 했다','한 달 뒤, 출국할 계획이다']){
 assert.equal(findSkip(mes),null,mes);
 const chat=[msg(mes)],d=merge(fresh(),chat,[0],raw([],[{source:0,days:3}]));
 assert.equal(clock(d,chat).now,0,mes);
}
for(const [mes,n] of [['세 달 뒤, 부모님 댁에 갔다',90],['3일 뒤, 집에 돌아왔다.',3],['이튿날 아침',1]])assert.equal(findSkip(mes)?.days,n);
const work=(who,place,links=[])=>({source:0,key:who+' 근무지',type:'인물',role:'근무지',who,place,links,text:place+' 전속'});
const dad={...work('아버지','일본'),type:'부재',role:'부재',key:'아버지 부재',text:'일본 출장 중'};
const chat=[msg('직원 설정. 아버지 일본 출장 중')];
const d=merge(fresh(),chat,[0],raw([work('에밀리','본가',['부모님 댁']),work('마리아','내 집'),dad]));
for(const [s,yes,no] of [['내 집에서 나와 본가에 갔다','에밀리','마리아'],['본가에서 내 집으로 왔다','마리아','에밀리'],['마리아는 청소 중이다.\n내 집에서 부모님 댁에 도착했다','에밀리','마리아']]){
 const result=await build(d,s,800,x=>x.length);
 assert.ok(result.prompt.includes(yes)&&!result.prompt.includes(no),result.prompt);
}
const reply='아빠가 서울 집에 나타났다.';
const c=conflictCandidates(d,[...chat,msg(reply)],reply);
assert.equal(c.length,1);
const pr=conflictCandidates(d,[...chat,msg('아빠한테 전화했다'),msg('그가 다가왔다')],'그가 다가왔다');
assert.equal(pr.length,1);
assert.equal(readVerdict(JSON.stringify({items:[{key:dad.key,quote:'그가',verdict:'conflict'}]}),pr,'그가 다가왔다').unsure.length,1);
const ctx={getRequestHeaders:()=>({'X-CSRF-Token':'mock'})};
await assert.rejects(ping(ctx),/키/);
setKey('mock');
let score=.95;
globalThis.fetch=async(url,req)=>{
 assert.equal(url,'/api/backends/chat-completions/generate');
 const data=JSON.parse(req.body);
 assert.equal(data.model,'jev-latest');
 assert.equal(JSON.parse(data.custom_include_headers).Authorization,'Bearer mock');
 const {questions}=JSON.parse(data.custom_include_body);
 const k=Object.keys(questions)[0];assert.equal(questions[k].type,'noul');
 return {ok:true,json:async()=>({answers:{[k]:{noul:score}}})};
};
assert.equal(await ping(ctx),.95);
for(const [n,conflicts,unsure] of [[.95,1,0],[.61,0,1],[.05,0,0]]){
 score=n;
 const result=readVerdict(JSON.stringify(await evaluate(ctx,c,[],reply,.85)),c,reply);
 assert.equal(result.conflicts.length,conflicts);assert.equal(result.unsure.length,unsure);
}
score=null;await assert.rejects(ping(ctx),/점수/);
globalThis.fetch=async()=>({ok:false,status:401});await assert.rejects(ping(ctx),/401/);
console.log('시간, 이동, 호칭, Jev 모의 요청 OK');
setKey('type-only');
await assert.rejects(ping(ctx,'nano'),/키/);
setKey('nano-only','nano');
const seen=[];
globalThis.fetch=async(url,req)=>{
 const data=JSON.parse(req.body),k=Object.keys(JSON.parse(data.custom_include_body).questions)[0];
 seen.push([data.custom_url,data.model,JSON.parse(data.custom_include_headers).Authorization]);
 return {ok:true,json:async()=>({answers:{[k]:{noul:.9}}})};
};
await ping(ctx,'nano');await evaluate(ctx,c,[],reply,.85,null,'nano');await ping(ctx);
const nano=['https://nano-gpt.com/api/v1/systemone?via=','typesafe/jev-latest','Bearer nano-only'];
assert.deepEqual(seen,[nano,nano,['https://api.typesafe.ai/v1/systemone?via=','jev-latest','Bearer type-only']]);
console.log('NanoGPT request isolation OK');
