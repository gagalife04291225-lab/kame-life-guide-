#!/usr/bin/env node
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { collectCatalog } from './audit-asin.mjs';

const TAG='kamelife090e-22';
const MARKET='www.amazon.co.jp';
const IDS=/^[A-Z0-9]{10}$/;
const TOKEN='https://api.amazon.co.jp/auth/o2/token';
const ITEMS='https://creatorsapi.amazon/catalog/v1/getItems';
const RES=['itemInfo.title','itemInfo.productInfo','itemInfo.manufactureInfo',
  'images.primary.medium','images.primary.large','offersV2.listings.availability'];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const norm=v=>String(v??'').normalize('NFKC').toLowerCase();
const squeeze=v=>norm(v).replace(/[^a-z0-9\p{L}]/gu,'');
const models=v=>[...new Set([...norm(v).matchAll(/(?<![a-z0-9])([a-z]{1,7}[- ]\d{2,6}[a-z]?)(?![a-z0-9])/g)].map(x=>squeeze(x[1])))];
function amounts(v) {
  const s=norm(v).replace(/グラム/g,'g').replace(/リットル/g,'l').replace(/ミリl/g,'ml').replace(/ミリリットル/g,'ml');
  // Consume complete dimension tuples before reading scalar sizes or pack counts.
  // An axis without its own unit uses the tuple's final unit.
  const out={mass:new Set(),volume:new Set(),power:new Set(),size:new Set(),dimensions:new Set(),pack:new Set()};
  const scalar=s.replace(/(?<![\da-z.])(?:\d+(?:\.\d+)?\s*(?:cm|mm)?\s*[×x]\s*){1,2}\d+(?:\.\d+)?\s*(cm|mm)(?![a-z])/g,(tuple,defaultUnit)=>{
    const axes=[...tuple.matchAll(/(\d+(?:\.\d+)?)\s*(cm|mm)?/g)]
      .map(([,n,u])=>Number(n)/((u??defaultUnit)==='mm'?10:1));
    out.size.add(axes[0]);
    out.dimensions.add(axes.join('×'));
    return ' ';
  });
  for(const m of scalar.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)\s*(kg|g|ml|l|w|cm|mm)(?![a-z])/g)){
    const [n,u]=[Number(m[1]),m[2]];
    const k=({kg:'mass',g:'mass',ml:'volume',l:'volume',w:'power',cm:'size',mm:'size'})[u];
    out[k].add(u==='mm'?n/10:n*(['kg','l'].includes(u)?1000:1));
  }
  for(const m of scalar.matchAll(/(?:[×x]\s*(\d+)(?![\d.]|\s*(?:kg|g|ml|l|w|cm|mm))|(?<!\d)(\d+)\s*(?:個|袋|本|パック|枚)(?:セット|入り|入))/g))
    out.pack.add(Number(m[1]??m[2]));
  return out;
}
function compare(expected,title,size,model,unit='') {
  const a=squeeze(expected), b=squeeze(title);
  if(a.length<5||!b)return ['no_name_evidence'];
  const spec=amounts(expected), titleSpec=amounts(title), optionSpec=amounts(size), metaSpec=amounts(unit);
  const flags=[];
  for(const [k,values] of Object.entries(spec)){
    if(!values.size) {
      if(k==='pack'&&[...titleSpec.pack,...optionSpec.pack].some(n=>n>1)) flags.push('pack_review');
      continue;
    }
    if(!titleSpec[k].size&&!optionSpec[k].size){flags.push(k+'_unconfirmed');}
    if(titleSpec[k].size && [...values].some(v=>!titleSpec[k].has(v))) flags.push(k+'_review');
    if(optionSpec[k].size && [...values].some(v=>!optionSpec[k].has(v))) flags.push(k+'_size_review');
    // Catalog metadata can contradict the selected variant. Flag it; never
    // infer the site is wrong or replace a link from metadata alone.
    if(metaSpec[k].size&&[...values].some(v=>!metaSpec[k].has(v)))flags.push(k+'_metadata_review');
  }
  const expectedModel=models(expected), actualModel=models(title+' '+model);
  if(expectedModel.length&&expectedModel.some(m=>!actualModel.includes(m)&&!b.includes(m))) flags.push('model_review');
  if(!b.includes(a)&&!a.includes(b)) flags.push('name_review');
  return [...new Set(flags)];
}
function validLink(raw,id) {
  try{
    const u=new URL(raw);
    return u.origin==='https://'+MARKET&&!u.username&&!u.password&&
      ['/dp/'+id,'/dp/'+id+'/','/gp/product/'+id,'/gp/product/'+id+'/'].includes(u.pathname)&&
      u.searchParams.getAll('tag').length===1&&u.searchParams.get('tag')===TAG;
  }catch{return false;}
}
function validPhoto(raw) {
  try{
    const u=new URL(raw);
    return u.origin==='https://m.media-amazon.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&
      /^\/images\/I\/[\w%+.,-]+\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname);
  }catch{return false;}
}
function classify(product,item) {
  const flags=new Set();
  const info=item.itemInfo??{}, variant=info.productInfo??{};
  const title=typeof info.title?.displayValue==='string'?info.title.displayValue:'';
  const size=typeof variant.size?.displayValue==='string'?variant.size.displayValue:'';
  const model=info.manufactureInfo?.model?.displayValue??'';
  const count=variant.unitCount;
  const unit=typeof count?.displayValue==='number'&&typeof count?.unit==='string'?count.displayValue+' '+count.unit:'';
  if(!validLink(item.detailPageURL??item.detailPageUrl,product.asin))flags.add('link_review');
  const selected=[item.images?.primary?.medium?.url,item.images?.primary?.large?.url];
  if(!selected.some(validPhoto)) flags.add(selected.some(v=>v!=null)?'photo_url_review':'no_photo_returned');
  const offers=Array.isArray(item.offersV2?.listings)?item.offersV2.listings:[];
  const state=offers.map(x=>norm(x?.availability?.type).replace(/_/g,''));
  if(!state.some(x=>['instock','instockscarce'].includes(x))){
    flags.add(!state.length?'no_offer_returned':state.every(x=>['outofstock','unavailable'].includes(x))?
      'no_in_stock_offer_returned':'availability_unconfirmed');
  }
  const named=product.placements.filter(p=>p.name);
  if(!named.length||!title)flags.add('no_name_evidence');
  let labelsReviewed=0;
  for(const p of named){
    const issues=compare(p.name,title,size,model,unit);
    if(issues.length) labelsReviewed++;
    for(const flag of issues) flags.add(flag);
  }
  return {flags:[...flags].sort(),labelsReviewed,named:named.length};
}
// Record only closed-set reason codes, never the service's message/body.
function errorLabel(j) {
  const reason=new Set(['associatenoteligible','authorizationfailed','invalidassociate','invalidpartnertag',
    'invalidtoken','tokenexpired','invalidissuer','missingclaim','missingkeyid','unsupportedclient','invalidclient',
    'missingcredential','unknownoperation','cannotparse','fieldvalidationfailed']);
  const type=new Set(['accessdeniedexception','unauthorizedexception','validationexception',
    'resourcenotfoundexception','throttleexception','internalserverexception']);
  const v=x=>typeof x==='string'?x.split('#').at(-1).toLowerCase():'';
  const look=values=>values.map(v);
  return look([j?.reason,j?.errors?.[0]?.reason,j?.errors?.[0]?.code,j?.code,j?.errorCode]).find(x=>reason.has(x))??
    look([j?.type,j?.__type,j?.errors?.[0]?.type,j?.errors?.[0]?.code,j?.code,j?.error]).find(x=>type.has(x))??'';
}
async function post(url,body,headers={}) {
  const r=await fetch(url,{method:'POST',redirect:'error',headers:{'Content-Type':'application/json',...headers},
    body:JSON.stringify(body),signal:AbortSignal.timeout(13000)});
  if(!r.ok){
    let code='';
    try{
      const j=await r.json();
      code=errorLabel(j);
    }catch{}
    return {status:r.status,code};
  }
  return {status:r.status,data:await r.json()};
}
async function run(catalog,env,sleep=wait,request=post) {
  const p=catalog.products;
  if(!p.length||p.length>400||new Set(p.map(x=>x.asin)).size!==p.length||p.some(x=>!IDS.test(x.asin)))
    return {blocker:'inventory_invalid',items:[]};
  if(!env.AMAZON_CREATORS_CREDENTIAL_ID||!env.AMAZON_CREATORS_CREDENTIAL_SECRET||env.AMAZON_CREATORS_CREDENTIAL_VERSION!=='3.3')
    return {blocker:'credentials_missing_or_version',items:[]};
  let token;
  try{token=await request(TOKEN,{grant_type:'client_credentials',client_id:env.AMAZON_CREATORS_CREDENTIAL_ID,
    client_secret:env.AMAZON_CREATORS_CREDENTIAL_SECRET,scope:'creatorsapi::default'});}
  catch{return {blocker:'auth_transport',items:[]};}
  if(token.status!==200||typeof token.data?.access_token!=='string'||!token.data.access_token)
    return {blocker:token.status===200?'auth_invalid_response':'auth_http_'+token.status,items:[]};
  const items=[];
  let blocker=null;
  for(let i=0;i<p.length;i+=10){
    const batch=p.slice(i,i+10);
    if(blocker){for(const x of batch)items.push({id:x.asin,flags:['not_checked_after_failure']});continue;}
    if(i)await sleep(2500);
    let resp;
    try{resp=await request(ITEMS,{itemIds:batch.map(x=>x.asin),itemIdType:'ASIN',marketplace:MARKET,partnerTag:TAG,
      resources:RES},{Authorization:'Bearer '+token.data.access_token,'x-marketplace':MARKET});}
    catch{resp={status:0};}
    if(resp.status!==200){
      for(const x of batch)items.push({id:x.asin,flags:['batch_not_verified']});
      if([401,403,429].includes(resp.status)){
        blocker='catalog_http_'+resp.status+(resp.code?'_'+resp.code:'');
        // One reduced resource request distinguishes a rejected resource
        // combination from general access, without continuing the catalog.
        if(resp.status===403&&i===0&&!['associatenoteligible','authorizationfailed'].includes(resp.code)){
          try{
            const probe=await request(ITEMS,{itemIds:[p.some(x=>x.asin==='B000NGQZU0')?'B000NGQZU0':batch[0].asin],itemIdType:'ASIN',marketplace:MARKET,
              partnerTag:TAG,resources:['images.primary.medium']},
              {Authorization:'Bearer '+token.data.access_token,'x-marketplace':MARKET});
            blocker+='__minimal_http_'+probe.status+(probe.code?'_'+probe.code:'');
          }catch{blocker+='__minimal_transport';}
        }
      }
      else if(resp.status===0)blocker='catalog_transport';
      continue;
    }
    const records=resp.data?.itemsResult?.items??resp.data?.itemResults?.items;
    const errors=resp.data?.errors??resp.data?.itemsResult?.errors??[];
    const allowed=new Set(batch.map(x=>x.asin));
    if((!Array.isArray(records)&&!Array.isArray(errors))||
      (records!=null&&!Array.isArray(records))||!Array.isArray(errors)||
      (!records?.length&&!errors.length)||
      new Set((records??[]).map(x=>x?.asin)).size!==(records??[]).length||
      (records??[]).some(x=>!allowed.has(x?.asin))){
      for(const x of batch)items.push({id:x.asin,flags:['batch_not_verified']});
      continue;
    }
    const found=new Map((records??[]).map(x=>[x.asin,x]));
    for(const x of batch){
      const hit=found.get(x.asin);
      items.push(hit?{id:x.asin,...classify(x,hit)}:{id:x.asin,flags:['not_returned_by_api']});
    }
  }
  return {items,blocker};
}
function render(catalog,result) {
  const counts={};
  for(const i of result.items)for(const f of i.flags)counts[f]=(counts[f]??0)+1;
  const checked=result.items.filter(x=>typeof x.named==='number').length;
  const technical=result.items.filter(x=>x.flags.some(f=>['batch_not_verified','not_checked_after_failure'].includes(f))).length;
  const missing=counts.not_returned_by_api??0;
  const state=result.blocker||technical||result.items.length!==catalog.products.length?'INCOMPLETE':
    result.items.some(x=>x.flags.length)||catalog.literalSearchLinks?'REVIEW':'NO_FLAGS_FOUND';
  const summary={state,sourceIds:catalog.products.length,checked,notReturned:missing,technical,
    literalSearchLinks:catalog.literalSearchLinks,flags:counts,blocker:result.blocker??null};
  // Counts, the site's existing ASINs, and derived flags only. Do not write
  // Amazon titles, prices, stock strings, URLs, images, secrets or raw JSON.
  const report=['CATALOG_DAILY '+JSON.stringify(summary),...result.items.filter(x=>x.flags.length).map(x=>
    'CATALOG_REVIEW '+x.id+' '+x.flags.join(','))].join('\n')+'\n';
  return {summary,report};
}

