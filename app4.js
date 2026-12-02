function hashOf(t){let h=0;for(const c of String(t))h=(h*31+c.charCodeAt(0))|0;return Math.abs(h)}
const WORDS={stocks:'STOCKS',ipos:'IPOS',finance:'FINANCE',f1:'F1',ott:'OTT',gadgets:'GADGETS',fashion:'FASHION',exams:'EXAMS',careers:'CAREERS',climate:'CLIMATE',world:'WORLD',courts:'COURTS',policy:'POLICY',nba:'NBA',ai:'AI'};
function trimUri(c){const svg="<svg xmlns='http://www.w3.org/2000/svg' width='36' height='16' viewBox='0 0 36 16'><g fill='"+c+"'><path d='M4 8C4 2 12 1 13 6C14 11 7 13 4 8Z'/><circle cx='22' cy='8' r='2.6'/><path d='M30 8l3-4 3 4-3 4Z'/></g></svg>";return "url('data:image/svg+xml,"+encodeURIComponent(svg).replace(/'/g,'%27')+"')"}
function wordSvg(sub,acc){const w=WORDS[sub]||(SUB[sub]?SUB[sub].name.split(/[ &·]/)[0]:'NEWS').toUpperCase();const fs=Math.min(124,Math.floor(380/(0.64*w.length)));return '<svg class="gw" viewBox="0 0 400 120" aria-hidden="true"><text x="8" y="'+(fs>100?102:fs+8)+'" font-family="Playfair Display,Georgia,serif" font-weight="900" font-size="'+fs+'" letter-spacing="-3" fill="'+acc+'">'+w+'</text></svg>'}
function arcsSvg(acc){return '<svg class="arcs" viewBox="0 0 300 300" aria-hidden="true"><g fill="none" stroke="'+acc+'" stroke-width="22"><circle cx="260" cy="290" r="110" stroke-opacity=".22"/><circle cx="260" cy="290" r="160" stroke-opacity=".14"/><circle cx="260" cy="290" r="210" stroke-opacity=".09"/></g></svg>'}
function artSvg(sub,acc,seed){const rot=(hashOf(seed)%9)-4;const g=(ART[sub]||ART.world).replace(/ACC/g,acc).replace(/DK/g,'rgba(0,0,0,.25)');return '<svg class="bg" viewBox="0 0 380 330" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><g transform="rotate('+rot+' 190 165)">'+g+'</g></svg>'}

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let profile=null, tab='cards', signupMsg='';

/* ---- storage: this browser always; shared store when the viewer is signed in ---- */
function lsGet(){try{return JSON.parse(localStorage.getItem('tst-profile')||'null')}catch(e){return null}}
function lsSet(p){try{if(p)localStorage.setItem('tst-profile',JSON.stringify(p));else localStorage.removeItem('tst-profile')}catch(e){}}
let dbh=null, uid=null;
async function initDb(){
  try{
    const [db,user]=await Promise.all([window.claude.use('db'),window.claude.use('user')]);
    if(!db||!user)return;
    uid=await user.id(); if(!uid)return;
    dbh=db;
    const snap=await Promise.race([db.collection('data/users/'+uid).doc('profile').get(),new Promise(r=>setTimeout(()=>r(null),8000))]);
    if(snap&&snap.exists&&!profile){profile=snap.data();lsSet(profile);route()}
  }catch(e){dbh=null}
}
async function saveEverywhere(p){
  profile=p; lsSet(p); signupMsg='';
  if(!dbh||!uid){return}
  try{
    await dbh.collection('data/users/'+uid).doc('profile').set(p);
    await dbh.collection('signups').doc(uid).set({name:p.name,email:p.email,age:p.age,topics:p.topics,consent:true,guardian:!!p.guardian,pages:p.pages,style:p.style,other:p.other,avoid:p.avoid,ts:Date.now()});
  }catch(e){signupMsg='Your profile is saved on this device, but the sign-up record could not be updated. Try again from the Profile tab.'}
}
async function wipe(){
  try{if(dbh&&uid){await dbh.collection('signups').doc(uid).delete();await dbh.collection('data/users/'+uid).doc('profile').delete()}}catch(e){}
  profile=null; lsSet(null); wiz=null; route();
}

const isMinor=a=>a!=null&&a!==''&&+a<18;
/* a sub-head is 'in progress' only when today's live edition has no stories for it (falls back to the static flag before live data loads) */
function wipOf(sub){return EDITION.sample?!!sub.wip:!STORIES.some(x=>x.topic===sub.id)}
function matchTopics(text){return Object.values(SUB).filter(s=>s.kw.test(text)).map(s=>s.id)}

/* ---- cards ---- */
const FEED_URL='https://raw.githubusercontent.com/test06tarun-jpg/ts-times-news/main/stories.json'; /* set to the stories.json address once the news pipeline is running */
function okForReader(s){return !(s.sensitive&&isMinor(profile.age))}
function avoidRe(){const t=(profile?.avoid||'').split(/[,;\n]| and /i).map(x=>x.trim()).filter(x=>x.length>1).map(x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));return t.length?new RegExp('\\b('+t.join('|')+')','i'):null}
function okAll(s){const a=avoidRe();return okForReader(s)&&!(a&&a.test(s.headline+' '+(s.sub||'')+' '+(s.card||'')))}
function sigGet(){try{return JSON.parse(localStorage.getItem('tst-sig')||'null')||{likes:{},saved:[]}}catch(e){return {likes:{},saved:[]}}}
function sigSet(x){try{localStorage.setItem('tst-sig',JSON.stringify(x))}catch(e){}}
function likedBoost(){const c={};Object.values(sigGet().likes).forEach(t=>c[t]=(c[t]||0)+1);return c}
function kwList(){return (profile?.pending||[]).map(x=>String(x).trim()).filter(x=>x.length>=3).slice(0,4)}
/* one ranking for Cards and Paper: story strength + interest weight + likes, with a penalty so one topic cannot crowd out the rest. Followed keywords pull matching stories from every topic. */
function rankFor(topics){
  const fav=new Set(profile?.fav||[]),sel=new Set(topics),lb=likedBoost(),pool=STORIES.filter(s=>sel.has(s.topic)&&okAll(s)),seen=new Set(pool.map(s=>s.id)),taken={},out=[];
  kwList().forEach(k=>{const re=new RegExp('\\b'+k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i');let n=0;
    STORIES.forEach(s=>{if(n<3&&!seen.has(s.id)&&okAll(s)&&re.test(s.headline+' '+(s.card||'')+' '+(s.deck||''))){seen.add(s.id);n++;pool.push({...s,_kw:k,score:(+s.score||0)+2})}})});
  while(pool.length){let bi=0,bv=-1e9;
    pool.forEach((s,i)=>{const v=(+s.score||0)+(fav.has(s.topic)?3:0)+0.6*Math.min(lb[s.topic]||0,5)-2.2*(taken[s._kw||s.topic]||0);if(v>bv){bv=v;bi=i}});
    const x=pool.splice(bi,1)[0],k=x._kw||x.topic;taken[k]=(taken[k]||0)+1;out.push(x)}
  return out}
function visibleStories(){return rankFor(profile?.topics||[])}
function loadCache(){try{const c=JSON.parse(localStorage.getItem('tst-edition')||'null');if(c&&c.stories&&c.stories.length){STORIES=c.stories.filter(x=>SUB[x.topic]);MARKETS=c.markets||[];EDITION={date:c.date,stamp:c.stamp,sample:false,gen:c.gen}}}catch(e){}}
function applyEdition(next,d,gen,render){STORIES=next;MARKETS=d.markets||[];EDITION={date:d.date,stamp:d.stamp,sample:false,gen};PENDING=null;const f=$('#fresh');if(f)f.hidden=true;if(render)route()}
function showFresh(){let f=$('#fresh');if(!f){f=document.createElement('button');f.id='fresh';f.className='fresh';f.type='button';f.textContent='Newer stories are ready. Tap to refresh';f.onclick=()=>{if(PENDING)applyEdition(PENDING.next,PENDING.d,PENDING.gen,true)};document.querySelector('main').appendChild(f)}f.hidden=false}
async function loadLive(){
  if(!FEED_URL)return;
  try{
    const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),8000);
    const r=await fetch(FEED_URL+'?t='+Date.now(),{signal:ctl.signal,cache:'no-store'});clearTimeout(t);
    const d=await r.json(); if(!d.stories||!d.stories.length)return;
    const next=d.stories.filter(x=>SUB[x.topic]),gen=d.generated_at||d.stamp;
    try{localStorage.setItem('tst-edition',JSON.stringify({gen,date:d.date,stamp:d.stamp,markets:d.markets||[],stories:next}))}catch(e){}
    if(!EDITION.sample&&EDITION.gen===gen)return;
    if(EDITION.sample||!profile||wiz||tab==='profile')applyEdition(next,d,gen,!!profile&&!wiz&&tab!=='profile');
    else{PENDING={next,d,gen};showFresh()}
  }catch(e){/* keep what is on screen if the live file cannot be loaded */}
}
function labelOf(s){return /SportRadar/i.test(s.source)?'data':s.label}
function chip(s){const l=labelOf(s);
  const t={multi:'Two or more sources',single:'Single source',data:'Live data feed'}[l];
  const ic=l==='multi'?'<path d="M5 12l4 4 10-10" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>':l==='single'?'<circle cx="12" cy="12" r="4" fill="currentColor"/>':'<path d="M4 12h4l3-6 3 12 3-6h3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>';
  return '<span class="chip '+l+'"><svg width="13" height="13" viewBox="0 0 24 24">'+ic+'</svg>'+t+'</span>'}
