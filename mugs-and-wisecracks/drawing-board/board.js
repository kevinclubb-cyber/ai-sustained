'use strict';
const edition={"id": "2027-01", "month": "January 2027", "issue": "01", "price": "$34.95", "items": [{"slug": "01-dachshunds", "name": "Two little diggers", "tag": "The getaway crew", "art": "Two dachshunds, one with a teal bow tie and one with a coral ear bow", "a": "I dig the holes.", "b": "I blame the moles.", "copy": "Digby has a landscaping business. Dottie handles the complaints. Neither has told the homeowner.", "url": "./01-dachshunds.webp"}, {"slug": "02-breakfast", "name": "His & Hers", "tag": "The breakfast shift", "art": "A little teal coffee pot and a cheerful coral cup with a foam mustache", "a": "I make the coffee.", "b": "I make it disappear.", "copy": "Some couples split the chores fifty-fifty. Here, one brews the whole pot and the other gets to the kitchen first.", "url": "./02-breakfast.webp"}, {"slug": "03-walk", "name": "The Sunrise Crew", "tag": "The early birds", "art": "A cat and a golden retriever ready for a morning walk", "a": "I set the alarm.", "b": "I beat the alarm.", "copy": "One sets it for seven. The other has a leash in his mouth at 5:43. Good luck finding the snooze button.", "url": "./03-walk.webp"}, {"slug": "04-bookclub", "name": "Owls past bedtime", "tag": "For the night owls", "art": "Two illustrated reading owls with books", "a": "One more chapter.", "b": "Three hours later.", "copy": "A sensible bedtime, a very good book and two people who know exactly how this ends.", "url": "./04-bookclub.webp"}, {"slug": "05-pizza", "name": "Pizza for two", "tag": "A love story in two halves", "art": "Two illustrated pizza characters", "a": "We ordered to share.", "b": "I ate your half.", "copy": "You went to get the plates. You came back to an empty box and a surprisingly detailed apology.", "url": "./05-pizza.webp"}]};
'use strict';
const $ = id => document.getElementById(id);
const items = edition.items, reduced = matchMedia('(prefers-reduced-motion: reduce)');
const key = 'mw-public-v1:'+edition.id;
const recentWrites=new Map();
const landing=new URLSearchParams(location.search),survey=document.body.dataset.survey==='us';
if(survey)for(const item of items)item.url='/mugs-and-wisecracks/drawing-board/'+item.slug+'.webp';
const originLabel=landing.get('via');
const source=survey?'reddit':['pinterest','website','threads','instagram','chattawieners','chicagogoldens','facebook'].includes(originLabel)?originLabel:originLabel?'other':'direct';
const pinLanding=source==='pinterest'&&landing.get('utm_campaign')==='mw_board_2701';
const featured=pinLanding?items.findIndex(item=>item.slug===landing.get('utm_content')):
  !survey&&/^[1-5]$/.test(landing.get('pair')||'')?Number(landing.get('pair'))-1:-1;
const surveyPause=$('survey-pause');
if(surveyPause)surveyPause.onchange=()=>{surveyPause.setAttribute('aria-checked',String(surveyPause.checked))};
// Only a preselected campaign code or creative number travels with the ballot.
function pinCredit(i){
  try{
    if(surveyPause?.checked||landing.has('check')||navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||localStorage.getItem('mw-pause-counts')==='yes')return null;
    const o=JSON.parse(localStorage.getItem('ais_consent_v1')||'null');
    if(o&&o.t&&Date.now()-o.t<182*86400000&&o.analytics===false)return null;
    if(answers[i]&&!recentWrites.has(i))return 'keep';
    return pinLanding&&featured>=0?featured:source;
  }catch{return null}
}
let closed=false, lastWrite=0, pendingPage=location.hash==='#results';

