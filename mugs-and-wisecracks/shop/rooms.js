(()=>{
 const gallery=document.querySelector('.room-gallery');
 if(!gallery)return;
 const dialog=gallery.querySelector('dialog'),open=gallery.querySelector('.room-expand');
 const mount=(scope)=>{
   const rail=scope.querySelector('.room-rail'),bar=scope.querySelector('.room-bar'),label=scope.querySelector('output');
   const views=Array.from(rail.querySelectorAll('img'));
   let current=-1;
   function announce(i){
     if(i===current||!views[i])return;
     current=i;
     rail.toggleAttribute("data-secondary",i!==0);
     label.firstChild.textContent=views[i].dataset.room+' ';
     label.querySelector('span').textContent=(i+1)+' / '+views.length;
   }
   function show(i,smooth=false){
     const target=(i+views.length)%views.length;
     rail.scrollTo({left:target*rail.clientWidth,behavior:smooth&&Math.abs(current-target)===1&&!matchMedia('(prefers-reduced-motion: reduce)').matches?'smooth':'instant'});
     announce(target);
   }
   rail.addEventListener('scroll',()=>{if(rail.clientWidth)announce(Math.round(rail.scrollLeft/rail.clientWidth))},{passive:true});
   bar.hidden=false;
   bar.querySelector('[data-step="-1"]').onclick=()=>show(current-1,true);
   bar.querySelector('[data-step="1"]').onclick=()=>show(current+1,true);
   scope.addEventListener('keydown',ev=>{
     if(!scope.contains(ev.target)||ev.target.closest('dialog')!==scope.closest('dialog'))return;
     if(!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
     ev.preventDefault();ev.stopPropagation();
     show(({ArrowLeft:current-1,ArrowRight:current+1,Home:0,End:views.length-1})[ev.key]);
   });
   announce(0);
   return {show,at:()=>current,rail,bar};
 };
 const base=mount(gallery);
 if(!dialog.showModal)return;
 let zoom;
 open.hidden=false;
 base.rail.onclick=open.onclick=()=>{
    if(!zoom){
      dialog.querySelector('.room-large').append(base.rail.cloneNode(true),base.bar.cloneNode(true));
      zoom=mount(dialog);
    }
    dialog.showModal();zoom.show(base.at());
 };
 dialog.querySelector('.room-close').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{base.show(zoom.at());open.focus({preventScroll:true})});
})();