/* ---- Movies / OTT story-type blocks: only facts that passed the source-text check are ever shown ---- */
const TYPE_LABEL={box_office:'Box office',awards:'Awards',review_reception:'Reviews',ott_release:'Streaming',film_development:'In the works'};
const fmtD=v=>/^\d{4}-\d{2}-\d{2}$/.test(String(v))?new Date(v+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'}):String(v);
const fchip=(l,v)=>(v===undefined||v===null||v===''||(Array.isArray(v)&&!v.length))?'':'<span class="fc"><em>'+esc(l)+'</em>'+esc(Array.isArray(v)?v.join(', '):v)+'</span>';
function factBlock(s,max){
  const t=s.type,d=s.details||{};if(!t||!TYPE_LABEL[t]||!Object.keys(d).length)return '';
  const L=TYPE_LABEL[t];let main='',chips=[];
  if(t==='box_office'){const sym=d.currency==='INR'?'₹':d.currency==='USD'?'$':'';
    main='<i>'+esc(sym+d.collection_value+' '+d.unit)+'</i><span>'+esc([d.collection_basis,d.territory,d.period,d.as_of?'as of '+fmtD(d.as_of):''].filter(Boolean).join(' · '))+'</span>'}
  else if(t==='ott_release'){main='<i>'+esc(d.platform||'Streaming')+'</i>'+(d.premiere_date?'<span>from '+esc(fmtD(d.premiere_date))+'</span>':'');
    chips=[fchip('Format',d.format),fchip('Audio',d.audio_languages),fchip('Subtitles',d.subtitle_languages),fchip('In',d.availability_region)]}
  else if(t==='awards'){main='<i class="st">'+esc(d.recognition_status||d.event)+'</i><span>'+esc([d.recognition_status?d.event:'',d.category,d.event_date?fmtD(d.event_date):''].filter(Boolean).join(' · '))+'</span>'}
  else if(t==='review_reception'){main='<i>'+esc(d.rating!==undefined&&d.rating_scale?d.rating+' / '+d.rating_scale:(d.reception_summary||'Reception'))+'</i><span>'+esc([d.rating!==undefined&&d.rating_scale?d.reception_summary:'',d.review_count?d.review_count+' reviews counted':'',d.audience_response].filter(Boolean).join(' · '))+'</span>'}
  else{chips=[fchip('Status',d.production_status),fchip('Director',d.director),fchip('Cast',d.cast),fchip('Where',d.production_location),fchip('Release',d.release_date?fmtD(d.release_date):''),fchip('House',d.production_house)]}
  chips=chips.filter(Boolean).slice(0,max||4);
  return '<div class="fb t-'+t+'"><b>'+L+'</b>'+main+(chips.length?'<div class="fcs">'+chips.join('')+'</div>':'')+'</div>'}