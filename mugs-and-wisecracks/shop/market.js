// A shopper's chosen catalogue. Country of origin in the analytics stays independent.
(()=>{
 const root=document.documentElement, page=document.body.dataset.page;
 const base='/mugs-and-wisecracks/shop/', param='market', key='mw-market-v1';
 const url=new URL(location.href), clean=v=>['uk','us'].includes(v)?v:null;
 const field=url.searchParams, explicit=clean(field.get(param));
 const read=()=>{try{return clean(localStorage.getItem(key))}catch{return null}};
 const store=v=>{try{localStorage.setItem(key,v)}catch{}};
 if(explicit)store(explicit);
 let market=explicit||read()||(document.body.dataset.delivery==='uk'?'uk':'us');
 const bar=document.querySelector('.shophead,.mw-bar,body[data-page=gifts] header.width,header .wrap.bar');
 if(!bar)return;
 const group=document.createElement('div');group.className='mw-market';group.setAttribute('role','group');group.setAttribute('aria-label','Shopping region');
 const browse=v=>{
  // Use the source and placement already validated by route.js, including a direct Pin entry.
  const origin=document.querySelector('a.brand[data-local],a[data-local][href*="/shop/"]');
  const tags=origin?new URL(origin.href).searchParams:field;
  const u=new URL(base,location.origin);u.searchParams.set(param,v);
  for(const k of ['via','spot'])if(tags.has(k))u.searchParams.set(k,tags.get(k));
  if(field.get('check')==='preview')u.searchParams.set('check','preview');
  return u.href
 };
 for(const v of ['uk','us']){
  const b=document.createElement('button');b.type='button';b.textContent=v.toUpperCase();b.dataset.choice=v;
  b.setAttribute('aria-label',v==='uk'?'UK gifts':'US gifts');
  b.onclick=()=>{
   if(v===market)return;
   store(v);
   if(page==='item'){
    const a=document.querySelector('a.mw-format[data-market=both]');
    const here=document.body.dataset.delivery;
    const u=here==='both'||v===here?new URL(location.href):a?new URL(a.href):null;
    if(u){u.searchParams.set(param,v);location.assign(u.href);return}
   }
   if(page!=='catalog'){location.assign(browse(v));return}
   market=v;const u=new URL(location.href);u.searchParams.set(param,v);u.hash='';
   history.replaceState(null,'',u);paint(true);
  };group.append(b);
 }
 bar.append(group);
 const allowed=e=>e.dataset.delivery==='both'||e.dataset.delivery===market;
 const intro=document.querySelector('.intro'), products=[...document.querySelectorAll('#find .card')],search=document.querySelector('.lookup input');
 const feature=document.querySelector('.moments'), menu=document.querySelector('.filters');
 const panel=document.createElement('div');panel.className='mw-location';panel.setAttribute('aria-live','polite');
 if(intro)intro.after(panel);else if(page==='item'||page==='gifts'||page==='bingo')bar.after(panel);
 function paint(reset){
  const uk=market==='uk', regional=products.filter(allowed), physical=regional.some(a=>a.dataset.delivery===market);
  root.dataset.mwMarket=market;
  for(const b of group.children)b.setAttribute('aria-pressed',String(b.dataset.choice===market));
  for(const a of document.querySelectorAll('a[data-local],a.gift-link')){
   const u=new URL(a.href);if(!u.pathname.startsWith('/mugs-and-wisecracks/')||u.origin!==location.origin)continue;
   if(u.pathname.endsWith('/drawing-board/')||a.classList.contains('saved-link'))continue;
   u.searchParams.set(param,market);a.href=u.href;
  }
  panel.hidden=true;
  if(menu&&intro){
   intro.querySelector('small').textContent=uk?'United Kingdom  /  Gift finder':'United States  /  Gift finder';
   const h=intro.querySelector('h1'),p=intro.querySelector('p');
   if(!h.dataset.orig){h.dataset.orig=h.innerHTML;p.dataset.orig=p.textContent}
   if(uk&&!physical){h.innerHTML='Print a little <i>personality.</i>';p.textContent='Choose a print for your wall or a card for a friend. Download on Etsy, then print at home or take the large file to a print shop.'}
   else{h.innerHTML=h.dataset.orig;p.textContent=p.dataset.orig}
   if(feature)feature.hidden=uk;
   if(search){search.placeholder=uk?'Try moose, cow or cards':'Try 50th or dachshund';if(reset)search.value=''}
   for(const b of menu.children)b.hidden=!(b===menu.firstElementChild||b.hasAttribute('data-filter-saved')||regional.some(a=>a.dataset.tags.split('|').includes(b.textContent)));
   const count=document.querySelector('#count');
   count.dataset.suffix=uk?(physical?' · Check each item for delivery within Great Britain.':' · Downloads only. UK prices including applicable VAT appear on Etsy.'):' · Standard US shipping included on physical items, before tax.';
   const selected=menu.querySelector('[aria-pressed=true]');
   (reset||!selected||selected.hidden?menu.firstElementChild:selected).click();
  }
  for(const a of document.querySelectorAll('.card[data-delivery]')){
   if(!a.closest('#find'))a.hidden=!allowed(a);
   if(a.dataset.delivery==='both'){
    const price=a.querySelector('b');if(!price.dataset.orig)price.dataset.orig=price.innerHTML;
    price.innerHTML=uk?'UK price on Etsy <span>↗</span>':price.dataset.orig;
   }
  }
  for(const el of document.querySelectorAll('.grid.two')){const hide=!el.querySelector('.card:not([hidden])');el.hidden=hide;const label=el.previousElementSibling;if(label&&label.tagName==='H2'){label.hidden=hide;label.textContent='More gift ideas'}}
  for(const a of document.querySelectorAll('a.more'))a.textContent=uk?'Explore UK gifts →':'Explore US gifts →';
  const scale=document.querySelector('.room-dialog p'),details=document.querySelector('.product .cost');
  if(scale&&details&&!document.querySelector('.mw-size')){
   const note=document.createElement('p');note.className='mw-size';note.textContent=scale.textContent;
   details.after(note);
  }
  const product=document.body.dataset.delivery, mismatch=(product&&product!=='both'&&product!==market)||(uk&&['gifts','bingo'].includes(page));
  for(const a of document.querySelectorAll('a[data-etsy],a.prefer'))a.hidden=!!mismatch;
  if(details)details.hidden=!!mismatch;
  if(mismatch){
    panel.hidden=false;panel.textContent=uk?'This range ships to US addresses only. ':'This item ships to Great Britain only. ';
    const a=document.createElement('a');a.href=browse(market);a.textContent=uk?'Browse UK gifts →':'Browse US gifts →';panel.append(a)
  }
  const alt=document.querySelector('a.mw-format');
  if(alt){
   alt.hidden=alt.dataset.market!=='both'&&alt.dataset.market!==market;
   if(!alt.hidden&&mismatch)panel.append(alt);
   if(uk&&alt.dataset.market==='both')alt.querySelector('strong').textContent='UK download →';
  }
  if(uk){
   const ticket=document.querySelector('.ticket'),cow=document.querySelector('.card[data-id="4653715555"]');
   if(ticket&&cow){if(!ticket.dataset.old){ticket.dataset.old=ticket.innerHTML;ticket.dataset.to=ticket.href}
    ticket.innerHTML='<small>Scottish Highlands · Printable art</small><h2>She’d just done her fringe.</h2>Meet the Highland cow →';ticket.href=cow.href}

   if(product==='both'){
    const tag=document.querySelector('.cost strong');if(tag)tag.textContent=scale&&tag.textContent==='$7.95'?'US$7.95 · Etsy shows £':'UK price on Etsy';
    const p=document.querySelector('.cost span');if(p)p.innerHTML=p.innerHTML.replace(' · Before tax',' · Etsy shows applicable VAT');
   }
  }else{const ticket=document.querySelector('.ticket');if(ticket&&ticket.dataset.old){ticket.innerHTML=ticket.dataset.old;const url=new URL(ticket.dataset.to);url.searchParams.set(param,'us');ticket.href=url.href}}
 }
 paint(false);
 window.addEventListener('pageshow',e=>{if(e.persisted&&read()&&read()!==market){const u=new URL(location.href);u.searchParams.set(param,read());location.replace(u.href)}});
})();
