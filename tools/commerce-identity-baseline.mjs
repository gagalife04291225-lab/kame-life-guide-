import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {verifyRakutenCostLedger} from '../scripts/verify-rakuten-cost-ledger.mjs';
// Explicitly verified model corrections; unrelated fields remain frozen.
export function applyReviewedAmazonHolds(before,after){
 const repto=before.filter_turtle_clean, currentRepto=after.filter_turtle_clean;
 if (repto && currentRepto) {
  assert.equal(repto.asin,'B000NGQZU0');
  assert.equal(currentRepto.asin,repto.asin);
  assert.equal(currentRepto.affiliateUrl,repto.affiliateUrl);
  assert.ok(['テトラ レプトフィルター 10i','テトラ レプトフィルター 25844（参考候補）'].includes(repto.name));
  assert.equal(currentRepto.name,'テトラ レプトフィルター 25844（参考候補）');
  assert.equal(currentRepto.why,'米国メーカーの爬虫類用フィルター。日本向けの定格・購入先は確認できていません。');
  repto.name=currentRepto.name;
  repto.why=currentRepto.why;
 }
 const bowl = before.waterdish_zoomed_ramp_bowl;
 if (bowl && bowl.asin === 'B00167XQLG') {
  const current = after.waterdish_zoomed_ramp_bowl;
  assert.equal(current.asin,'B00BUFVR56');
  assert.equal(current.affiliateUrl,'https://www.amazon.co.jp/dp/B00BUFVR56?tag=kamelife090e-22');
  bowl.asin=current.asin;
  bowl.affiliateUrl=current.affiliateUrl;
 }

 for(const [id,oldAsin,asin,kind,model] of [['uvb_t5_desert_std','B00JZFJ5R0','B00AQU8HAO','10.0','OS5-24'],['uvb_t5_forest_std','B00JZFJ5LQ','B00AQU8GF0','5.0','FS5-24']]){
  const old=before[id],now=after[id];
  assert.equal(old.asin,oldAsin);assert.equal(now.asin,asin);
  assert.equal(now.affiliateUrl,'https://www.amazon.co.jp/dp/'+asin+'?tag=kamelife090e-22');
  assert.equal(now.amazonLinkStatus,'verified');
  assert.equal(now.name,`Zoo Med ReptiSun ${kind} T5 HO 24W 交換管（${model}）`);
  assert.equal(now.rakutenSearchTerm,`Zoo Med ReptiSun ${kind} T5 HO 24W ${model}`);
  for(const key of ['asin','affiliateUrl','amazonLinkStatus','name','rakutenSearchTerm'])old[key]=now[key];
 }
}

// Owner-approved seller-specific quantity copy; no other fields are exempt.
const SHRIMP_COPY = Object.freeze({
 name: ['キョーリン カメのごほうび 乾燥川エビ 12g×3個','キョーリン カメのごほうび 乾燥川エビ'],
 why: ['たんぱく質補給のおやつ。水棲・半水棲ガメが好んで食べる','水棲ガメのおやつに。楽天の掲載品は12g入り1袋です。Amazonでは注文前にセット数を確認してください。'],
});
export function applyReviewedShrimpCopy(before,after){
 const id='food_dried_shrimp';
 for(const [key,[oldValue,newValue]] of Object.entries(SHRIMP_COPY)){
  assert.equal(before[id][key],oldValue,id+' historical copy '+key);
  assert.equal(after[id][key],newValue,id+' reviewed seller copy '+key);
  before[id][key]=newValue;
 }
}
export function reviewedShrimpText(source){
 return source.replace(/(^  food_dried_shrimp: {\r?\n)[\s\S]*?(?=^  },)/m,block=>{
  for(const [key,[oldValue,newValue]] of Object.entries(SHRIMP_COPY)){
   const oldLine=`    ${key}: '${oldValue}',`;
   assert.equal(block.split(oldLine).length,2,'expected one reviewed shrimp source field: '+key);
   block=block.replace(oldLine,`    ${key}: '${newValue}',`);
  }
  return block;
 });
}

