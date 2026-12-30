(() => {
  const one=s=>document.querySelector(s);
  const key='mw-gift-list-v1',opt='mw-pause-counts';
  const paused=()=>{try{return localStorage.getItem(opt)==='yes'}catch{return true}};
  const read=()=>{try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v.filter(s=>/^\d{6,15}$/.test(s)):[]}catch{return []}};
  const save=ids=>{if(ids.length)localStorage.setItem(key,JSON.stringify(ids));else localStorage.removeItem(key)};
  const id=document.body.dataset.product;
  const toggle=one('#keep'),status=one('#gift-status'),setting=one('#counts'),clear=one('#forget');
  const label=one('[data-saved-count]'),showSaved=one('[data-filter-saved]');
  function update(){
    const list=read(),has=list.includes(id);
    if(label){label.textContent=String(list.length);label.parentElement.hidden=!list.length}
    if(toggle){toggle.textContent=has?'Remove from saved':'Save gift';toggle.setAttribute('aria-pressed',String(has))}
    if(clear)clear.disabled=!list.length;
    if(showSaved&&showSaved.getAttribute('aria-pressed')==='true')showSaved.click();
  }
  if(toggle){
    toggle.parentElement.hidden=false;
    toggle.onclick=()=>{
      const list=read(),remove=list.includes(id);
      try{save(remove?list.filter(x=>x!==id):list.concat(id));status.textContent=remove?'Removed from your saved gifts.':'Saved in this browser. Open Saved to see your list.';update()}
      catch{status.textContent='This browser blocked saving. Try copying the gift link instead.'}
    };
    one('#share-gift').onclick=async()=>{
      const u=new URL(one('link[rel=canonical]').href);u.searchParams.set('via','shared');
      try{await navigator.clipboard.writeText(u.href);status.textContent='Gift link copied.'}catch{status.textContent='Copy this gift link: '+u.href}
    };
  }
  if(showSaved){
    const onSaved=()=>{if(location.hash==='#saved'){
      one('.lookup input').value='';showSaved.click();one('#find').scrollIntoView();showSaved.focus({preventScroll:true})
    }};
    window.addEventListener('hashchange',onSaved);onSaved();
    one('.saved-link').addEventListener('click',evt=>{
      if(evt.metaKey||evt.ctrlKey||evt.shiftKey||evt.altKey)return;
      evt.preventDefault();history.replaceState(null,'','#saved');one('.lookup input').value='';onSavedClick();
    });
    function onSavedClick(){showSaved.click();one('#find').scrollIntoView();showSaved.focus({preventScroll:true})}
  }
  if(setting){
    const signal=navigator.globalPrivacyControl===true||navigator.doNotTrack==='1';
    const hostOff=()=>{try{const o=JSON.parse(localStorage.getItem('ais_consent_v1')||'null');return !!(o&&o.t&&Date.now()-o.t<182*86400000&&o.analytics===false)}catch{return false}};
    const render=()=>{
      one('#setting-status').textContent=signal?'Counts are off because of your browser’s privacy signal.':hostOff()?'Your AI Sustained analytics preference keeps counts off.':paused()?'Shop counts are paused in this browser.':'Shop counts are enabled in this browser.';
      setting.textContent=paused()?'Resume shop counts':'Pause shop counts';setting.disabled=signal||hostOff();
    };
    setting.onclick=()=>{try{if(paused())localStorage.removeItem(opt);else localStorage.setItem(opt,'yes');render()}catch{one('#setting-status').textContent='Storage is unavailable. This page will skip counts.'}};
    clear.onclick=()=>{try{save([]);update();one('#forget-status').textContent='Saved gifts cleared.'}catch{one('#forget-status').textContent='Please clear site data in your browser.'}};
    one('[data-settings]').hidden=false;render();window.addEventListener('storage',render);
  }
  update();
  window.addEventListener('storage',update);window.addEventListener('pageshow',update);
})();
