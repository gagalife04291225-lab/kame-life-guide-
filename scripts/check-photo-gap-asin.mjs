import assert from 'node:assert/strict';
const ids=['B000NGQZU0'];
const rules={};
const header={'Content-Type':'application/json'};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const tokenUrl='https://api.amazon.co.jp/auth/o2/token', itemsUrl='https://creatorsapi.amazon/catalog/v1/getItems';
async function post(url,body,headers={}){
 assert.ok(url===tokenUrl||url===itemsUrl);
 const o=await fetch(url,{method:'POST',headers:{...header,...headers},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(14000)});
 if(!o.ok){
  const body=await o.json().catch(()=>({}));
  const facts=[body.type,body.code,body.error,body.message,...(Array.isArray(body.errors)?body.errors.flatMap(e=>[e.code,e.message]):[])].filter(x=>typeof x==='string').join(' ');
  const codes=['AssociateNotEligible','AccessDenied','InvalidAssociate','InvalidPartnerTag','InvalidToken','Forbidden','ExpiredToken','Unauthorized','TooManyRequests','InvalidSignature','InvalidClient','SubscriptionRequired'];
  const matched=codes.filter(c=>facts.toLowerCase().includes(c.toLowerCase()));
  const flags={eligibility:/not eligible|ineligible|qualifying sales|qualified sales|資格|eligible associate/i.test(facts),partnerTag:/partner tag|partnerTag|tracking id/i.test(facts),credentials:/credential|invalid token/i.test(facts),accessDenied:/access denied|accessdenied/i.test(facts)};
  console.log('OFFICIAL_STATUS',o.status,JSON.stringify(matched),JSON.stringify(flags));
  return {http:o.status};
 }
 return {http:o.status,body:await o.json()};
}
function validImage(raw){
 try{const u=new URL(raw);return u.origin==='https://m.media-amazon.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/images\/I\/[\w%+.,-]+\.(?:jpg|jpeg|png|webp)$/i.test(u.pathname);}catch{return false;}
}
function validLink(raw,id){
 try{const u=new URL(raw);return u.origin==='https://www.amazon.co.jp'&&!u.username&&!u.password&&['/dp/'+id,'/dp/'+id+'/','/gp/product/'+id,'/gp/product/'+id+'/'].includes(u.pathname)&&u.searchParams.getAll('tag').length===1&&u.searchParams.get('tag')===tag;}catch{return false;}
}
const rules={"B0BDD1V7G5": ["biwingarden", "カトルボーン", "ホルダー"], "B0F31WW4Q2": ["レプトミン", "大粒", "200g"], "B00E0GMQAM": ["カメプロス", "200g"], "B00O0QM6H0": ["タートルバンク", "m"], "B0CZ42FLXM": ["inkbird", "ibs-th3", "plus"], "B09T96TPHJ": ["arcadia|アーケディア|アルカディア", "t5", "6%", "24w"], "B00BUFVR56": ["レプティランプボウル|repti ramp", "lg|large|rrb-11"], "B00167XQLG": ["レプティランプボウル|repti ramp", "lg|large|rrb-11"], "B004HH8HDY": ["kc-1200lt"], "B09KLRGC1Y": ["inkbird", "bluetooth", "水温|水槽"], "B002S152LG": ["2213", "ろ材"], "B002OCNJXM": ["2215", "ろ材"], "B01F654UHM": ["コルク|cork", "ラウンド|round", "3"], "B0CDLG5XF3": ["takimi", "120", "60"], "B0DF2SJMCJ": ["リクガメ", "907g"], "B07TYN8584": ["thermopro", "tp49|tp-49"], "B07PGZN9CF": ["フォレストバーク", "8.8l"], "B00FJDV6QU": ["ベジー|veggie", "170g|6oz"], "B0BMKZGZQ1": ["セラミック", "100w", "カバー"], "B005J94WEM": ["ヤシガラ", "細目", "8l"], "B00BF91SU6": ["グラステラリウム", "9030"], "B0CJM4TL3Q": ["赤玉土", "小粒", "14l"], "B09TF6B5P4": ["mr600bkst-n"], "B000NGQZU0": ["レプトフィルター", "10i"], "B00XVP3TPO": ["大磯砂", "2.4kg"], "B00E0GLQPI": ["サングロー", "150w"], "B06XC8YK4Y": ["デザートソイル", "2kg"], "B09VCJP5SK": ["温度計", "非接触"], "B0858Y7XJX": ["ソラリウム", "50w"], "B00BF91Q1W": ["uvb100", "26w"], "B00BF91SQK": ["グラステラリウム", "6030"], "B00CB8KY78": ["グラステラリウム", "6030"]};
const fold=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[\s‐−－-]+/g,'');
const verdict=new Map();
const counts={photo:0,no_photo:0,link_review:0,not_returned:0,request_failed:0};
function mark(id,state){assert.ok(!verdict.has(id));verdict.set(id,state);counts[state]++;}
try{
 const credentials=process.env;
 if(!mock&&(!credentials.AMAZON_CREATORS_CREDENTIAL_ID||!credentials.AMAZON_CREATORS_CREDENTIAL_SECRET||credentials.AMAZON_CREATORS_CREDENTIAL_VERSION!=='3.3'))throw Error('version_or_credentials');
 const t=mock?{http:200,body:{access_token:'mock'}}:await post(tokenUrl,{grant_type:'client_credentials',client_id:credentials.AMAZON_CREATORS_CREDENTIAL_ID,client_secret:credentials.AMAZON_CREATORS_CREDENTIAL_SECRET,scope:'creatorsapi::default'});
 if(t.http!==200||typeof t.body?.access_token!=='string')throw Error('amazon_auth_http_'+t.http);
 let stopped=false;
 for(let i=0;i<ids.length;i+=10){
  const batch=ids.slice(i,i+10);
  if(stopped){for(const id of batch)mark(id,'request_failed');continue;}
  if(!mock&&i)await wait(2500);
  let res;
  try{
   res=mock?{http:200,body:{itemsResult:{items:batch.slice(0,Math.max(0,batch.length-1)).map((id,j)=>({asin:id,detailPageURL:'https://www.amazon.co.jp/dp/'+id+'?tag='+tag,images:j?{primary:{large:{url:'https://m.media-amazon.com/images/I/simulation.jpg'}}}:null}))}}}:
   await post(itemsUrl,{itemIds:batch,itemIdType:'ASIN',marketplace:'www.amazon.co.jp',partnerTag:tag,resources:['images.primary.large','images.primary.medium','itemInfo.title']},{Authorization:'Bearer '+t.body.access_token,'x-marketplace':'www.amazon.co.jp'});
  }catch{for(const id of batch)mark(id,'request_failed');continue;}
  if([401,403,429].includes(res.http))stopped=true;
  if(res.http!==200){ console.log('BATCH_HTTP '+res.http+' items='+batch.length);for(const id of batch)mark(id,'request_failed');continue;}
  const items=res.body?.itemsResult?.items??res.body?.itemResults?.items;
  if(!Array.isArray(items)||new Set(items.map(x=>x?.asin)).size!==items.length||items.some(x=>!batch.includes(x?.asin))){for(const id of batch)mark(id,'request_failed');continue;}
  const byId=new Map(items.map(row=>[row.asin,row]));
  for(const id of batch){
   const row=byId.get(id);
   if(!mock && rules[id]){
    const title=fold(row?.itemInfo?.title?.displayValue);
    const hit=rules[id].map(group=>group.split('|').some(t=>title.includes(fold(t))));
    console.log('IDENTITY_FLAGS '+id+' '+hit.map(Number).join(''));
   }
   mark(id,!row?'not_returned':!validLink(row.detailPageURL??row.detailPageUrl,id)?'link_review':[row.images?.primary?.large?.url,row.images?.primary?.medium?.url].some(validImage)?'photo':'no_photo');
  }
 }
 assert.equal(verdict.size,ids.length);
 console.log('CATALOG_SUMMARY '+JSON.stringify(counts));
 // ASINs already occur publicly in the unpublished source draft; never output service data.
 if(!mock)for(const [id,state] of verdict)console.log('CATALOG_ASIN '+id+' '+state);
 if(counts.request_failed)process.exitCode=2;
}catch(e){
 const m=String(e?.message??'');
 console.error('CATALOG_ERROR '+(/^(?:version_or_credentials|amazon_auth_http_[1-5]\d\d)$/.test(m)?m:'request_or_validation'));
 process.exitCode=1;
}