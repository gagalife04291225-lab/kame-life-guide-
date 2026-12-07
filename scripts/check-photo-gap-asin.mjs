import assert from 'node:assert/strict';
const ids=["B0002AQDJK","B000BQ599A","B000N5O6WA","B000NGQZU0","B000V2AE58","B0012UO6Q6","B0012USSE2","B0014FIOLM","B0014FKJNS","B001BDE6HS","B001OCBJX0","B001OVBEEK","B001WAVT4S","B0027QM5JO","B002FBISEC","B002JIEPMU","B002NEZMIG","B002OCNJXM","B002S152LG","B002S1ROSU","B002SGX79U","B003A2JS76","B0042L2I58","B0043AV14W","B0043AYZL8","B0043B0AU2","B0043B0EAI","B0043B2AJQ","B0043B3ZJ0","B0043UN3X4","B004EI24C6","B004EI50PY","B004EI8ZNS","B004EI90O6","B004EIAQMG","B004EIASU6","B004FLGIGK","B004FZ99HG","B004GK68HE","B004HH8HDY","B004HT2ZTO","B004HXU0OM","B004HXXKLM","B004IGXYX2","B004IH1VOK","B004IH1VRC","B004J2G6XK","B004KUYSH2","B004LE7HWK","B004LODIDM","B004MGNCSK","B004NRABB4","B004OHL3QK","B004PQKHG2","B004PQMP44","B004WH8YBO","B004WI1I02","B004WI1I1G","B004WI233I","B004WI234M","B005G0OUSW","B005J94WEM","B005J951MY","B005SYPZXU","B0075LQ5EM","B0089YAKHC","B00A8RI8TK","B00AQU8GF0","B00AQU8HAO","B00B34U2JQ","B00BBR33ZK","B00BBRG4YW","B00BF91PYA","B00BF91PYK","B00BF91SQK","B00BF91SU6","B00BF91T00","B00BJQ50HC","B00BKULMIS","B00BR05SFO","B00BUFVR56","B00CBXJYBA","B00CBXJZF0","B00CX9G5DM","B00D1FXI2I","B00D6DRSK8","B00E0GLA04","B00E0GLJAK","B00E0GLLKI","B00E0GLQPI","B00E0GLY96","B00E0GM8JG","B00E0GMHEM","B00E0GMQAM","B00FJDV6QU","B00GN5RFWM","B00I0MM9MC","B00IICNLSU","B00J58ROJS","B00JGLKPFE","B00JZFJ5LQ","B00JZFJ5R0","B00M2P5DIK","B00N3MZ88G","B00O0QM6H0","B00O0QMK2Q","B00XA2MG8Y","B00XVP3TPO","B015ZDLRXU","B016B0MXVQ","B01BXVIHRM","B01F654UHM","B01FI29HW6","B01FI29ID4","B01GTF8ZVK","B01KLHZOWA","B01M3QC51M","B06XC8YK4Y","B075VM8C5P","B076MDP7WD","B077N2ZDLN","B078B7V1ZJ","B079L7M5RW","B07B4VTBFX","B07B4WJYZW","B07B8J9FYS","B07BB7PX5Z","B07BBJ8G6Q","B07BBMVJ6H","B07CQPH6RN","B07DJFGVBY","B07F3L16ZR","B07F3PG28G","B07F3Q7L3Y","B07F3QBSP1","B07F3RVTXP","B07F3SR326","B07F49T8N2","B07FHLTXQQ","B07FHM2YKH","B07PD2PCMK","B07PGZN9CF","B07THMF6Q2","B07TYN8584","B07ZMC69P7","B084ZLQG81","B084ZY19Q3","B0851DNPXX","B0858Y7XJX","B088X2HCGG","B08L9JRQ2D","B08W2ZKT94","B08W2ZMX45","B08W314BWC","B08XBQDYM2","B08XYJKX15","B09129F675","B093CX3Z1K","B097MTYVRZ","B09CLYQVYR","B09DNYMXTP","B09KLRGC1Y","B09M2LVBYG","B09QH9315W","B09SYVP95T","B09T96TPHJ","B09TF5S9FR","B09TF6B5P4","B09VCJP5SK","B09YYPLCV3","B0B4CBBXP6","B0BDD1V7G5","B0BJV8CWRC","B0BLM2HRB7","B0BMKZGZQ1","B0BN76YBM8","B0BSND3GBP","B0BY5WMMHG","B0BZVLB6R4","B0CDLG5XF3","B0CJM4TL3Q","B0CKBKF2ZH","B0CNJHP5YW","B0CSSLGH2C","B0D13VZGQD","B0D91YBQZR","B0DF2SJMCJ","B0DH1Z6T3H","B0DJP5JRNP","B0DXZW2XGT","B0F31W16SZ","B0F31WDH5C","B0F31WW4Q2","B0F31XT1KJ","B0F6JWRMSL","B0GL24CTBF","B0GN1MFFPD"];
const mock=process.argv.includes('--simulate');
const tag='kamelife090e-22';
const asin=/^[A-Z0-9]{10}$/;
ids.push('B00167XQLG','B00CB8KY78','B00BF91Q1W');assert.equal(new Set(ids).size,ids.length);assert.ok(ids.every(x=>asin.test(x)));
const header={'Content-Type':'application/json'};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const tokenUrl='https://api.amazon.co.jp/auth/o2/token', itemsUrl='https://creatorsapi.amazon/catalog/v1/getItems';
async function post(url,body,headers={}){
 assert.ok(url===tokenUrl||url===itemsUrl);
 const o=await fetch(url,{method:'POST',headers:{...header,...headers},body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(14000)});
 if(!o.ok){await o.body?.cancel();return {http:o.status};}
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