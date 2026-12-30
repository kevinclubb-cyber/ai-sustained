const picker=document.querySelector('.filters');
if(picker){
 picker.hidden=false;
 for(const btn of picker.children)btn.onclick=()=>{
   for(const b of picker.children)b.setAttribute('aria-pressed',String(b===btn));
   let total=0;
   for(const a of document.querySelectorAll('.card')){
    a.hidden=btn!==picker.firstElementChild&&!a.dataset.tags.split('|').includes(btn.textContent);
    if(!a.hidden)total++;
   }
   document.querySelector('#count').textContent=total+(total===1?' gift':' gifts')+' · Standard US shipping included on physical items, before tax.';
 };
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
