function bindWizard(){
  const w=wiz, on=(id,ev,f)=>{const e=$(id);if(e)e[ev]=f};
  on('#name','oninput',e=>w.name=e.target.value); on('#age','oninput',e=>w.age=e.target.value); on('#email','oninput',e=>w.email=e.target.value);
  on('#consent','onchange',e=>w.consent=e.target.checked); on('#guardian','onchange',e=>w.guardian=e.target.checked);
  on('#other','oninput',e=>w.other=e.target.value); on('#avoid','oninput',e=>w.avoid=e.target.value);
  on('#len','onclick',e=>{const b=e.target.closest('button');if(!b)return;w.pages=+b.dataset.n;[...$('#len').children].forEach(x=>x.setAttribute('aria-pressed',String(x===b)))});
  on('#sty','onclick',e=>{const b=e.target.closest('button');if(!b)return;w.style=b.dataset.s;[...$('#sty').children].forEach(x=>x.setAttribute('aria-pressed',String(x===b)))});
  document.querySelectorAll('.head .chips').forEach(c=>c.onclick=e=>{const b=e.target.closest('button');if(!b)return;const id=b.dataset.t,i=w.topics.indexOf(id);if(i<0)w.topics.push(id);else w.topics.splice(i,1);b.setAttribute('aria-pressed',String(i<0));
    const h=HEADS.find(x=>x.id===c.dataset.h),n=h.subs.filter(s=>w.topics.includes(s.id)).length;c.closest('.head').querySelector('.cnt').textContent=n?n+' selected':''});
  on('#back','onclick',()=>{if(w.step>0){w.step--;w.err='';renderWizard()}else{wiz=null;route()}});
  on('#form','onsubmit',next);
  const f=$('#name,#age,#email'); if(f&&!f.value)f.focus();
}
async function next(e){
  e.preventDefault(); const w=wiz; w.err='';
  if(w.step===0&&!w.name.trim())w.err='Add your name so we can address your edition.';
  else if(w.step===1&&!(+w.age>=8&&+w.age<=100))w.err='Enter an age between 8 and 100.';
  else if(w.step===3&&!w.topics.length)w.err='Pick at least one interest to continue.';
  if(w.err){renderWizard();return}
  if(w.step<STEPS.length-1){w.step++;renderWizard();$('#v-profile').scrollTop=0;return}
  await finish();
}
async function finish(){
  const w=wiz, age=+w.age, minor=age<18; let topics=[...w.topics];
  const items=w.other.split(/[,;\n]| and /i).map(s=>s.trim()).filter(Boolean).slice(0,2);
  const blocked=[],pending=[],matched=[];
  items.forEach(it=>{
    if(minor&&BLOCK.test(it)){blocked.push(it);return}
    const m=matchTopics(it); if(m.length){m.forEach(id=>{if(!topics.includes(id)){topics.push(id);matched.push(SUB[id].name)}})}else pending.push(it)});
  const p={name:w.name.trim(),age,email:w.email.trim(),guardian:minor&&w.guardian,topics,other:items.join(', '),pending,avoid:w.avoid.trim(),fav:(profile?.fav||[]).filter(t=>topics.includes(t)),pages:w.pages,style:w.style,savedAt:Date.now()};
  await saveEverywhere(p); wiz=null;
  const bits=[]; if(blocked.length)bits.push('We skipped "'+blocked.join('", "')+'" because it is not available for readers under 18.');
  if(pending.length)bits.push('We will watch every story for "'+pending.join('", "')+'" and show matches.');
  if(matched.length)bits.push('Matched your request to '+matched.join(', ')+'.');
  if(signupMsg)bits.push(signupMsg);
  tab='cards'; route();
  if(bits.length){const d=document.createElement('div');d.className='pad';d.innerHTML='<div class="note good" style="margin:0">'+bits.map(esc).join(' ')+'</div>';$('#v-cards').prepend(d)}
}

