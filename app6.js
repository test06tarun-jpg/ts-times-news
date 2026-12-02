function secHtml(h,list,rows,compact){
  const L=list.slice(),fi=L.slice(0,3).findIndex(s=>deckOf(s)),f=L.splice(fi>0?fi:0,1)[0],p=planSec(list.length,rows);
  const side=L.splice(0,p.side),r1=L.splice(0,p.row1),r2=L.splice(0,p.row2),br=L.splice(0,p.br),d=deckOf(f);
  const rowH=a=>a.length?'<div class="row3" style="--k:'+a.length+'">'+a.map(pSmall).join('')+'</div>':'';
  const fs='<article class="fs" style="--c:'+h.c+'">'+(compact?'':pArt(f,side.length?'wide':''))+'<div class="ft">'+pk(f)+'<h3>'+pLink(f)+'</h3>'+(d?'<p>'+esc(cut(d,compact?170:320))+'</p>':'')+factBlock(f,compact?2:4)+pMeta(f,3)+'</div></article>';
  return '<section class="sec'+(compact?' compact':'')+'" style="--c:'+h.c+'"><div class="secbar"><span>'+esc(h.name)+'</span><em>'+list.length+' '+(list.length===1?'story':'stories')+'</em></div>'+
   '<div class="feat'+(side.length?'':' solo')+'">'+fs+(side.length?'<div class="side">'+side.map(pMid).join('')+'</div>':'')+'</div>'+rowH(r1)+rowH(r2)+pBriefs(br,'In brief')+'</section>'}
function buildPaper(){
  const n=Math.max(2,+profile.pages||3),list=visibleStories();
  if(!list.length)return null;
  const li=list.slice(0,6).findIndex(s=>deckOf(s)),lead=list.splice(li>0?li:0,1)[0],front=list.splice(0,3),fbrief=list.splice(0,4);
  const by={};list.slice(0,(n-1)*14).forEach(s=>{const k=HEAD[s.topic].id;(by[k]=by[k]||[]).push(s)});
  const heads=HEADS.filter(h=>by[h.id]).sort((a,b)=>by[b.id].length-by[a.id].length);
  const pages=Array.from({length:n-1},()=>({heads:[],cnt:0}));
  heads.forEach(h=>{const q=pages.reduce((x,y)=>y.cnt<x.cnt?y:x);q.heads.push(h);q.cnt+=by[h.id].length});
  const more=[],LIM=250;
  pages.forEach(q=>{
    q.heads.sort((x,y)=>HEADS.indexOf(x)-HEADS.indexOf(y));
    q.compact=q.heads.length>=3; q.rows=q.heads.length===1?2:1;
    const tot=()=>q.heads.reduce((a,h)=>a+secEst(by[h.id].length,q.rows,q.compact)+12,0);
    while(tot()>LIM){
      const big=q.heads.filter(h=>by[h.id].length>1).sort((a,b)=>secEst(by[b.id].length,q.rows,q.compact)-secEst(by[a.id].length,q.rows,q.compact))[0];
      if(big){by[big.id].pop();continue}
      const last=q.heads[q.heads.length-1];more.push(...by[last.id]);delete by[last.id];q.heads.pop()}
    q.used=tot()});
  return {lead,front,fbrief,by,more,pages:pages.filter(q=>q.heads.length)}}
function paperHtml(P){
  const trim=(c)=>'<div class="trimline" style="--trim:'+trimUri(c)+'"></div>';
  const foot=(pg,list)=>{const o=[...new Set(list.flatMap(s=>outletsOf(s)))].slice(0,7);return trim('#1B1A17')+'<div class="pfoot"><span>T.S Times · Page '+pg+' · Prepared for '+esc(profile.name)+'</span><span>Sources: '+esc(o.join(', '))+'</span></div>'};
  const cells=[];P.pages.forEach((q,i)=>q.heads.forEach(h=>cells.push('<div style="--c:'+h.c+'"><b>'+esc(h.name)+'</b><i>p.'+(i+2)+'</i><span>'+P.by[h.id].length+' stories</span></div>')));
  let h='<section class="sheet">'+trim('#1B1A17')+'<div class="sheetmain"><header class="mast"><div class="kick">The personal edition</div><div class="mh">T.S Times</div></header>'+
   '<div class="ed"><span>Vol. I · '+esc(EDITION.stamp)+'</span><span>'+esc(EDITION.date)+'</span><span>Prepared for '+esc(profile.name)+'</span></div>'+
   marketsHtml()+(cells.length?'<div class="ticker">'+cells.slice(0,6).join('')+'</div>':'')+pLead(P.lead)+
   (P.front.length?'<section class="sec" style="--c:#1B1A17"><div class="secbar"><span>Top stories for you</span></div><div class="row3" style="--k:'+P.front.length+'">'+P.front.map(pMid).join('')+'</div></section>':'')+
   pBriefs(P.fbrief,'In brief')+'</div>'+foot(1,[P.lead,...P.front,...P.fbrief])+'</section>';
  P.pages.forEach((q,i)=>{
    const last=i===P.pages.length-1,all=q.heads.flatMap(hd=>P.by[hd.id]);
    h+='<section class="sheet">'+trim('#1B1A17')+'<div class="sheetmain"><div class="runhead"><span class="fr">T.S Times</span><span>'+esc(EDITION.date)+'</span><span>'+esc(profile.name)+'’s edition</span></div>'+
     q.heads.map(hd=>secHtml(hd,P.by[hd.id],q.rows,q.compact)).join('')+(last&&P.more.length?pBriefs(P.more,'More headlines'):'')+'</div>'+foot(i+2,all)+'</section>'});
  return h}
