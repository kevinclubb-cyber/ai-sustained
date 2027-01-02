const picker=document.querySelector('.filters');
if(picker){
 const lookup=document.querySelector('.lookup'),query=lookup?.querySelector('input');
 const count=document.querySelector('#count'),suffix=count.textContent.slice(count.textContent.indexOf(' ·'));
 const clean=s=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
 const cards=Array.from(document.querySelectorAll('.card'),a=>[a,clean([a.textContent,a.dataset.tags,a.dataset.find].join(' '))]);
 function show(btn){
   for(const b of picker.children)b.setAttribute('aria-pressed',String(b===btn));
   const words=clean(query?.value||'').split(' ');
   let saved=[];
   const onlySaved=btn.hasAttribute('data-filter-saved');
   if(onlySaved){try{const ids=JSON.parse(localStorage.getItem('mw-gift-list-v1')||'[]');if(Array.isArray(ids))saved=ids}catch{}}
   let total=0;
   for(const [a,text] of cards){
     a.hidden=(a.dataset.delivery && a.dataset.delivery!=='both' && a.dataset.delivery!==(document.documentElement.dataset.mwMarket||'us'))||(onlySaved?!saved.includes(a.dataset.id):btn!==picker.firstElementChild&&!a.dataset.tags.split('|').includes(btn.textContent))||!words.every(w=>text.includes(w));
     if(!a.hidden)total++;
   }
   count.textContent=total?total+(total===1?' gift':' gifts')+(count.dataset.suffix||suffix):onlySaved&&!saved.length?'No saved gifts yet. Open a gift and choose Save gift to add it here.':'No matches. Try a shorter search or choose Show all.';
 }
 picker.hidden=false;
 for(const btn of picker.children)btn.onclick=()=>{if(!btn.hasAttribute('data-filter-saved')&&location.hash==='#saved')history.replaceState(null,'','#find');show(btn)};
 if(query){
   lookup.hidden=false;
   query.oninput=()=>show(picker.querySelector('[aria-pressed=true]'));
   lookup.querySelector('button').onclick=()=>{query.value='';picker.firstElementChild.click();query.focus()};
   show(picker.firstElementChild);
 }
}
const flip=document.querySelector('.photo > button');
if(flip){
 const photo=flip.previousElementSibling;
 flip.hidden=false;
 flip.onclick=()=>{
  const first=photo.getAttribute('src')===photo.dataset.first;
  photo.src=first?photo.dataset.other:photo.dataset.first;
  flip.textContent=first?'First view':'Other view';
 };
}
const copy=document.querySelector('.paper button');
if(copy){
 copy.hidden=false;
 copy.onclick=async()=>{
  const note=copy.previousElementSibling, result=copy.nextElementSibling;
  try{await navigator.clipboard.writeText(note.textContent);result.textContent='Copied!'}
  catch{const sel=getSelection(),r=document.createRange();r.selectNodeContents(note);sel.removeAllRanges();sel.addRange(r);result.textContent='Selected. Use Copy.'}
 };
}

// Defer even assigning a video source until a shopper asks for the rotation.
const gallery=document.querySelector('.mug-gallery');
if(gallery){
 const image=gallery.querySelector('img'),movie=gallery.querySelector('video');
 const views=gallery.querySelectorAll('[data-view]'),turn=gallery.querySelector('[data-turn]');
 const status=gallery.querySelector('.mug-message'),original=image.alt;
 let current='front';
 function select(view){
  current=view;
  const playing=view==='video';
  image.hidden=playing;movie.hidden=!playing;
  for(const b of views)b.setAttribute('aria-pressed',String(b.dataset.view===view));
  turn.setAttribute('aria-current',String(playing));
  status.textContent='';
  if(!playing){
   movie.pause();
   const src=view==='front'?image.dataset.first:image.dataset.other;
   if(image.getAttribute('src')!==src)image.src=src;
   image.alt=view==='front'?original:image.dataset.alt;
  }
 }
 function failed(){
  if(current!=='video')return;
  select('front');
  status.textContent='The video could not load. You can still see both photos.';
 }
 for(const b of views){
  b.hidden=false;
  b.onclick=()=>select(b.dataset.view);
 }
 movie.addEventListener('error',failed);
 image.addEventListener('error',()=>{if(current==='other')select('front')});
 turn.addEventListener('click',event=>{
  if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  if(current==='video'&&!movie.paused){movie.pause();return}
  select('video');
  if(!movie.hasAttribute('src')||movie.error)movie.src=turn.href;
  if(movie.ended)movie.currentTime=0;
  movie.play().catch(e=>{
   if(current!=='video'||e.name==='AbortError')return;
   if(e.name==='NotAllowedError')status.textContent='Press play on the video to start.';
   else failed();
  });
 });
}
