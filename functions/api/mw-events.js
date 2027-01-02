// Dedicated, short-lived click tally in the existing Pages KV namespace.
// No redirect handler, cookies, visitor ID, raw referrer or client-supplied URL.
const ROOT = 'mw:v1:';
const HOST = 'https://ai-sustained.com';
const PAIRS = {"4651916847":"4651325442","4651911306":"4651334111","4651951757":"4651232923"};
const VERIFIER = 'a4307beb7e287d65f2940c099b75fea32906121efad7f917a430aeccd06aaa04';
const ITEMS = ["4651325442","4651334111","4651916847","4651911306","4650951734","4650951796","4650960739","4650960971","4650976068","4650985243","4650985291","4650985385","4650992574","4651001281","4651001347","4651001441","4651225012","4651225104","4651225610","4651225774","4651226630","4651226734","4651226818","4651226934","4651227426","4651227548","4651232923","4651234097","4651234243","4651234399","4651235209","4651235339","4651252696","4651261737","4651262421","4651262749","4651269796","4651270160","4651278463","4651278573","4651294680","4651294846","4651303229","4651303765","4651313874","4651321761","4651322219","4651322327","4651326228","4651334349","4651346298","4651346630","4651347138","4651354207","4651365818","4651366844","4651367286","4651374723","4651384468","4651393367","4651393901","4651394285","4651801910","4651808717","4651808795","4651946158","4651951757","4651951815","4651951877","4652000465","4652000521","4652000575","4652521204","4652521482","4652528713","4652545638","4652552897","4652553001","4653428570","4653435901","4653441390","4653449297","4653469570","4653469616","4653470512","4653470516","4653476123","4653477677","4653715555","4653715609"];
const SOURCES = ['website','pinterest','facebook','instagram','shared','golden_day','partner','newsletter','trainer','groomer','about','threads','chattawieners','chicagogoldens','other','direct'];
const JANUARY = ['4652552897','4652545638','4652553001'];
const PLACES = ['c01','jan_menu',...ITEMS.map(x=>'pin_'+x),'base','profile','door','socks','pair','golden_day','bingo','guide','about','stories','board'];
const dayUK = () => new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/London',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
function reply(status, obj) {
  return Response.json(obj,{status,headers:{'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}});
}
async function hash(s) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(bytes), x=>x.toString(16).padStart(2,'0')).join('');
}
const fail = () => reply(503,{error:'unavailable'});
const invalid = () => reply(400,{error:'invalid'});
const no = () => reply(403,{error:'denied'});
async function authorised(req) {
  const value=req.headers.get('Authorization')||'';
  return /^Bearer [a-f0-9]{64}$/.test(value) && (await hash(value.slice(7)))===VERIFIER;
}
const ownerKey=ROOT+'omit';
async function report(kv,date) {
  if (!/^20\d\d-\d\d-\d\d$/.test(date)) return invalid();
  const opts={prefix:ROOT+'event:'+date+':',limit:500}, counts=new Map(), paths=new Map();
  let size=0,views=0;
  do {
    const list=await kv.list(opts);
    for (const k of list.keys) {
      const m=k.metadata;
      const id=[m.page,m.source,m.place,m.item,m.region].join('|');
      // The switch is an internal link, never an Etsy tap. Tag existing views and exits once.
      if(m.item!=='prefer')counts.set(id,(counts.get(id)||0)+1);
      if(m.pair) {
        const tote=m.page==='item_'+m.pair;
        const step=m.item==='prefer'?'switch':(tote?'tote':'mug')+(m.item==='view'?'_open':'_etsy');
        const path=[m.pair,step,m.source,m.place,m.region].join('|');
        paths.set(path,(paths.get(path)||0)+1);
      }
      size++;
      if(m.item==='view') views++;
    }
    if(list.list_complete) break;
    if(!list.cursor || size>1500) return fail();
    opts.cursor=list.cursor;
  } while(true);
  const rows=Array.from(counts,([key,n])=>{
    const [page,source,place,item,region]=key.split('|');
    return {page,source,place,item,region,n};
  });
  const choices=Array.from(paths,([key,n])=>{
    const [pair,step,source,place,region]=key.split('|');
    return {pair,step,source,place,region,n};
  });
  return reply(200,{date,timezone:'Europe/London',partial:size>=300||views>=180,
    ownerFilter:!!await kv.get(ownerKey), rows, choices});
}
export async function onRequest({request:req,env}) {
 try {
  const kv=env.PENALTY_KV,url=new URL(req.url),h=req.headers;
  if(url.origin!==HOST) return no();
  if(req.method==='GET') {
    if(!await authorised(req))return no();
    if(!kv) return fail();
    if(url.searchParams.has('probe')) return reply(200,{ok:!!await kv.get(ROOT+'probe')});
    return await report(kv,url.searchParams.get('day')||dayUK());
  }
  if(req.method!=='POST')return reply(405,{error:'method'});
  if(!kv) return fail();
  if(url.search==='?exclude') {
    if(!await authorised(req))return no();
    // Provision only once, using a salted digest calculated on the owner's machine.
    if(await kv.get(ownerKey))return reply(409,{error:'already set'});
    if(Number(h.get('Content-Length'))>200)return invalid();
    const config=await req.json();
    if(!/^[a-f0-9]{64}$/.test(config.salt)||!/^[a-f0-9]{64}$/.test(config.digest))return invalid();
    await kv.put(ownerKey,JSON.stringify({salt:config.salt,digest:config.digest}));
    return reply(200,{ok:true});
  }
  if(url.search || h.get('Origin')!==HOST || (h.has('Sec-Fetch-Site') && h.get('Sec-Fetch-Site')!=='same-origin'))return no();
  if(!/^text\/plain(?:;|$)/i.test(h.get('Content-Type')||'')||Number(h.get('Content-Length'))>256)return invalid();
  const body=await req.text();
  if(body.length>256)return invalid();
  let e;try{e=JSON.parse(body)}catch{return invalid()}
  if(!e || typeof e!=='object' || Array.isArray(e))return invalid();
  const switching=e.item==='prefer';
  if('pair' in e || switching) {
    if(typeof e.pair!=='string' || !Object.hasOwn(PAIRS,e.pair))return invalid();
    if(e.page!=='item_'+e.pair && (switching || e.page!=='item_'+PAIRS[e.pair]))return invalid();
  }
  if(e.place==='c01' && (e.source!=='partner'||e.page!=='item_4652545638'))return invalid();
  if(e.place==='jan_menu' && !['facebook','instagram'].includes(e.source))return invalid();
  if(e.page==='january' && (e.place!=='jan_menu'||(e.item!=='view'&&!JANUARY.includes(e.item))))return invalid();
  if(!['january','bingo','gifts','catalog',...ITEMS.map(x=>'item_'+x)].includes(e.page)||
    (e.page==='catalog'&&e.item!=='view')||(e.page.startsWith('item_')&&!switching&&e.item!=='view'&&e.page!=='item_'+e.item)||
    (e.page==='gifts'&&e.item!=='view'&&!ITEMS.slice(0,4).includes(e.item))||
    (typeof e.place==='string'&&e.place.startsWith('pin_')&&e.source!=='pinterest')||!SOURCES.includes(e.source)||!PLACES.includes(e.place)||
    !(switching||e.item==='view'||ITEMS.includes(e.item))||(e.page==='bingo'&&ITEMS.slice(2).includes(e.item)))return invalid();
  if(e.test===true) {
    if(!await authorised(req))return no();
    await kv.put(ROOT+'probe','ok',{expirationTtl:300});
    return reply(200,{test:true,counted:false});
  }
  if('test' in e) return invalid();
  const skip=()=>reply(200,{counted:false});
  if(h.get('Sec-GPC')==='1'||h.get('DNT')==='1'||/bot|spider|crawler|preview|headless|facebookexternalhit/i.test(h.get('User-Agent')||''))return skip();
  const ip=h.get('CF-Connecting-IP')||'';
  const owner=await kv.get(ownerKey,'json');
  if(!owner) return fail(); // Wait for the owner's exclusion before counting.
  if(ip && ((env.IDENT_SKIP_IPS||'').split(',').map(s=>s.trim()).includes(ip) || (await hash(owner.salt+'|'+ip))===owner.digest))return skip();
  const code=req.cf?.country;
  const region=code==='GB'?'GB':code==='US'?'US':(!code||code==='XX'||code==='T1'?'unknown':'other');
  const prefix=ROOT+'event:'+dayUK()+':';
  // Best-effort soft limits for a small free pilot, leaving room for other site features.
  const current=await kv.list({prefix,limit:300});
  if(!current.list_complete || current.keys.length>=300 ||
      (e.item==='view'&&current.keys.filter(k=>k.metadata.item==='view').length>=180))return skip();
  await kv.put(prefix+crypto.randomUUID(),'1',{expirationTtl:35*86400,
    metadata:{page:e.page,source:e.source,place:e.place,item:e.item,region,...(e.pair?{pair:e.pair}:{})}});
  return reply(200,{counted:true});
 } catch {return fail()}
}