/* Fit: lay the pages out in a hidden A4-wide frame, and trim the lowest-ranked stories until nothing overflows. */
async function fitPaper(P){
  let f=document.getElementById('fitf');
  if(!f){f=document.createElement('iframe');f.id='fitf';f.setAttribute('aria-hidden','true');f.tabIndex=-1;f.style.cssText='position:absolute;left:-9999px;top:0;width:794px;height:1300px;border:0;visibility:hidden';document.body.appendChild(f)}
  const d=f.contentDocument;
  d.open();d.write('<!doctype html><html><head><meta charset="utf-8">'+[...document.head.querySelectorAll('link[rel=stylesheet],style')].map(n=>n.outerHTML).join('')+'<style>body{margin:0;background:#fff}.paper{padding:0}.sheet{height:1123px!important;width:794px;max-width:none;margin:0;padding:38px 45px 30px;border:0;border-radius:0;overflow:hidden;box-sizing:border-box}.sheetmain{justify-content:flex-start}</style></head><body><div class="paper" id="pp"></div></body></html>');d.close();
  d.getElementById('pp').innerHTML=paperHtml(P);
  try{await Promise.race([Promise.all(['900 20px "Playfair Display"','700 20px "Playfair Display"','400 14px "Source Serif 4"','italic 400 14px "Source Serif 4"','500 10px Inter','600 10px Inter','700 10px Inter','700 20px UnifrakturCook'].map(x=>d.fonts.load(x))),new Promise(r=>setTimeout(r,3000))]);await d.fonts.ready}catch(e){}
  for(let it=0;it<16;it++){
    d.getElementById('pp').innerHTML=paperHtml(P);
    void d.body.offsetHeight;
    const sheets=[...d.querySelectorAll('.sheet')],bad=sheets.findIndex(s=>s.scrollHeight>s.clientHeight+1);
    if(bad<0)break;
    if(bad===0){if(P.fbrief.length)P.fbrief.pop();else if(P.front.length)P.front.pop();else break;continue}
    const q=P.pages[bad-1];
    if(bad===P.pages.length&&P.more.length){P.more.pop();continue}
    const secs=[...sheets[bad].querySelectorAll('.sec')],ranked=q.heads.map((h,i)=>({h,ht:secs[i]?secs[i].offsetHeight:0})).sort((a,b)=>b.ht-a.ht);
    const big=ranked.find(x=>P.by[x.h.id].length>1);
    if(big){P.by[big.h.id].pop();continue}
    const lastH=q.heads[q.heads.length-1];P.more.push(...P.by[lastH.id]);delete P.by[lastH.id];q.heads.pop();
    if(!q.heads.length){P.pages.splice(bad-1,1)}
  }
  return P}
let paperSeq=0;
async function renderPaper(){
  const v=$('#v-paper'),seq=++paperSeq,P=buildPaper();
  if(!P){v.innerHTML='<div class="pad"><h1>Your paper</h1><p class="lede">There are no verified stories for your topics yet. Check back after the next update.</p></div>';return}
  const show=h=>{v.innerHTML=h;v.scrollTop=0;$('#pdf').onclick=()=>{window.print()}};
  const key=JSON.stringify([EDITION.gen||EDITION.stamp,EDITION.date,profile.name,profile.topics,profile.fav,profile.avoid,profile.pending,profile.pages,profile.style,likedBoost(),(MARKETS||[]).map(m=>m.asof)]);
  try{const c=JSON.parse(localStorage.getItem('tst-paper')||'null');if(c&&c.key===key){show(c.html);return}}catch(e){}
  v.innerHTML='<div class="pad skel"><i></i><i></i><i></i><p class="lede">Setting your pages…</p></div>';
  try{await fitPaper(P)}catch(e){}
  if(seq!==paperSeq||tab!=='paper')return;
  const html='<div class="paper'+(profile.style==='plain'?' plain':'')+'"><div class="pbar"><button class="btn" id="pdf">Download as PDF</button></div>'+paperHtml(P)+'</div>';
  show(html);
  try{localStorage.setItem('tst-paper',JSON.stringify({key,html}))}catch(e){}
}

