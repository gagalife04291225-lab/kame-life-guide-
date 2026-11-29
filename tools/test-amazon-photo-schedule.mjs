import assert from 'node:assert/strict';
import worker,{refresh} from '../workers/amazon-product-images/src/index.mjs';

const hour=3600000;
const start=Date.parse('2026-11-29T18:17:00Z');
const source=Array.from({length:240},(_,i)=>'B'+String(i).padStart(9,'0'));
for(const count of [195,240]){
  const approved=source.slice(0,count);
  const daily=new Map();
  for(let h=0;h<24;h++){
    const rows=new Set();
    const observed=new Set();
    const scheduledTime=start+h*hour;
    let now=scheduledTime+hour, calls=0;
    let throttles=0;
    const env={
      KLG_IMAGE_REFRESH_MODE:'hourly-shards',
      KLG_APPROVED_ASINS:(h%2?[...approved].reverse():approved).join(' '),
      KLG_CREATORS_CLIENT_ID:'fixture',
      KLG_CREATORS_CLIENT_SECRET:'fixture',
      KLG_AMAZON_IMAGES:{
        async put(key,value,{expiration}){
          const id=key.split(':')[1];
          const item=JSON.parse(value);
          assert.equal(expiration,Math.floor((item.checkedAt+18*hour)/1000));
          assert.ok(observed.has(id)&&!rows.has(id));
          rows.add(id);
        }
      }
    };
    const fetcher=async (url,init)=>{
      calls++;
      if(url.endsWith('/token'))return Response.json({access_token:'fixture'});
      if([2,3,5].includes(calls)){
        throttles++;
        return Response.json({}, {status:429});
      }
      const {itemIds}=JSON.parse(init.body);
      assert.ok(itemIds.length<=10);
      for(const id of itemIds)observed.add(id);
      return Response.json({itemsResult:{items:itemIds.map(asin=>({
        asin,detailPageURL:'https://www.amazon.co.jp/dp/'+asin+'?tag=kamelife090e-22',
        images:{primary:{large:{url:'https://m.media-amazon.com/images/I/fixture.jpg'}}}
      }))}});
    };
    const result=await refresh(env,{scheduledTime,clock:()=>now,sleep:async ms=>{now+=ms;},fetcher});
    assert.equal(throttles,3);
    assert.deepEqual(result,{requested:rows.size,available:rows.size});
    assert.ok(rows.size<=40 && rows.size+calls<=48);
    for(const id of rows){
      const times=daily.get(id)??[];
      if(times.length)assert.equal(scheduledTime-times.at(-1),6*hour);
      times.push(scheduledTime);
      daily.set(id,times);
    }
  }
  assert.equal(daily.size,count);
  for(const times of daily.values())assert.equal(times.length,4);
  assert.ok(daily.size*4<=960);
}
await assert.rejects(worker.scheduled({scheduledTime:start,cron:'0 */6 * * *'},{KLG_IMAGE_REFRESH_MODE:'hourly-shards'}),/invalid_cron/);
const base={KLG_AMAZON_IMAGES:{},KLG_CREATORS_CLIENT_ID:'fixture',KLG_CREATORS_CLIENT_SECRET:'fixture'};
await assert.rejects(refresh({...base,KLG_APPROVED_ASINS:source.join(' ')}),/invalid_schedule_configuration/);
await assert.rejects(refresh({...base,KLG_APPROVED_ASINS:source.join(' '),KLG_IMAGE_REFRESH_MODE:'hourly-shards'}),/invalid_scheduled_time/);
console.log('Amazon photo schedule: 195 and 240 items, 24 hourly events, UTC slot stability and retry budget PASS');
