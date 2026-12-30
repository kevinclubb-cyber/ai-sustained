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
     a.hidden=(onlySaved?!saved.includes(a.dataset.id):btn!==picker.firstElementChild&&!a.dataset.tags.split('|').includes(btn.textContent))||!words.every(w=>text.includes(w));
     if(!a.hidden)total++;
   }
   count.textContent=total?total+(total===1?' gift':' gifts')+suffix:onlySaved&&!saved.length?'No saved gifts yet. Open a gift and choose Save gift to add it here.':'No matches. Try a shorter search or choose Show all.';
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
const flip=document.querySelector('.photo button');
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