if(process.argv.includes('--test')){
  const asin='B0ABCDE123';
  const catalog={products:[{asin,placements:[{file:'test.html',name:'テトラ フード 80g'}]}],literalSearchLinks:0};
  const item={asin,detailPageURL:'https://www.amazon.co.jp/dp/'+asin+'?tag='+TAG,
    itemInfo:{title:{displayValue:'テトラ フード 80G'},productInfo:{size:{displayValue:'80g'}}},
    offersV2:{listings:[{availability:{type:'IN_STOCK'}}]},
    images:{primary:{medium:{url:'https://m.media-amazon.com/images/I/demo.jpg'}}}};
  assert.deepEqual(classify(catalog.products[0],item).flags,[]);
  assert(compare('餌 280g','餌 260g','','').includes('mass_review'));
  assert(compare('フード 12g×3個','フード 12g×1個','','').includes('pack_review'));
  assert(compare('テトラ フード 80g','テトラ フード 80g','80g','','60 g').includes('mass_metadata_review'));
  assert(compare('テトラ フード 80g','テトラ フード 80g','60g','').includes('mass_size_review'));
  assert(compare('餌 12g×3個','餌 12g','12g×1個','').includes('pack_size_review'));
  assert.deepEqual([...amounts('120×45×45cm').pack],[]);
  assert.deepEqual([...amounts('120×45×45cm 2個入り').pack],[2]);
  assert.deepEqual([...amounts('200g×6').pack],[6]);
  assert.deepEqual([...amounts('餌 200g × 6袋入り').pack],[6]);
  assert.deepEqual([...amounts('120×45×45cm').dimensions],['120×45×45']);
  assert.deepEqual([...amounts('120cm × 450 mm × 45cm').dimensions],['120×45×45']);
  assert(!compare('水槽 120×45×45cm','水槽 120cm×45cm×45cm','120×45×45cm','').some(f=>/^(size|dimensions|pack)/.test(f)));
  assert(compare('水槽 120×45×45cm','水槽 120×45×45cm','90×45×45cm','').includes('size_size_review'));
  assert(compare('水槽 120×45×45cm','水槽 120×45×45cm','120×45×60cm','').includes('dimensions_size_review'));
  assert(compare('水槽 120cm','水槽 90×120×45cm','','').includes('size_review'));
  assert.equal(errorLabel({type:'AccessDeniedException',reason:'AssociateNotEligible'}),'associatenoteligible');
  assert.equal(errorLabel({type:'AccessDeniedException',reason:'AuthorizationFailed'}),'authorizationfailed');
  assert.equal(errorLabel({type:'AccessDeniedException',reason:'unexpected private text'}),'accessdeniedexception');
  assert.equal(errorLabel({message:'unexpected private text'}),'');
  assert(compare('フィルター AT-50','フィルター AT-75','','AT-75').includes('model_review'));
  assert(classify(catalog.products[0],{...item,offersV2:undefined}).flags.includes('no_offer_returned'));
  assert(classify(catalog.products[0],{...item,images:undefined}).flags.includes('no_photo_returned'));
  assert(classify(catalog.products[0],{...item,detailPageURL:'https://example.com'}).flags.includes('link_review'));
  const env={AMAZON_CREATORS_CREDENTIAL_ID:'mock_private_id',AMAZON_CREATORS_CREDENTIAL_SECRET:'mock_private_secret',AMAZON_CREATORS_CREDENTIAL_VERSION:'3.3'};
  const api=(status=200,data={itemsResult:{items:[item]}})=>async (url)=>url===TOKEN?{status:200,data:{access_token:'mock'}}:{status,data};
  const good=render(catalog,await run(catalog,env,async()=>{},api()));
  assert.equal(good.summary.state,'NO_FLAGS_FOUND');
  assert(!good.report.includes('demo.jpg')&&!good.report.includes('mock_private'));
  assert.equal(render(catalog,await run(catalog,env,async()=>{},api(403))).summary.state,'INCOMPLETE');
  assert.equal(render(catalog,await run(catalog,env,async()=>{},api(200,{errors:[{code:'ItemNotAccessible'}]}))).summary.notReturned,1);
  assert.equal(render(catalog,await run(catalog,env,async()=>{},api(200,{itemsResult:{items:[item,item]}}))).summary.technical,1);
  assert.equal(render(catalog,await run(catalog,{},async()=>{},api())).summary.state,'INCOMPLETE');
  const live=collectCatalog();
  assert(live.products.length>100&&live.products.some(x=>x.asin==='B00BR05SFO'));
  console.log('Catalog audit offline checks passed; source IDs='+live.products.length+'; literal search links='+live.literalSearchLinks);
}else{
  try{
    const c=collectCatalog(),{summary,report}=render(c,await run(c,process.env));
    process.stdout.write(report);
    if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,'## Amazon JP catalog checks\n\n'+
      'State: '+summary.state+' | source IDs: '+summary.sourceIds+' | catalog rows: '+summary.checked+
      ' | not returned: '+summary.notReturned+' | literal search links (not exact IDs): '+summary.literalSearchLinks+'\n');
    if(summary.state==='INCOMPLETE')process.exitCode=2;
  }catch{
    console.error('CATALOG_DAILY_ERROR catalog_validation_or_execution');
    process.exitCode=2;
  }
}