const expiry=Date.parse('2027-02-01T08:00:00Z');
const fresh = () => ({like:0,pass:0,yes:0,maybe:0,no:0,omit:0});
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('');
let token=uid(), answers={}, counts=items.map(fresh), index=0, price=false, reverse=false, busy=false, view='vote', persistent=true;
let undoStack=[], drag=null, attempted=new Set(), sequence=0, available=false;
const allowed=['pass','yes','maybe','no','omit'];
const total = r=>r.like+r.pass;
const count = n=>n+' vote'+(n===1?'':'s');
const sum = () => counts.reduce((n,r)=>n+total(r),0);
const label = a=>({yes:'Like · Yes',maybe:'Like · Maybe',no:'Like · No',omit:'Like · Price skipped',pass:'Pass'}[a]||'');
const alertUser = msg=>{$('notice').textContent=msg; $('notice').hidden=!msg};
try{
  const saved=JSON.parse(localStorage.getItem(key)||'null');
  if(Date.now()>expiry){localStorage.removeItem(key)}else if(saved && /^[0-9a-f]{32}$/.test(saved.token)){
    token=saved.token;
    items.forEach((_,i)=>{if(allowed.includes(saved.answers?.[i]))answers[i]=saved.answers[i]});
  }
}catch{persistent=false}
function save(){
  try{if(Object.keys(answers).length)localStorage.setItem(key,JSON.stringify({token,answers}));else localStorage.removeItem(key)}catch{persistent=false}
  if(!persistent)$('privacy').textContent='Browser storage is off. You can only change your vote during this visit.';
}
function update(){
  $('counter').textContent=available?sum():'–';

  if(view==='results')drawResults();
}
async function sync(body){
  const t=++sequence;
  const res=await fetch('/api/drawing-board/'+edition.id,{cache:'no-store',signal:AbortSignal.timeout(9000),...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...body})}:{})});
  if(!res.ok){
    const e=Error();
    e.code=res.status;
    if(e.code===409)lock();
    throw e;
  }
  const r=await res.json();
  if(!['open','closed'].includes(r.status)||r.edition!==edition.id||!Array.isArray(r.counts)||r.counts.length!==items.length)throw Error();
  if(sequence!==t)return;
  if(body){
    lastWrite=Date.now();recentWrites.set(body.index,lastWrite);
  }
  // Do not replace an acknowledged choice with a different pair's still-propagating snapshot.
  if(r.status==='open')for(const [i,at] of recentWrites){
    if(Date.now()-at>90000){recentWrites.delete(i);continue}
    if(available&&i!==body?.index)r.counts[i]=counts[i];
  }
  counts=r.counts;available=true;
  if(r.status==='closed')lock();
  update();
}
function lock(){
  if(closed)return;
  closed=true;price=false;
  $('vote').hidden=$('back').hidden=true;
  $('mode').textContent='Voting closed.';
  $('privacy').textContent='Final results show one choice per pair per browser.';
  $('issue').textContent='Results';
  $('intro').textContent='Voting has ended. Thanks for helping us choose.';
  try{localStorage.removeItem(key)}catch{}
  answers={};
  change('results');
}
async function refresh(){
  if(busy||closed||Date.now()-lastWrite<2500)return;
  try{await sync();if($('notice').dataset.read==='1')alertUser('')}
  catch{if(!busy){available=false;update();$('notice').dataset.read='1';alertUser('Shared totals are unavailable. We’ll try again shortly.')}}
}
function anim(el,frames,ms,curve='ease-out'){
  if(reduced.matches || !el.animate)return Promise.resolve();
  return el.animate(frames,{duration:ms,easing:curve}).finished.catch(()=>{});
}
const slide=(el,dir=1)=>anim(el,[{opacity:0,transform:`translateX(${dir*14}px)`},{opacity:1,transform:'translateX(0)'}],240);
function change(v,focus=false){
  view=closed?'results':v;
  v=view;
  if(focus)history.replaceState(null,'',location.pathname+location.search+(v==='results'?'#results':''));

  for(const id of ['vote','results'])$(id).setAttribute('aria-pressed',String(v===id));
  $('title').innerHTML=v==='vote'?'On our drawing <em>board</em>':'The <em>results</em>';
  $('voting').hidden=v!=='vote';$('tally').hidden=v!=='results';
  $('intro').textContent=closed?'Voting has ended. Thanks for helping us choose.':v==='vote'?'Five pairs. Which should we make? Swipe or tap, then tell us if you’d buy the ones you like.':`Every design gets its own count. Only those who like a pair see the ${edition.price} question.`;
  if(v==='results'){drawResults();if(!closed)refresh()}else draw();
  if(focus){$('title').focus({preventScroll:true});window.scrollTo(0,0)}
}
function photo(){
  const d=items[index];
  $('photo').src=reverse?d.flip:d.url;
  $('photo').alt=reverse?d.reverse:`${d.art}. Left mug reads “${d.a}” Right mug reads “${d.b}”`;
  $('turn').hidden=!d.flip;
  $('turn').textContent=reverse?'↻  Show front':'↻  See the back';
}
const heart='<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24"><path d="M12 21 3.3 12.4C-3.2 5.6 6.4-1.8 12 5.2 17.6-1.8 27.2 5.6 20.7 12.4Z"/></svg>';
const cross='<svg aria-hidden="true" width="20" height="20" viewBox="0 0 22 22" stroke-width="3.2" stroke-linecap="round"><path d="M4 4 18 18M18 4 4 18"/></svg>';
function draw(){
  const d=items[index], a=answers[index];
  photo();
  $('number').textContent=`0${index+1} / 05`;
  $('dots').innerHTML=items.map((x,i)=>`<button type="button" data-go="${i}" aria-label="${i+1}. ${x.name}${answers[i]?', '+label(answers[i]):''}" title="${x.name}" aria-current="${i===index}" class="${answers[i]?'done':''}"></button>`).join('');
  $('hint').textContent=price?'Choose a price response or skip below.':'←  Pass   ·   Swipe the mugs or tap a button   ·   Like  →';
  $('prompt').innerHTML=price?`<div class="tag">You like ${d.name}</div><h2>Would you pay ${edition.price}?</h2><p>That’s for both mugs with standard US shipping, before tax. This is a test price. There’s nothing to order.</p><b>Would you buy this pair?</b>`:
    `<div class="tag">${d.tag}</div><h2>${d.name}</h2><p>${d.copy}</p><b>Should we make this pair?</b>${a?`<small>Your vote was ${label(a)}. Vote again to change it.</small>`:''}`;
  $('actions').innerHTML=price?'<button data-pick="no">No</button><button data-pick="maybe">Maybe</button><button class="like" data-pick="yes">Yes</button>':`<button class="pass" data-pick="pass">${cross} Pass</button><button class="like" data-pick="like">${heart} Like it</button>`;
  $('undo').disabled=!price&&!undoStack.length;
  $('undo').textContent=price?'← Back':'↶ Undo';
  $('skip').textContent=price?'Skip price question':'Skip this pair →';
}
function jump(i,fromResults=false){
  index=i;price=reverse=false;
  if(fromResults)attempted.clear();
  change('vote',fromResults);
  slide($('prompt'));anim($('card'),[{opacity:.2,transform:'translateY(14px) rotate(2deg) scale(.96)'},{opacity:1,transform:'none'}],370,'cubic-bezier(.2,1.25,.4,1)');
}
async function setAnswer(i,value){
  {
    try{
      const pause=(recentWrites.get(i)||0)+1150-Date.now();
      if(pause>0)await new Promise(done=>setTimeout(done,pause));
      await sync({index:i,value,pin:pinCredit(i)});
    }
    catch(e){
      $('notice').dataset.read='0';
      if(e.code===409){busy=false;await sync().catch(()=>alertUser('Voting is closed. Results are temporarily unavailable.'));return false}
      alertUser(e.code===429?'We’ve reached a voting limit. Please try again later.': 'We couldn’t confirm that change. Try again in a moment. Repeating a choice won’t add a second vote.');
      return false
    }
  }
  if(value===null)delete answers[i];else answers[i]=value;
  alertUser('');save();update();return true;
}
async function pick(a,offset=0){
  if(closed||busy||view!=='vote'||drag)return;
  if(landing.has('check')&&a!=='skip'){alertUser('Preview only. No vote recorded.');return}
  busy=true;
  const side=a==='pass'?-1:1, old=answers[index]||null;
  const start=`translateX(${offset}px) rotate(${offset/19}deg)`,card=$('card');
  try{
    if(a==='like'){
      await anim(card,[{transform:start},{transform:'translateX(22px) rotate(3deg)'},{transform:'translateX(-4px) rotate(-1deg)'},{transform:'none'}],360);
      price=true;draw();slide($('prompt'));return;
    }
    if(a!=='skip'&&!(await setAnswer(index,a)))return;
    undoStack.push({i:index,old,skipped:a==='skip',tried:new Set(attempted)});
    attempted.add(index);
    const target=side*Math.max(innerWidth*.65,card.offsetWidth);
    await anim(card,[{transform:start,opacity:1},{transform:`translate(${target}px, -40px) rotate(${side*21}deg)`,opacity:0}],310,'cubic-bezier(.4,0,.6,1)');
    const next=items.map((_,j)=>(index+1+j)%items.length).find(i=>!answers[i]&&!attempted.has(i));
    if(next===undefined){
      price=reverse=false;change('results',true);
    }else jump(next);
  }finally{busy=false}
}
async function undo(){
  if(busy)return;
  if(price){price=false;draw();slide($('prompt'),-1);return}
  const b=undoStack.at(-1);if(!b)return;
  busy=true;
  try{
    if(b.skipped||await setAnswer(b.i,b.old)){
      undoStack.pop();attempted=b.tried;jump(b.i);
    }
  }finally{busy=false}
}
function bar(parts,den){
  return '<div class="track" aria-hidden="true">'+(den?parts.map(([c,n])=>`<i class="${c}" style="width:${n*100/den}%"></i>`).join(''):'')+'</div>';
}
function drawResults(){
  $('export').disabled=!available;
  if(!available){$('summary').textContent='Waiting for shared totals…';$('rows').replaceChildren();return}
  const yes=counts.reduce((a,b)=>a+b.yes,0),asked=counts.reduce((a,b)=>a+b.like-b.omit,0);
  $('summary').innerHTML=`<b>${count(sum())}</b><span>${!sum()?'No votes yet. Skipping a pair leaves its total unchanged.':asked?`At ${edition.price} a pair, ${yes} of ${asked} price responses said “Yes”. These are votes, not orders.`:'No price responses yet. Votes count designs, so one person can cast up to five.'}</span>`;
  $('rows').innerHTML=items.map((d,i)=>{
    const r=counts[i],n=total(r),p=r.like-r.omit;
    return `<article class="row">
      <button class="thumb" data-photo="${i}" aria-label="Enlarge ${d.name}"><img alt="" src="${d.url}"></button>
      <div><div class="small">${count(n)}</div><h3>${d.name}</h3>
      <button ${closed?"hidden":""} class="text" data-edit="${i}" aria-label="${answers[i]?'Change vote for':'Vote on'} ${d.name}">${answers[i]?'Change vote':'Vote now'} →</button>${answers[i]?`<p>Your vote · ${label(answers[i])}</p>`:''}</div>
      <div><div class="key"><b>Like ${r.like}</b><b>Pass ${r.pass}</b></div>${bar([['green',r.like],['red',r.pass]],n)}<p>${n?Math.round(r.like*100/n)+'% liked this pair':'Awaiting votes'}</p></div>
      <div><div class="key"><b>Yes ${r.yes}</b><b>Maybe ${r.maybe}</b><b>No ${r.no}</b></div>${bar([['green',r.yes],['yellow',r.maybe],['red',r.no]],p)}<p>At ${edition.price} · ${p} ${p===1?'answer':'answers'} · ${r.omit} skipped</p></div>
      </article>`;
  }).join('');
  $('back').textContent=Object.keys(answers).length===items.length?'Review my votes':'Back to voting';
}
function enlarge(i,rev){
  const d=items[i];$('full').src=rev?d.flip:d.url;$('full').alt=rev?d.reverse:d.art+' — '+d.a+' '+d.b;$('light').showModal()
}
$('zoom').onclick=()=>enlarge(index,reverse);
$('close').onclick=()=>$('light').close();
$('light').onclick=e=>{if(e.target===$('light'))$('light').close()};
let flipping=null;
$('turn').onclick=()=>{
  if(!busy&&!drag)flipping=flipCard().finally(()=>{flipping=null});
};
async function flipCard(){
  if(busy||drag)return;busy=true;
  await anim($('card'),[{transform:'rotateY(0)'},{transform:'rotateY(90deg)'}],200,'ease-in');
  reverse=!reverse;photo();
  await anim($('card'),[{transform:'rotateY(-90deg)'},{transform:'rotateY(0)'}],250);busy=false;
};
$('vote').onclick=()=>{if(!busy)change('vote',true)};
$('results').onclick=()=>{if(!busy)change('results',true)};
$('back').onclick=()=>{if(!busy)jump(Math.max(0,items.findIndex((_,i)=>!answers[i])),true)};
$('actions').onclick=async e=>{
  const a=e.target.closest('button')?.dataset.pick;
  if(!a||closed)return;
  if(flipping)await flipping;
  if(view==='vote')pick(a);
};
$('skip').onclick=()=>pick(price?'omit':'skip');
$('undo').onclick=undo;
$('dots').onclick=e=>{if(!busy&&e.target.closest('button'))jump(+e.target.closest('button').dataset.go)};
$('rows').onclick=e=>{
  const d=e.target.closest('button')?.dataset;
  if(!d||busy)return;
  if(d.photo!==undefined)enlarge(+d.photo,false);
  else if(!closed&&d.edit!==undefined)jump(+d.edit,true);
};
$('export').onclick=()=>{
  if(!available)return;
  const csv=[['Round','Scope','Pair','Total votes','Like','Pass','Test USD per pair','Yes','Maybe','No','Price skipped','Captured UTC'],...items.map((d,i)=>{
    const r=counts[i];return [edition.id,closed?'Closed round':'Public results',d.name,total(r),r.like,r.pass,edition.price.slice(1),r.yes,r.maybe,r.no,r.omit,new Date().toISOString()]
  })].map(row=>row.map(s=>'"'+String(s).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=`board-${edition.id}-${closed?'final':'public'}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};
const card=$('card');
card.onpointerdown=e=>{
  if(busy||price||!e.isPrimary||e.button!==0||e.target.closest('button'))return;
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,dx:0};
  card.setPointerCapture(e.pointerId);card.classList.add('dragging')
};
const threshold=()=>Math.min(98,card.offsetWidth*.22);
card.onpointermove=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=drag.dx=e.clientX-drag.x;
  card.style.transform=`translateX(${dx}px) rotate(${dx/19}deg)`;
  const s=$('stamp');s.hidden=Math.abs(dx)<12;s.className=dx<0?'pass':'';
  s.textContent=dx<0?'Pass':'Like';s.style.opacity=Math.min(1,Math.abs(dx)/threshold());
};
function release(e){
  if(!drag||e.pointerId!==drag.id)return;
  const dx=drag.dx, start=card.style.transform;drag=null;
  card.classList.remove('dragging');card.style.transform='';$('stamp').hidden=true;
  if(e.type==='pointerup'&&Math.abs(dx)>=threshold())pick(dx<0?'pass':'like',dx);
  else if(dx)anim(card,[{transform:start},{transform:'none'}],320,'cubic-bezier(.2,1.5,.4,1)');
}
card.onpointerup=card.onpointercancel=card.onlostpointercapture=release;
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||busy||price||view!=='vote'||$('light').open)return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();pick(e.key==='ArrowLeft'?'pass':'like')}
});
$('round').textContent=edition.month;
$('issue').textContent='Vote by Jan 31 · PT';
$('mode').textContent='One vote per pair.';
$('privacy').textContent='This browser remembers your choices so you can change them. Public totals may take a couple of minutes to update.';
index=featured>=0?featured:Math.max(0,items.findIndex((_,i)=>!answers[i]));
update();change(pendingPage||(featured<0&&Object.keys(answers).length===items.length)?'results':'vote');
if(view==='vote')refresh();
setInterval(()=>{if(!document.hidden&&view==='results'&&!busy&&!closed)refresh()},90000);
window.addEventListener('hashchange',()=>{if(!busy)change(location.hash==='#results'?'results':'vote')});
window.addEventListener('storage',e=>{if(e.key===key&&!busy&&!closed)location.reload()});
for(const a of document.querySelectorAll('a.gift-link')){
  const url=new URL(a.href);
  url.searchParams.set('via',source);
  if(landing.has('check'))url.searchParams.set('check','preview');
  url.searchParams.set('spot','board');
  a.href=url.href;
}
