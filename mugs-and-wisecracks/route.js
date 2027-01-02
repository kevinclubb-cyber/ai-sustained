// Default links still take visitors directly to the listing without Javascript.
(() => {
 const origin='https://ai-sustained.com', current=new URL(location.href);
 const query=current.searchParams;
 // Menu wrapping, font sizes and saved gifts can change the bar height.
 if (typeof ResizeObserver !== 'undefined') {
  const bar=document.querySelector('body > header.shophead, body[data-page="gifts"] > header.width, body[data-page="bingo"] > .mw-bar');
  if (bar) {
   const measure=()=>document.documentElement.style.setProperty('--mw-header-height',bar.offsetHeight+'px');
   measure();
   new ResizeObserver(measure).observe(bar);
  }
 }
 const products=["4651325442","4651334111","4651916847","4651911306","4650951734","4650951796","4650960739","4650960971","4650976068","4650985243","4650985291","4650985385","4650992574","4651001281","4651001347","4651001441","4651225012","4651225104","4651225610","4651225774","4651226630","4651226734","4651226818","4651226934","4651227426","4651227548","4651232923","4651234097","4651234243","4651234399","4651235209","4651235339","4651252696","4651261737","4651262421","4651262749","4651269796","4651270160","4651278463","4651278573","4651294680","4651294846","4651303229","4651303765","4651313874","4651321761","4651322219","4651322327","4651326228","4651334349","4651346298","4651346630","4651347138","4651354207","4651365818","4651366844","4651367286","4651374723","4651384468","4651393367","4651393901","4651394285","4651801910","4651808717","4651808795","4651946158","4651951757","4651951815","4651951877","4652000465","4652000521","4652000575","4652521204","4652521482","4652528713","4652545638","4652552897","4652553001","4653428570","4653435901","4653441390","4653449297","4653469570","4653469616","4653470512","4653470516","4653476123","4653477677","4653715555","4653715609"];
 const PAIRS = {"4651916847":"4651325442","4651911306":"4651334111","4651951757":"4651232923"};
 const product=document.body.dataset.product;
 const tote=document.body.dataset.pair;
 const pair=Object.hasOwn(PAIRS,tote) && (product===tote ||
    (PAIRS[tote]===product && query.get('from_tote')===tote)) ? tote : undefined;
 const page=document.body.dataset.page==='item'&&products.includes(product)?'item_'+product:document.body.dataset.page;
 const pin=document.body.dataset.entry==='pin'&&products.includes(product);
 const profile=document.body.dataset.entry==='profile';
 const menu=page==='january'&&['facebook','instagram'].includes(document.body.dataset.entry);
 const via=menu?document.body.dataset.entry:profile||pin?'pinterest':query.get('via');
 const source=['pinterest','facebook','instagram','shared','partner','newsletter','groomer','trainer','golden_day','about','threads','chattawieners','chicagogoldens','other','direct'].includes(via)?via:'website';
 const spot=menu?'jan_menu':pin?'pin_'+product:profile?'profile':query.get('spot');
 // Anonymous placement codes belong only to the designated product page.
 const collab=source==='partner'&&spot==='c01'&&page==='item_4652545638';
 const place=collab||(source==='pinterest'&&products.some(x=>spot==='pin_'+x))||(['facebook','instagram'].includes(source)&&spot==='jan_menu')||['profile','door','socks','pair','golden_day','bingo','guide','about','stories','board'].includes(spot)?spot:
    (page==='bingo'&&source==='pinterest'&&query.get('breed')==='golden'?'golden_day':'base');
 const preview=query.has('check');
 function localPause(){
   try{
     if(typeof window==='undefined')return false;
     if(window.localStorage.getItem('mw-pause-counts')==='yes')return true;
     const o=JSON.parse(window.localStorage.getItem('ais_consent_v1')||'null');
     return !!(o&&o.t&&Date.now()-o.t<182*86400000&&o.analytics===false);
   }catch{return true}
 }
 const disabled=page==='info'||location.origin!==origin||preview||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
 const buttons=document.querySelectorAll('a[data-etsy]');
 for(const a of buttons) {
   if(page==='bingo'||pin)continue;
   const target=new URL(a.href), id=target.pathname.split('/')[2];
   if(target.origin!=='https://www.etsy.com'||!products.includes(id)) continue;
   target.search=new URLSearchParams({utm_source:source,utm_medium:['pinterest','facebook','instagram','threads','chattawieners','chicagogoldens','shared'].includes(source)?'social':'referral',
    utm_campaign:place==='board'?'mw_board_2701':place==='jan_menu'?'mw_january_2027':page.startsWith('item_')?'mw_shop':'mw_dog_gifts',utm_content:place+'_'+id}).toString();
   a.href=target.href;
 }
 for(const a of document.querySelectorAll('a[data-local]')) {
   const u=new URL(a.href);
   u.searchParams.set('via',source);
   u.searchParams.set('spot',place==='base'?(a.dataset?.story!==undefined?'stories':page==='bingo'?'bingo':page==='gifts'?'guide':'base'):place);
   if(u.pathname==='/mugs-and-wisecracks/drawing-board/'&&Date.now()>=Date.parse('2027-02-01T08:00:00Z')){
     if(a.dataset?.boardInvite!==undefined)a.textContent='See the January voting results →';
     u.hash='results';
   }
   if(preview)u.searchParams.set('check','preview');
   a.href=u.href;
 }
 function tally(item) {
   if(disabled||localPause())return;
   const data=JSON.stringify({page,source,place,item,pair});
   try {
     if(navigator.sendBeacon?.('/api/mw-events', data)) return;
   }catch {}
   try {fetch('/api/mw-events',{method:'POST',body:data,keepalive:true,credentials:'omit',referrerPolicy:'origin'}).catch(()=>{});}catch {}
 }
 // Submit before the browser follows the original link. Never hold up navigation.
 let last='',at=0;
 function activate(ev) {
   if(!ev.isTrusted||ev.defaultPrevented||(ev.type==='auxclick'&&ev.button!==1))return;
   if(pair && pair===product && ev.target.closest('a[data-prefer][href]')) {
     if(last==='prefer' && Date.now()-at<1500)return;
     at=Date.now();last='prefer';tally('prefer');
     return;
   }
   const a=ev.target.closest('a[data-etsy][href]');
   if(!a)return;
   const target=new URL(a.href),id=target.pathname.split('/')[2];
   if(target.origin!=='https://www.etsy.com'||!products.includes(id))return;
   if(preview) {
     ev.preventDefault();
     const msg=document.querySelector('[data-test-result]');
     if(msg){msg.hidden=false;msg.textContent='Preview only · Etsy item '+id+' · '+source+' / '+place+' · No visit recorded.'}
     return;
   }
   if(last===id && Date.now()-at<1500)return;
   at=Date.now();last=id;tally(id);
 }
 document.addEventListener('click',activate);
 document.addEventListener('auxclick',activate);
 let sent=false;
 function visible() {
   if(sent||document.visibilityState!=='visible'||document.prerendering)return;
   sent=true;
   tally('view');
   document.removeEventListener('visibilitychange',visible);
 }
 document.addEventListener('visibilitychange',visible);
 document.addEventListener('prerenderingchange',visible,{once:true});
 visible();
})();
