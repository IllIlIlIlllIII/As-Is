import assert from 'node:assert/strict';
import {merge,refOf,fresh} from './core.js';
const chat=[{mes:'내일 면접'},{mes:'면접을 마쳤다.'},{mes:'다음 장면'}];
const f={key:'Carmen 면접',type:'일정',who:'Carmen',links:['면접'],source:0,text:'내일 면접'};
const db=fresh();db.facts.push(f);
const patch={ref:refOf(f),phase:'완료',quote:'면접을 마쳤다',source:'#1',text:'면접 완료'};
const run=changes=>merge(db,chat,[1],JSON.stringify({changes,complete:true}),true,{},true);
for(const source of ['#1','1',1,undefined,456]){
 const n=run([{...patch,source},{...patch,ref:'unknown'}]);
 assert.equal(n.facts[0].phase,'완료');assert.equal(n.report.bad,1);assert.equal(n.facts[0].source,1);
 assert.deepEqual(n.facts[0].links,['면접']);
}
const invalid=run([null,{...patch,quote:'없는 근거'}]);
assert.equal(invalid.report.bad,2);
assert.equal(invalid.facts[0].phase,undefined);
const good=run([patch]);
const after=merge(good,chat,[2],'{"complete":',true,{},true);
assert.equal(after.report.bad,1);assert.equal(after.facts[0].phase,'완료');
assert.equal(db.facts[0].phase,undefined);
console.log('재판정 부분 응답·오류 구간 보존 OK');