// Owner-approved manufacturer size guidance for the existing Large 200g offer.
// Only these two copy fields may differ; price, links, identity and feed remain frozen.
const REPTOMIN_COPY = Object.freeze({
 name: ['レプトミン（テトラ）','テトラ レプトミン 大粒200g'],
 why: ['水棲ガメ定番の人工飼料。スティックタイプで食べさせやすく価格も手頃','甲長10cm以上の水棲ガメに適した成体向けフード。10cm未満は甲長や口の大きさに合った粒を選びましょう。'],
});
function applyReviewedReptominCopy(before,after){
 const id='food_aquatic_premium', old=before[id], now=after[id];
 if(!old&&!now)return;
 assert.equal(old.asin,'B0F31WW4Q2');
 assert.equal(now.asin,old.asin);
 assert.equal(now.affiliateUrl,old.affiliateUrl);
 for(const [key,[oldValue,newValue]] of Object.entries(REPTOMIN_COPY)){
  assert.equal(old[key],oldValue,id+' historical copy '+key);
  assert.equal(now[key],newValue,id+' reviewed size copy '+key);
  old[key]=newValue;
 }
}
export function reviewedReptominText(source){
 return source.replace(/(^  food_aquatic_premium: {\r?\n)[\s\S]*?(?=^  },)/m,block=>{
  for(const [key,[oldValue,newValue]] of Object.entries(REPTOMIN_COPY)){
   const oldLine=`    ${key}: '${oldValue}',`;
   assert.equal(block.split(oldLine).length,2,'expected one reviewed ReptoMin source field: '+key);
   block=block.replace(oldLine,`    ${key}: '${newValue}',`);
  }
  return block;
 });
}

// Manufacturer-confirmed 2217 variants; this reviewed copy must not change offers.
const EHEIM_2217_ID = 'filter_canister_premium';
const EHEIM_2217_WAS = 'メーカー適合目安90〜150cm水槽（約101〜345L）、流量1000L/h、ろ材容量約6L。大型水棲ガメの高負荷水槽で余裕を取りやすい。2217-NEWはろ材別売のため別途ろ材が必要';
const EHEIM_2217_COPY = '50Hz用（2217290）と60Hz用（2217410）は別製品です。購入前に、設置場所の周波数と販売ページの表示が合っているか確認してください。メーカーの適合目安は90〜150cm水槽（約101〜345L）、ポンプの理論上の最大流量は1,000L/h、ろ材容量は約6L。フィルターパッドは付属しますが、エーハイムメックなどのろ材は別売です。';
export function reviewedEheim2217Text(source) {
 return source.replace(/(^  filter_canister_premium: {\r?\n)[\s\S]*?(?=^  },)/m, block=>{
  const old = `    why: '${EHEIM_2217_WAS}',`;
  assert.equal(block.split(old).length,2,'expected one reviewed 2217 description');
  return block.replace(old,`    why: '${EHEIM_2217_COPY}',`);
 });
}
function applyReviewedEheim2217(before,after) {
 const old=before[EHEIM_2217_ID],now=after[EHEIM_2217_ID];
 if(!old&&!now)return;
 assert.ok([EHEIM_2217_WAS,EHEIM_2217_COPY].includes(old.why));
 assert.equal(now.why,EHEIM_2217_COPY);
 old.why=EHEIM_2217_COPY;
}

