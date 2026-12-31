// Public, aggregate-only board. Use the existing KV binding with an isolated prefix.
// A single editable key per pair and browser prevents double counting on network retry.
const HOST='https://ai-sustained.com', ID='2027-01';
const END=Date.parse('2027-02-01T08:00:00Z'), EXPIRES=END+14*86400000;
const ROOT='mw:board:v2:'+ID+':';
const JSONheaders={'cache-control':'no-store, private','x-robots-tag':'noindex','x-content-type-options':'nosniff'};
const send=(o,status=200)=>Response.json(o,{status,headers:JSONheaders});
const error=(status,code)=>send({error:code},status);
const votes=['pass','yes','maybe','no','omit'];
const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),n=>n.toString(16).padStart(2,'0')).join('');
const empty=()=>Array.from({length:5},()=>({like:0,pass:0,yes:0,maybe:0,no:0,omit:0}));
function total(rows){
  const counts=empty();
  for(const m of rows.values()){
    if(m.a===null)continue;
    if(!Number.isInteger(m.i)||!counts[m.i]||!votes.includes(m.a))throw Error('invalid metadata');
    const r=counts[m.i];r[m.a]++;if(m.a!=='pass')r.like++;
  }
  return counts;
}
async function read(kv,prefix){
  const rows=new Map();let cursor;
  for(let i=0;i<12;i++){
    const r=await kv.list({prefix,limit:1000,...(cursor?{cursor}:{})});
    for(const key of r.keys){if(!key.metadata)throw Error('missing');rows.set(key.name,key.metadata)}
    if(r.list_complete)return rows;
    if(!r.cursor||cursor===r.cursor)break;
    cursor=r.cursor;
  }
  throw Error('incomplete');
}
async function handle({request:req,env}){
  const u=new URL(req.url),h=req.headers,kv=env.PENALTY_KV,now=Date.now();
  if(u.origin!==HOST||u.pathname!=='/api/drawing-board/'+ID)return error(404,'unknown_round');
  if(!kv)return error(503,'storage');
  if(!['GET','POST'].includes(req.method))return error(405,'method');
  const post=req.method==='POST';
  const qa=u.search==='?check=probe';
  if(qa){
    const auth=h.get('Authorization')||'';
    if(!/^Bearer [a-f0-9]{64}$/.test(auth)||await digest(auth.slice(7))!=='a4307beb7e287d65f2940c099b75fea32906121efad7f917a430aeccd06aaa04')return error(403,'denied');
  }else if(u.search)return error(400,'query');
  const probe=h.get('X-MW-Probe');
  if(qa&&!/^[a-f0-9]{16}$/.test(probe||''))return error(400,'invalid_probe');
  const prefix=ROOT+(qa?'probe:'+probe+':':'pair:'),final=ROOT+'closed';
  const closed=!qa&&now>=END;
  if(closed){
    if(post)return error(409,'closed');
    const saved=await kv.get(final,'json');
    if(saved)return send(saved);
    if(now>=EXPIRES-3600000)return error(503,'archive_pending');
  }
  const state=qa?'probe':closed?'closed':'open';
  const cache=globalThis.caches?.default,cacheKey=new Request(HOST+'/__board-snapshot/'+ID);
  if(!post&&!qa&&!closed&&cache){
    const hit=await cache.match(cacheKey);
    if(hit)return send(await hit.json());
  }
  let key,entry;
  if(post){
    if(closed||h.get('Origin')!==HOST||(h.has('Sec-Fetch-Site')&&h.get('Sec-Fetch-Site')!=='same-origin'))return error(403,'origin');
    if(!/^application\/json(?:;|$)/i.test(h.get('Content-Type')||''))return error(415,'json');
    if(!/^[0-9]{1,3}$/.test(h.get('Content-Length')||'')||Number(h.get('Content-Length'))>180)return error(413,'size');
    let x;
    try{x=await req.json()}catch{return error(400,'json')}
    if(!x||Object.keys(x).sort().join(',')!=='index,token,value'||typeof x.token!=='string'||!/^[0-9a-f]{32}$/.test(x.token)||!Number.isInteger(x.index)||x.index<0||x.index>4||!(x.value===null||votes.includes(x.value)))return error(422,'choice');
    const ip=h.get('CF-Connecting-IP');
    if(!ip||(!qa&&/crawler|spider|facebookexternalhit|bingbot|googlebot|preview/i.test(h.get('User-Agent')||'')))return error(403,'denied');
    const guard=await kv.get('mw:v1:omit','json');
    if(!guard?.salt)return error(503,'guard');
    const day=new Date(now).toISOString().slice(0,10);
    // Daily, unrelated to the anonymous browser token. No raw IP, URLs or contact details stored.
    const bucket=(await digest([guard.salt,'board',day,ip].join('|'))).slice(0,24);
    key=prefix+await digest([guard.salt,ID,x.index,x.token].join('|'));
    entry={a:x.value,i:x.index,day,bucket};
  }
  const rows=await read(kv,prefix);
  if(post){
    const prior=rows.get(key);
    // KV list can lag. Even undo must replace the key while an earlier write is propagating.
    {
      let today=0,here=0;
      for(const r of rows.values())if(r.day===entry.day){today+=r.changes;if(r.bucket===entry.bucket)here+=r.changes}
      if(!qa&&(today>=220||here>=30||rows.size>=8000))return error(429,'limit');
      entry.changes=(prior?.day===entry.day?prior.changes:0)+1;
      if(!qa&&entry.changes>8)return error(429,'limit');
      try{await kv.put(key,'1',{metadata:entry,...(qa?{expirationTtl:300}:{expiration:Math.floor(EXPIRES/1000)})})}
      catch{return error(503,'retry')}
      rows.set(key,entry);
    }
  }
  const data={edition:ID,status:state,counts:total(rows)};
  if(closed&&now>=END+600000)await kv.put(final,JSON.stringify(data));
  if(!closed&&!qa&&cache){
    try{
      if(post)await cache.delete(cacheKey);
      else await cache.put(cacheKey,Response.json(data,{headers:{'Cache-Control':'public, max-age=50'}}));
    }catch{/* Totals above come directly from the full list. */}
  }
  return send(data);
}
export async function onRequest(context){
  try{return await handle(context)}catch{return error(503,'unavailable')}
}