/* ---- sign-up wizard ---- */
const STEPS=['Your name','Your age','Your privacy','Your interests','Final touches'];
let wiz=null;
function newWiz(){return Object.assign({step:0,name:'',age:'',email:'',consent:false,guardian:false,topics:[],other:'',avoid:'',pages:3,style:'colour',err:''},profile?{...profile,consent:true,guardian:!!profile.guardian,step:0,err:''}:{})}
function renderWizard(){
  if(!wiz)wiz=newWiz(); const w=wiz, minor=isMinor(w.age);
  const prog='<div class="prog" aria-hidden="true">'+STEPS.map((_,i)=>'<i class="'+(i<=w.step?'on':'')+'"></i>').join('')+'</div><div class="stepno">Step '+(w.step+1)+' of '+STEPS.length+'</div>';
  let b='';
  if(w.step===0)b='<h1>Welcome. What should we call you?</h1><p class="lede">We build your edition around you.</p><div class="fld"><label for="name">Name</label><input type="text" id="name" autocomplete="given-name" maxlength="40" value="'+esc(w.name)+'"></div>';
  if(w.step===1)b='<h1>How old are you?</h1><p class="lede">Readers under 18 get a safer set of topics and learning notes on money stories.</p><div class="fld"><label for="age">Age</label><input type="number" id="age" inputmode="numeric" min="8" max="100" value="'+esc(w.age)+'"></div>';
  if(w.step===2)b='<h1>Your privacy</h1><p class="lede">This is a test version. Here is exactly what happens to your details.</p><div class="sum"><div><b>Stays on your phone</b>: your name, age and interests are saved only on this device.</div><div><b>Not collected</b>: we do not ask for your email, and your details are never sent anywhere.</div><div><b>Your control</b>: you can change or delete everything from the Profile tab at any time.</div></div><p class="hint">Stories come from public news feeds. We do not track what you read.</p>';
  if(w.step===3)b='<h1>What do you like to read?</h1><p class="lede">Open a heading and tick what interests you. Pick at least one.</p>'+HEADS.map(h=>{const n=h.subs.filter(s=>w.topics.includes(s.id)).length;
    return '<details class="head" style="--c:'+h.c+'"'+(n||h.id==='biz'?' open':'')+'><summary><span class="dot"></span>'+esc(h.name)+'<span class="cnt">'+(n?n+' selected':'')+'</span><svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></summary>'+
    (h.civ&&minor?'<div class="civ">For readers under 18 this covers civics and policy only. No crime, violence or divisive stories.</div>':'')+
    '<div class="chips" data-h="'+h.id+'">'+h.subs.map(s=>'<button type="button" class="ch" data-t="'+s.id+'" aria-pressed="'+w.topics.includes(s.id)+'">'+esc(s.name)+(wipOf(s)?'<span class="soon">in progress</span>':'')+'</button>').join('')+(h.subs.some(wipOf)?'<p class="hint">In progress: we are still finding reliable sources. Tick them anyway and we will add them as they go live.</p>':'')+'</div></details>'}).join('');
  if(w.step===4)b='<h1>Anything else?</h1><p class="lede">All optional. We match what you type to a section we already cover, and add new ones once we find reliable sources.</p>'+
    '<div class="fld"><label for="other">Something you want to read about</label><textarea id="other" maxlength="120" placeholder="Up to two topics, for example F1 or chess">'+esc(w.other)+'</textarea></div>'+
    '<div class="fld"><label for="avoid">Anything you do not want to see?</label><input type="text" id="avoid" maxlength="80" value="'+esc(w.avoid)+'"></div>'+
    '<div class="fld"><span class="lab">Paper length</span><div class="seg" id="len"><button type="button" class="ch" data-n="2" aria-pressed="'+(+w.pages===2)+'">2 pages</button><button type="button" class="ch" data-n="3" aria-pressed="'+(+w.pages===3)+'">3 pages</button></div></div>'+
    '<div class="fld"><span class="lab">Style</span><div class="seg" id="sty"><button type="button" class="ch" data-s="colour" aria-pressed="'+(w.style!=='plain')+'">Colour</button><button type="button" class="ch" data-s="plain" aria-pressed="'+(w.style==='plain')+'">Plain</button></div></div>';
  const last=w.step===STEPS.length-1;
  $('#v-profile').innerHTML='<form class="pad" id="form" novalidate>'+prog+b+(w.err?'<div class="note bad" role="alert">'+esc(w.err)+'</div>':'')+
   '<div class="nav2'+(w.step===0&&!profile?' one':'')+'">'+(w.step>0||profile?'<button type="button" class="btn ghost" id="back">'+(w.step>0?'Back':'Cancel')+'</button>':'')+'<button class="btn" type="submit">'+(last?(profile?'Save changes':'Build my edition'):'Continue')+'</button></div></form>';
  bindWizard();
}