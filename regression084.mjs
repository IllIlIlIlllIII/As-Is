import assert from 'node:assert/strict';
import {fresh,merge,mergeCard,bury,build} from './core.js';
const fact={type:'인물',key:'Zane과 Carmen 연인',who:'Zane',links:['Carmen'],text:'연인',role:'관계',source:0,basis:'서술'};
const raw=f=>JSON.stringify({complete:true,changes:[f]});
function run(mes,quote=mes,d=fresh(),opts={},mode='balanced'){
 return merge(d,[{mes}],[0],raw({...fact,quote,...opts}),false,{},false,null,mode);
}
const q='Zane and Carmen are friends.';
const d=run(q);
assert.equal(d.facts.length,1);
assert.match(d.facts[0].text,/친구/);
assert.doesNotMatch(JSON.stringify(d.facts),/연인/);
assert.equal(run('Zane은 Carmen의 오빠이다.').facts[0].text,'Carmen의 오빠');
for(const s of ['Zane and Carmen smiled.','Zane and Carmen are not friends.','Zane and Carmen are friends?','Zane은 Carmen과 함께 있었다.']){
 const t=run(s,s,fresh(),{},'auto');
 assert.equal(t.facts.length,0);assert.equal((await build(t,'Zane',500,s=>s.length)).prompt,'');
}
assert.equal(run('Maybe '+q,q).facts.length,0);
assert.equal(run('Nothing',q).facts.length,0);
assert.equal(run(q,q,fresh(),{},'manual').facts.length,0);
const reversed='Carmen and Zane are friends.';
const swap={who:'Carmen',links:['Zane'],key:'다른 이름'};
const manual={...d.facts[0],lock:true,text:'학교 동창'};delete manual.source;delete manual.proof;
d.facts=[manual];
assert.deepEqual(run(reversed,reversed,d,swap).facts,[manual]);
bury(d,manual);
assert.equal(run(reversed,reversed,d,swap).facts.length,0);
assert.equal(mergeCard(fresh(),raw({...fact,quote:q}),'x',['nothing']).facts.length,0);
assert.match(mergeCard(fresh(),raw({...fact,quote:q}),'x',[q]).facts[0].text,/친구/);
