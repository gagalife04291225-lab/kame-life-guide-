// Exercise the real ranking logic for every questionnaire score combination.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('shindan/index.html');
const c = vm.createContext({
  console, document:{getElementById:()=>null}, ga4Event(){},
  showResult(sp,pct,runners=[]){ c.output = [sp,...runners]; },
  saveResultToUrl(){}, calcMatchPercent(){return 80;},
  show(id){assert.equal(id,'screen-no-candidate');c.output=[];},
  clearResultUrl(){}
});
vm.runInContext(read('shindan/species.js')+'\n'+read('shindan/routes.js'),c);
vm.runInContext(html.slice(html.indexOf('function applyAllRouteTagCompat('),html.indexOf('// 個別照合に使うのは、正本')),c);
c.document.getElementById = id => id === 'no-candidate-title' ? {focus(){}} : null;
const routes = vm.runInContext('ROUTES',c);
const valid = s => s && s.recommendable !== false && !['reference_only','archive','redirect','exclude'].includes(s.availability) && s.legal !== 'unknown_hold';
let combinations = 0;
for(const route of routes){
  let count = 0;
  function walk(i,score){
    if(i===route.questions.length){
      c.selectedRoute=route;c.scores={...score};c.output=null;c.calcResult();
      assert.ok(c.output && c.output.length,route.id);
      assert.ok(c.output.every(valid),route.id+' '+JSON.stringify(score));
      count++;return;
    }
    for(const choice of route.questions[i].choices){
      const next={...score};
      for(const [tag,amount] of Object.entries(choice.scores)) next[tag]=(next[tag]||0)+amount;
      walk(i+1,next);
    }
  }
  walk(0,{});combinations+=count;
  console.log(route.id+': '+count+' answer combinations, no excluded recommendation or runner');
}
for(const flag of [{availability:'reference_only'},{recommendable:false},{availability:'archive'},{availability:'redirect'},{availability:'exclude'},{legal:'unknown_hold'}]){
  c.selectedRoute={id:'forest',species:[{name:'test excluded',match:()=>true,score:()=>99,...flag}]};
  c.scores={};c.output=null;c.calcResult();assert.equal(c.output.length,0);
  assert.equal(c.resultCommerceAllowed,false);assert.equal(c.result,null);
}
const ranking=read('ranking-beginner-top10.html');
const musk=read('species/musk-turtle.html');
assert.equal((ranking.match(/href="species\/musk-turtle\.html#sec-4"/g)||[]).length,1);
assert.match(musk,/id="sec-4"/);
assert.match(ranking,/href="species\/musk-turtle\.html" class="rank-cta"/);
console.log('PASS: '+combinations+' combinations, six empty-candidate cases, ranking equipment anchor');