/* ---- profile tab ---- */
const favsHtml=p=>p.topics.map(t=>'<button type="button" class="ch" data-t="'+t+'" aria-pressed="'+((p.fav||[]).includes(t))+'">'+esc(SUB[t].name)+'</button>').join('');
function renderProfile(){
  const p=profile,g=sigGet(),minor=isMinor(p.age);
  const heads=HEADS.map(h=>{const n=h.subs.filter(x=>p.topics.includes(x.id)).length;return '<details class="head" style="--c:'+h.c+'"><summary><span class="dot"></span>'+esc(h.name)+'<span class="cnt">'+(n?n+' selected':'')+'</span><svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></summary><div class="chips" data-h="'+h.id+'">'+h.subs.map(x=>'<button type="button" class="ch" data-t="'+x.id+'" aria-pressed="'+p.topics.includes(x.id)+'">'+esc(x.name)+(wipOf(x)?'<span class="soon">in progress</span>':'')+'</button>').join('')+'</div></details>'}).join('');
  $('#v-profile').innerHTML='<div class="pad"><h1>Your profile</h1><p class="lede">Changes save as you make them.</p>'+
   '<div class="sum"><div><b>Name</b>: '+esc(p.name)+'</div><div><b>Age</b>: '+esc(p.age)+'</div></div>'+
   '<div class="sum"><b>Your top picks</b> <span class="hint">Up to 3. They lead your cards and your paper.</span><div class="chips" id="favs" style="margin-top:8px">'+favsHtml(p)+'</div></div>'+
   '<h2 class="h2s">Interests</h2><div id="qi">'+heads+'</div>'+
   '<div class="fld"><span class="lab">Paper length</span><div class="seg" id="qlen"><button type="button" class="ch" data-n="2" aria-pressed="'+(+p.pages===2)+'">2 pages</button><button type="button" class="ch" data-n="3" aria-pressed="'+(+p.pages===3)+'">3 pages</button></div></div>'+
   '<div class="fld"><span class="lab">Paper style</span><div class="seg" id="qsty"><button type="button" class="ch" data-s="colour" aria-pressed="'+(p.style!=='plain')+'">Colour</button><button type="button" class="ch" data-s="plain" aria-pressed="'+(p.style==='plain')+'">Plain</button></div></div>'+
   '<div class="fld"><label for="qkw">Keywords you follow</label><input type="text" id="qkw" maxlength="80" value="'+esc((p.pending||[]).join(', '))+'" placeholder="A person, team or company, separated by commas"><span class="hint">We match these against every story, whatever the topic.</span></div>'+
   '<div class="fld"><label for="qav">Anything you do not want to see?</label><input type="text" id="qav" maxlength="80" value="'+esc(p.avoid||'')+'"></div>'+
   '<h2 class="h2s">Saved stories</h2><div class="sum" id="saved">'+(g.saved.length?g.saved.map(x=>'<div class="sv"><a href="'+esc(x.url||'#')+'" target="_blank" rel="noopener noreferrer">'+esc(x.headline)+'</a><span class="hint">'+esc(x.outlet)+'</span><button type="button" class="rm" data-id="'+esc(x.id)+'" aria-label="Remove saved story">Remove</button></div>').join(''):'<span class="hint">Tap the bookmark on any card to keep a story here.</span>')+'</div>'+
   (signupMsg?'<div class="note">'+esc(signupMsg)+'</div>':'')+
   '<div class="nav2 one" style="gap:10px"><button class="btn ghost" id="edit">Change name or age</button><button class="btn danger" id="del">Delete my data</button></div>'+
   '<p class="hint" style="margin-top:12px">Deleting removes your profile, likes and saved stories from this device. Nothing is stored anywhere else.</p></div>';
  const save=()=>{saveEverywhere(profile)};
  const favs=()=>{$('#favs').innerHTML=favsHtml(profile)};
  $('#favs').onclick=e=>{const b=e.target.closest('button');if(!b)return;const f=new Set(profile.fav||[]),t=b.dataset.t;if(f.has(t))f.delete(t);else if(f.size<3)f.add(t);profile.fav=[...f];save();favs()};
  document.querySelectorAll('#qi .chips').forEach(c=>c.onclick=e=>{const b=e.target.closest('button');if(!b)return;const id=b.dataset.t,i=profile.topics.indexOf(id);if(i>=0&&profile.topics.length<2)return;
    if(i<0)profile.topics.push(id);else{profile.topics.splice(i,1);profile.fav=(profile.fav||[]).filter(t=>t!==id)}
    b.setAttribute('aria-pressed',String(i<0));const h=HEADS.find(x=>x.id===c.dataset.h),n=h.subs.filter(x=>profile.topics.includes(x.id)).length;c.closest('.head').querySelector('.cnt').textContent=n?n+' selected':'';save();favs()});
  $('#qlen').onclick=e=>{const b=e.target.closest('button');if(!b)return;profile.pages=+b.dataset.n;[...$('#qlen').children].forEach(x=>x.setAttribute('aria-pressed',String(x===b)));save()};
  $('#qsty').onclick=e=>{const b=e.target.closest('button');if(!b)return;profile.style=b.dataset.s;[...$('#qsty').children].forEach(x=>x.setAttribute('aria-pressed',String(x===b)));save()};
  $('#qkw').onchange=e=>{profile.pending=e.target.value.split(/[,;\n]/).map(x=>x.trim()).filter(x=>x.length>=3&&!(minor&&BLOCK.test(x))).slice(0,4);e.target.value=profile.pending.join(', ');save()};
  $('#qav').onchange=e=>{profile.avoid=e.target.value.trim();save()};
  $('#saved').onclick=e=>{const b=e.target.closest('.rm');if(!b)return;const g2=sigGet();g2.saved=g2.saved.filter(x=>x.id!==b.dataset.id);sigSet(g2);renderProfile()};
  $('#edit').onclick=()=>{wiz=newWiz();renderWizard()};
  $('#del').onclick=function(){if(this.dataset.sure){try{localStorage.removeItem('tst-sig');localStorage.removeItem('tst-paper')}catch(e){}wipe()}else{this.dataset.sure=1;this.textContent='Tap again to delete everything'}};
}

/* ---- shell ---- */
function route(){
  const onboarding=!profile||wiz;
  $('#nav').hidden=!!onboarding;
  document.body.classList.toggle('pv',!onboarding&&tab==='paper');
  ['cards','paper','profile'].forEach(k=>{$('#v-'+k).hidden=onboarding?k!=='profile':k!==tab;$('#t-'+k).setAttribute('aria-selected',String(k===tab))});
  if(onboarding){$('#pos').textContent='';renderWizard();return}
  if(tab==='cards')renderCards(); else{$('#pos').textContent='';tab==='paper'?renderPaper():renderProfile()}
}