// Reviewed exact-variant hold. This is not a feed-generated price change.
const INKBIRD_ID = 'thermometer_wifi';
const INKBIRD_SEARCH = 'INKBIRD WiFi 温湿度計 IBS-TH3 PLUS';
const INKBIRD_HOLD_COMMENT = '    // 通常版と別製品。IBS-TH3 WIFI PLUS の販売ページと画像を直接照合するまで再掲載しない。';
export function reviewedInkbirdText(source){
 return source.replace(/(^  thermometer_wifi: {\r?\n)[\s\S]*?(?=^  },)/m,block=>{
  const oldLine="    rakutenSearchTerm: 'INKBIRD WiFi 温湿度計 IBS-TH3',";
  assert.equal(block.split(oldLine).length,2,'expected original INKBIRD search term');
  return block.replace(oldLine,`    rakutenSearchTerm: '${INKBIRD_SEARCH}',\n${INKBIRD_HOLD_COMMENT}\n    rakutenIdentityHold: true,`);
 });
}
// 2026-12-07 Owner approved. thermometer_digital resolves to a ThermoPro TP-49
// on Amazon, but the offer the feed had chosen was an unbranded generic
// hygrometer: a different product. The wrong offer is removed and the search
// term carries the model number so the retailer route reaches the same product.
const THERMOPRO_ID='thermometer_digital';
const THERMOPRO_SEARCH='ThermoPro TP-49';
export function reviewedThermoProText(source){
 return source.replace(/(^  thermometer_digital: {\r?\n)[\s\S]*?(?=^  },)/m,block=>{
  const oldLine="    rakutenSearchTerm: 'デジタル 温湿度計 爬虫類',";
  assert.equal(block.split(oldLine).length,2,'expected original ThermoPro search term');
  return block.replace(oldLine,`    rakutenSearchTerm: '${THERMOPRO_SEARCH}',`);
 });
}
// 2026-12-07 Owner approved. Rakuten carries no offer that is the same product
// as these two listings, so their retailer route is withdrawn rather than left
// pointing at a different item. 'pending' renders no Rakuten element at all.
const NO_RAKUTEN_IDS=Object.freeze(['supplement_mineral_block','uvb_t5_tropical_6']);
const NO_RAKUTEN_COMMENT='    // \u697d\u5929\u306b\u540c\u4e00\u5546\u54c1\u304c\u7121\u3044\u3053\u3068\u3092\u78ba\u8a8d\u6e08\u307f\uff082026-12-07\uff09\u3002\u5225\u5546\u54c1\u3078\u8a98\u5c0e\u3057\u306a\u3044\u305f\u3081\u697d\u5929\u5c0e\u7dda\u3092\u51fa\u3055\u306a\u3044\u3002';
// The Turtle Bank M is only sold on a page shared with the S, so its search term
// drops the standalone size letter the Rakuten API refuses and names the range.
const TURTLE_BANK_ID='shelter_turtle_dock_m';
const TURTLE_BANK_SEARCH='\u30a8\u30ad\u30be\u30c6\u30e9 \u30bf\u30fc\u30c8\u30eb\u30d0\u30f3\u30af';
function applyReviewedRakutenWithdrawal(before,after){
 for(const id of NO_RAKUTEN_IDS){
  const old=before[id],now=after[id];
  if(!old&&!now)continue;
  assert.equal(now.rakutenStatus,'pending',id+' withdrawn status');
  assert.equal(now.rakutenIdentityHold,true,id+' withdrawn hold');
  for(const key of RAKUTEN_FEED_KEYS.filter(key=>key!=='rakutenStatus')){
   assert.ok(now[key]==null,id+' withdrawn '+key);
  }
  old.rakutenIdentityHold=true;
  for(const key of RAKUTEN_FEED_KEYS)if(Object.hasOwn(now,key))old[key]=now[key];else delete old[key];
 }
 const oldBank=before[TURTLE_BANK_ID],nowBank=after[TURTLE_BANK_ID];
 if(oldBank&&nowBank){
  assert.equal(nowBank.rakutenSearchTerm,TURTLE_BANK_SEARCH,TURTLE_BANK_ID+' search term');
  oldBank.rakutenSearchTerm=TURTLE_BANK_SEARCH;
 }
}
export function reviewedRakutenWithdrawalText(source){
 let out=source;
 for(const [id,term] of [['supplement_mineral_block','\u30ab\u30c8\u30eb\u30dc\u30fc\u30f3 \u7532\u30a4\u30ab \u4e80 \u30ab\u30eb\u30b7\u30a6\u30e0'],['uvb_t5_tropical_6','Arcadia T5 6% UVB \u722c\u866b\u985e']]){
  const line=`    rakutenSearchTerm: '${term}',`;
  assert.equal(out.split(line).length,2,id+' expected original search term line');
  out=out.replace(line,`${line}\n${NO_RAKUTEN_COMMENT}\n    rakutenIdentityHold: true,`);
 }
 const bankOld="    rakutenSearchTerm: 'GEX \u30bf\u30fc\u30c8\u30eb\u30d0\u30f3\u30af M PT3801',";
 assert.equal(out.split(bankOld).length,2,'expected original Turtle Bank search term');
 return out.replace(bankOld,`    rakutenSearchTerm: '${TURTLE_BANK_SEARCH}',`);
}
// The 60cm tank's Rakuten offer (chanet:10092671) was a Suzuki ranchu tank, a
// different product from its Amazon ASIN, and it is now out of stock. Both routes
// are pinned to the GEX Marina MR600BKST-N the ASIN already names, and the display
// name and copy carry the maker's own caution about lamps on a Marina frame.
const TANK60_ID='tank_60';
const TANK60_NAME='GEX マリーナ60cm水槽 MR600BKST-N';
const TANK60_ITEM='chanet:11078587';
const TANK60_WHY='\u5c0f\u578b\u6c34\u68f2\u30ac\u30e1\u306e\u57fa\u672c\u98fc\u80b2\u5bb9\u5668\u300260\u00d730\u00d736cm\u30fb\u7d0457L\u306e\u6a2a\u9577\u30bf\u30a4\u30d7\u3067\u6c34\u63db\u3048\u3057\u3084\u3059\u3044\u3002\u30e1\u30fc\u30ab\u30fc\u306f\u300c\u30de\u30ea\u30fc\u30ca\u6c34\u69fd\u3067\u722c\u866b\u985e\u3092\u98fc\u80b2\u3059\u308b\u5834\u5408\u3001\u4fdd\u6e29\u7403\u3084\u7d2b\u5916\u7dda\u7403\u3092\u8a2d\u7f6e\u3059\u308b\u3068\u67a0\u306e\u5909\u5f62\u3084\u5909\u8272\u306b\u3064\u306a\u304c\u308b\u5834\u5408\u304c\u3042\u308b\u300d\u3068\u6848\u5185\u3057\u3066\u3044\u308b\u305f\u3081\u3001\u30e9\u30f3\u30d7\u306f\u67a0\u306b\u89e6\u308c\u306a\u3044\u4f4d\u7f6e\u306b\u8a2d\u7f6e\u3059\u308b';
function applyReviewedTank60Offer(before,after){
 const old=before[TANK60_ID],now=after[TANK60_ID];
 if(!old&&!now)return;
 assert.equal(now.rakutenStatus,'available',TANK60_ID+' offer status');
 assert.equal(now.rakutenItemCode,TANK60_ITEM,TANK60_ID+' offer item code');
 assert.ok(now.rakutenImageUrl,TANK60_ID+' offer image');
 assert.ok(now.rakutenUrl&&now.rakutenUrl.includes('11078587'),TANK60_ID+' offer url');
 assert.equal(now.name,TANK60_NAME,TANK60_ID+' display name');
 old.name=now.name;
 old.why=now.why;
 for(const key of RAKUTEN_FEED_KEYS)if(Object.hasOwn(now,key))old[key]=now[key];else delete old[key];
}
export function reviewedTank60Text(source){
 const oldName="    name: '\u6c34\u69fd 60cm\u898f\u683c',";
 const oldWhy="    why: '\u5c0f\u578b\u6c34\u68f2\u30ac\u30e1\u306e\u57fa\u672c\u98fc\u80b2\u5bb9\u5668\u3002\u6c34\u63db\u3048\u3057\u3084\u3059\u3044\u6a2a\u9577\u30bf\u30a4\u30d7',";
 assert.equal(source.split(oldName).length,2,'expected original tank_60 name');
 assert.equal(source.split(oldWhy).length,2,'expected original tank_60 why');
 const newWhy="    why: '"+TANK60_WHY+"',";
 return source.replace(oldName,"    name: '"+TANK60_NAME+"',").replace(oldWhy,newWhy);
}
function applyReviewedThermoProTp49(before,after){
 const old=before[THERMOPRO_ID],now=after[THERMOPRO_ID];
 if(!old&&!now)return;
 assert.equal(now.rakutenStatus,'search');
 // 守るべきは「別商品のオファーが再び付かないこと」。日次同期は検索しても採用できなかった
 // 日付と採点を記録するので、rakutenLastUpdated / rakutenConfidence はその対象から外す。
 // ここを全フィールド null で縛ると、同期が走るたびに main の検査が落ちる（2026-12-08 に発生）。
 for(const key of ['rakutenUrl','rakutenItemCode','rakutenPrice','rakutenShop','rakutenImageUrl']){
  assert.equal(now[key],null,THERMOPRO_ID+' cleared '+key);
 }
 assert.equal(now.rakutenSearchTerm,THERMOPRO_SEARCH);
 old.rakutenSearchTerm=THERMOPRO_SEARCH;
 for(const key of RAKUTEN_FEED_KEYS)old[key]=now[key];
}
function applyReviewedInkbirdHold(before,after){
 const old=before[INKBIRD_ID],now=after[INKBIRD_ID];
 if(!old&&!now)return;
 assert.equal(now.rakutenStatus,'pending');
 for(const key of RAKUTEN_FEED_KEYS.filter(key=>key!=='rakutenStatus'))assert.equal(now[key],null,INKBIRD_ID+' hold '+key);
 assert.equal(now.rakutenIdentityHold,true);
 assert.equal(now.rakutenSearchTerm,INKBIRD_SEARCH);
 old.rakutenSearchTerm=INKBIRD_SEARCH;
 old.rakutenIdentityHold=true;
 for(const key of RAKUTEN_FEED_KEYS)old[key]=now[key];
}
// Only these feed-owned fields can advance. All identity/search/safety fields
// continue to be checked against the historical fixtures by the calling suites.
export const RAKUTEN_FEED_KEYS=Object.freeze(['rakutenLastUpdated','rakutenUrl','rakutenStatus','rakutenItemCode','rakutenPrice','rakutenShop','rakutenConfidence','rakutenImageUrl']);
const REPOSITORY='gagalife04291225-lab/kame-life-guide-';
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const productsAt=(root,sha)=>JSON.parse(JSON.stringify(vm.runInNewContext(git(root,'show',sha+':data/products.js')+'\nPRODUCTS;')));
function commit(root,sha){
 assert.match(sha??'',/^[0-9a-f]{40}$/, 'Expected a complete trusted baseline SHA, not a candidate ref');
 assert.equal(git(root,'rev-parse',sha+'^{commit}'),sha,'Baseline commit unavailable');
 return sha;
}
function ancestor(root,a,b){
 try{git(root,'merge-base','--is-ancestor',a,b);}catch{throw new Error('Trusted baseline is not an ancestor: '+a+' -> '+b);}
}
function onlyFeedChanges(root,base,generated){
 const a=productsAt(root,base),b=productsAt(root,generated);
 assert.deepEqual(Object.keys(a),Object.keys(b),'Generated feed changed product membership');
 for(const id of Object.keys(a)){
  for(const key of RAKUTEN_FEED_KEYS){delete a[id][key];delete b[id][key];}
  assert.deepEqual(a[id],b[id],id+' generated update changed a non-feed field');
 }
 const paths=git(root,'diff','--name-only',base,generated).split('\n').filter(Boolean);
 assert.ok(paths.every(p=>['data/products.js','data/rakuten-diag.json','data/cost-figures.json'].includes(p)||p.endsWith('.html')),'Generated commit changed non-generated files');
 if(paths.includes('data/cost-figures.json')) verifyRakutenCostLedger(root,base,generated);
}

