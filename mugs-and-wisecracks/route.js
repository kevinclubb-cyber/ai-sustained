// Default links still take visitors directly to the listing without Javascript.
(() => {
 const origin='https://ai-sustained.com', current=new URL(location.href);
 const query=current.searchParams;
 const products=["4651325442","4651334111","4651916847","4651911306","4651313874","4651322219","4651334349","4651346298","4651354207","4651384468","4651808717","4651946158","4651951757","4651951815","4651951877","4652000465","4652000521","4652000575"];
 const product=document.body.dataset.product;
 const page=document.body.dataset.page==='item'&&products.includes(product)?'item_'+product:document.body.dataset.page;
 const pin=document.body.dataset.entry==='pin'&&products.includes(product);
 const profile=document.body.dataset.entry==='profile';
 const via=profile||pin?'pinterest':query.get('via');
 const source=['pinterest','facebook','instagram','shared','partner','newsletter','groomer','trainer','golden_day','about'].includes(via)?via:'website';
 const spot=pin?'pin_'+product:profile?'profile':query.get('spot');
 const place=(source==='pinterest'&&products.some(x=>spot==='pin_'+x))||['profile','door','socks','pair','golden_day','bingo','guide','about'].includes(spot)?spot:
    (page==='bingo'&&source==='pinterest'&&query.get('breed')==='golden'?'golden_day':'base');
 const preview=query.has('check');
 const disabled=location.origin!==origin||preview||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
 const buttons=document.querySelectorAll('a[data-etsy]');
 for(const a of buttons) {
   if(page==='bingo'||pin)continue;
   const target=new URL(a.href), id=target.pathname.split('/')[2];
   if(target.origin!=='https://www.etsy.com'||!products.includes(id)) continue;
   target.search=new URLSearchParams({utm_source:source,utm_medium:['pinterest','facebook','instagram','shared'].includes(source)?'social':'referral',
    utm_campaign:page.startsWith('item_')?'mw_shop':'mw_dog_gifts',utm_content:place+'_'+id}).toString();
   a.href=target.href;
 }
 for(const a of document.querySelectorAll('a[data-local]')) {
   const u=new URL(a.href);
   u.searchParams.set('via',source);
   u.searchParams.set('spot',place==='base'?(page==='bingo'?'bingo':page==='gifts'?'guide':'base'):place);
   if(preview)u.searchParams.set('check','preview');
   a.href=u.href;
 }
 function tally(item) {
   if(disabled)return;
   const data=JSON.stringify({page,source,place,item});
   try {
     if(navigator.sendBeacon?.('/api/mw-events', data)) return;
   }catch {}
   try {fetch('/api/mw-events',{method:'POST',body:data,keepalive:true,credentials:'omit',referrerPolicy:'origin'}).catch(()=>{});}catch {}
 }
 // Submit before the browser follows the original link. Never hold up navigation.
 let last='',at=0;
 function activate(ev) {
   if(!ev.isTrusted||ev.defaultPrevented||(ev.type==='auxclick'&&ev.button!==1))return;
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