// GitHub event JSON is supplied by the runner, not by the candidate tree. Local
// runs trust the fetched origin/main ref. No fallback to HEAD, newest bot-looking
// subject/author, candidate contents, or a moving date-based pin is permitted.
export function resolveRakutenBaseline(root,env=process.env){
 assert.equal(git(root,'rev-parse','--is-shallow-repository'),'false','Rakuten baseline requires full Git history; fetch --unshallow (CI fetch-depth: 0)');
 let published;
 try{published=git(root,'rev-parse','refs/remotes/origin/main^{commit}');}
 catch{throw new Error('Missing trusted origin/main; fetch the upstream main branch before running offline checks');}
 const head=git(root,'rev-parse','HEAD');
 const generated=env.KLG_RAKUTEN_GENERATED_REF;
 let ref;
 if(env.GITHUB_ACTIONS==='true'){
  assert.equal(env.GITHUB_REPOSITORY,REPOSITORY,'Unexpected repository for trusted baseline');
  assert.ok(env.GITHUB_EVENT_PATH,'Missing GitHub event file');
  const event=JSON.parse(readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
  assert.equal(event.repository?.full_name,REPOSITORY,'Event repository mismatch');
  assert.equal(event.repository?.default_branch,'main','Unexpected default branch');
  if(generated){
   // Only the scheduled generator's reconcile child may compare the merge to
   // its captured pre-merge output. A PR cannot opt into this route.
   assert.ok(['schedule','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME),'Generated baseline unavailable for this event');
   assert.equal(env.GITHUB_WORKFLOW_REF,REPOSITORY+'/.github/workflows/rakuten-sync.yml@refs/heads/main','Not the trusted generator workflow');
   assert.equal(env.GITHUB_REF,'refs/heads/main');
   ref=commit(root,generated);
   const base=commit(root,env.KLG_RAKUTEN_GENERATED_BASE);
   assert.equal(git(root,'show','-s','--format=%P',ref),base,'Generated baseline must be the captured single-parent commit');
   ancestor(root,base,published);ancestor(root,ref,head);
   assert.notEqual(ref,head,'Reconcile baseline must predate the merged candidate');
   onlyFeedChanges(root,base,ref);
  }else if(env.GITHUB_EVENT_NAME==='pull_request'){
   assert.equal(event.pull_request?.base?.repo?.full_name,REPOSITORY);
   assert.equal(event.pull_request?.base?.ref,'main');
   ref=commit(root,event.pull_request.base.sha);
   ancestor(root,ref,published);ancestor(root,ref,head);
  }else if(env.GITHUB_EVENT_NAME==='push'){
   assert.equal(event.ref,'refs/heads/main');
   const before=commit(root,event.before),after=commit(root,event.after);
   assert.equal(after,env.GITHUB_SHA);assert.equal(after,head);
   ancestor(root,before,after);ancestor(root,after,published);
   // A bot author string alone is not proof. Require the runner actor and
   // webhook sender as well, then restrict the entire product delta to feed.
   if(env.GITHUB_ACTOR==='github-actions[bot]'&&event.sender?.login==='github-actions[bot]'&&event.sender?.type==='Bot'){
    onlyFeedChanges(root,before,after);ref=after;
   }else ref=before;
  }else if(env.GITHUB_EVENT_NAME==='workflow_dispatch'){
   assert.equal(env.GITHUB_REF,'refs/heads/main','Manual checks must target main');
   ref=commit(root,env.GITHUB_SHA);ancestor(root,ref,published);ancestor(root,ref,head);
  }else{
   // Non-generator scheduled checks must use an already-published ancestor.
   assert.equal(env.GITHUB_EVENT_NAME,'schedule','Unsupported CI event for baseline');
   ref=git(root,'merge-base',published,head);
  }
 }else{
  assert.ok(!generated&&!env.KLG_RAKUTEN_GENERATED_BASE,'Generated baseline requires the trusted GitHub generator context');
  ref=git(root,'merge-base',published,head);
 }
 return commit(root,ref);
}

export function applyCommittedRakutenSync(before,after,root){
 const ref=resolveRakutenBaseline(root);
 const committed=productsAt(root,ref);
 assert.deepEqual(Object.keys(committed),Object.keys(before));
 assert.deepEqual(Object.keys(after),Object.keys(before));
 applyReviewedInkbirdHold(before,after);
 applyReviewedThermoProTp49(before,after);
 applyReviewedRakutenWithdrawal(before,after);
 applyReviewedTank60Offer(before,after);
 applyReviewedEheim2217(before,after);
 applyReviewedReptominCopy(before,after);
 for(const [id,product] of Object.entries(before))for(const key of RAKUTEN_FEED_KEYS){
  // The exact hold was validated above; all other products remain pinned to the trusted feed.
  if(id===INKBIRD_ID||id===THERMOPRO_ID||id===TANK60_ID||NO_RAKUTEN_IDS.includes(id))continue;
  const pinned=committed[id],actual=after[id];
  assert.equal(Object.hasOwn(actual,key),Object.hasOwn(pinned,key),id+' committed feed presence '+key);
  assert.deepEqual(actual[key],pinned[key],id+' committed feed '+key);
  if(Object.hasOwn(pinned,key))product[key]=pinned[key];
  else delete product[key];
 }
}
