const HEART='<path d="M12 21s-7-4.6-9.3-9.2C1.2 8.6 3 5 6.4 5c2 0 3.4 1.1 5.6 3.2C14.2 6.1 15.6 5 17.6 5 21 5 22.8 8.6 21.3 11.8 19 16.4 12 21 12 21z"/>',MARK='<path d="M6 3h12v18l-6-4-6 4z"/>';
function actsHtml(s){const g=sigGet(),l=!!g.likes[s.id],sv=g.saved.some(x=>x.id===s.id),b=(k,lab,on,ic)=>'<button type="button" class="act" data-act="'+k+'" data-id="'+esc(s.id)+'" aria-pressed="'+on+'" aria-label="'+lab+'"><svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" stroke-linejoin="round">'+ic+'</svg></button>';
  return '<span class="acts">'+b('like','Like this story',l,HEART)+b('save','Save this story',sv,MARK)+'</span>'}
function actClick(e){const b=e.target.closest('.act');if(!b)return;const id=b.dataset.id,s=STORIES.find(x=>x.id===id);if(!s)return;const g=sigGet(),on=b.getAttribute('aria-pressed')!=='true';
  if(b.dataset.act==='like'){if(on)g.likes[id]=s.topic;else delete g.likes[id]}
  else{g.saved=g.saved.filter(x=>x.id!==id);if(on)g.saved.unshift({id,headline:s.headline,url:(s.sources&&s.sources[0]&&s.sources[0].url)||'',outlet:outletsOf(s)[0]||'',topic:s.topic,ts:Date.now()});g.saved=g.saved.slice(0,60)}
  sigSet(g);b.setAttribute('aria-pressed',String(on))}
function cardHtml(s,i,sug){
  const extra=(s.full||[]).filter(p=>!s.card.includes(p.trim()));
  const sub=SUB[s.topic]||SUB.stocks, h=HEAD[s.topic]||HEADS[0];
  const edu=isMinor(profile.age)&&sub.edu?'<div class="edu">For learning only. This is not advice to buy or sell.</div>':'';
  const img=s.img?'<img src="'+esc(s.img)+'" alt="" loading="lazy">'+(s.credit?'<span class="credit">'+esc(s.credit)+'</span>':''):'';
  const ic='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(ICON[s.topic]||'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>')+'</svg>';
  const body=s.card&&!/^Read the full report/.test(s.card)?s.card:'', hl=s.headline.length, hc=(hl<=50?'h-s':hl<=90?'h-m':'h-l')+(body?'':' nobody'), acc=ACCENT[h.id]||'#F6D34A';
  return '<article class="card" data-i="'+i+'"><div class="cardin" style="--c:'+h.c+';--a:'+acc+';--trim:'+trimUri(acc)+'">'+wordSvg(s.topic,acc)+
   '<div class="art">'+arcsSvg(acc)+artSvg(s.topic,acc,s.id||s.headline)+img+'<div class="tagrow">'+ic+'<span>'+esc(s._kw?'Following · '+s._kw:h.name)+'</span>'+(sug?'<span class="sug">Suggested</span>':'')+'</div></div>'+
   '<div class="cbody"><h2 class="'+hc+'">'+esc(s.headline)+'</h2>'+(s.sub?'<p class="sub">'+esc(s.sub)+'</p>':'')+
   (body?'<p>'+esc(body)+'</p>':'')+factBlock(s,3)+'<div class="meta">'+chip(s)+'<span>'+(s.sources&&s.sources.length?s.sources.map(o=>'<a href="'+esc(o.url)+'" target="_blank" rel="noopener noreferrer">'+esc(o.outlet)+'</a>').join(', ')+' · '+esc((s.source.match(/\(([^)]*)\)$/)||[,''])[1]):esc(s.source))+'</span>'+(s.ai?'<span class="aitag">AI-written summary</span>':'')+actsHtml(s)+'</div>'+
   (s.why?'<div class="why"><b>Why it matters</b>'+esc(s.why)+'</div>':'')+edu+
   (extra.length?'<div class="full" hidden>'+extra.map(p=>'<p>'+esc(p)+'</p>').join('')+'</div>'+
   '<button class="more" aria-expanded="false"><span>More detail</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></button>':'')+'</div></div></article>';
}
function renderCards(){
  const v=$('#v-cards'), list=visibleStories(), have=new Set(list.map(s=>s.topic));
  const quiet=(profile.topics||[]).filter(t=>!have.has(t)).map(t=>SUB[t].name);
  const pool=STORIES.filter(x=>!(profile.topics||[]).includes(x.topic)&&okAll(x)&&(profile.age>=18||!BLOCK.test(x.headline+' '+x.card)));
  const seen=new Set(), sug=[...pool.filter(x=>!seen.has(HEAD[x.topic].id)&&seen.add(HEAD[x.topic].id)),...pool].filter((x,i,a)=>a.indexOf(x)===i).slice(0,4);
  let h=list.map((x,i)=>cardHtml(x,i)).join('');
  h+='<article class="card end" data-i="'+list.length+'"><div class="cardin"><div class="tick"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 12l4 4 10-10"/></svg></div>'+
   '<h2>You’re all caught up</h2><p>'+(list.length?'You have read every verified story we have for your topics today.':'We have no verified stories for your topics yet.')+'</p><p class="hint">'+(EDITION.sample?'Sample edition. ':'')+esc(EDITION.stamp)+', '+esc(EDITION.date)+'.</p>'+
   (quiet.length?'<div class="quiet"><b>Still being researched:</b> '+esc(quiet.join(', '))+'. We are finding reliable sources for these and will show them once they pass our checks.</div>':'')+
   (sug.length?'<div class="quiet"><b>Want a bit more?</b> Scroll down for '+sug.length+' stories from other topics.</div>':'')+'</div></article>';
  h+=sug.map((x,i)=>cardHtml(x,list.length+1+i,true)).join('');
  v.innerHTML=h; v.scrollTop=0;
  v.onclick=actClick;
  v.querySelectorAll('.more').forEach(b=>b.onclick=()=>{const f=b.parentElement.querySelector('.full');const o=f.hidden;f.hidden=!o;b.setAttribute('aria-expanded',String(o));b.firstElementChild.textContent=o?'Show less':'More detail'});
  watchPos(list.length,sug.length);
}
let io=null;
function watchPos(n,m){
  if(io)io.disconnect();
  io=new IntersectionObserver(es=>{es.forEach(e=>{if(e.isIntersecting&&e.intersectionRatio>.5){const i=+e.target.dataset.i;$('#pos').textContent=i<n?(i+1)+' of '+n:i===n?'All caught up':'Suggested '+(i-n)+' of '+m}})},{root:$('#v-cards'),threshold:[.5]});
  $('#v-cards').querySelectorAll('.card').forEach(c=>io.observe(c));
  $('#pos').textContent=n?'1 of '+n:'';
}

/* ---- paper ---- */
function bodyOf(s){return s.card&&!/^Read the full report/.test(s.card)?s.card:''}
const deckOf=s=>s.deck||bodyOf(s);
const nice=o=>/^https?:\/\//i.test(o)?o.replace(/^https?:\/\/(www\.)?/i,'').replace(/[\/].*$/,''):o;
const outletsOf=s=>(s.sources&&s.sources.length?s.sources.map(x=>x.outlet):[s.source]).map(nice);
const cut=(t,n)=>t.length>n?t.slice(0,n).replace(/\s+\S*$/,'')+'…':t;
function pMeta(s,n){const l=labelOf(s),tag=l==='multi'?'Two or more sources':l==='data'?'Live data':'Single source';return '<div class="pm">'+esc(outletsOf(s).slice(0,n||2).join(', '))+' · '+tag+(s.ai?' · AI summary':'')+'</div>'}
const mkFmt=n=>n.toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
function marketsHtml(){
  const f=(MARKETS||[]).filter(m=>m.asof&&Date.now()-Date.parse(m.asof)<72*3600e3);
  if(!f.length)return '';
  const when=new Date(Math.max(...f.map(m=>Date.parse(m.asof)))).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'});
  return '<div class="mk">'+f.map(m=>'<div class="'+(m.change>=0?'up':'dn')+'"><b>'+esc(m.name)+'</b><i>'+mkFmt(m.price)+'</i><span>'+(m.change>=0?'+':'−')+mkFmt(Math.abs(m.change))+' ('+(m.pct>=0?'+':'−')+Math.abs(m.pct).toFixed(2)+'%)</span></div>').join('')+'<small>Delayed · '+esc(when)+' IST</small></div>'}
function pLink(s){const u=s.sources&&s.sources[0]&&s.sources[0].url;return u?'<a href="'+esc(u)+'" target="_blank" rel="noopener noreferrer">'+esc(s.headline)+'</a>':esc(s.headline)}
function pArt(s,cls){const h=HEAD[s.topic],acc=ACCENT[h.id]||'#F6D34A';return '<div class="part '+(cls||'')+'" style="--c:'+h.c+';--trim:'+trimUri(acc)+'">'+arcsSvg(acc)+artSvg(s.topic,acc,s.id||s.headline)+'</div>'}
const pk=s=>'<div class="pk">'+esc(s.kicker)+'</div>';
function pMid(s){const d=deckOf(s);return '<article class="ps mid" style="--c:'+HEAD[s.topic].c+'">'+pk(s)+'<h4>'+pLink(s)+'</h4>'+(d?'<p>'+esc(cut(d,150))+'</p>':'')+factBlock(s,2)+pMeta(s)+'</article>'}
function pSmall(s){const d=deckOf(s);return '<article class="ps" style="--c:'+HEAD[s.topic].c+'">'+pk(s)+'<h5>'+pLink(s)+'</h5>'+(d?'<p>'+esc(cut(d,90))+'</p>':'')+pMeta(s,1)+'</article>'}
function pBriefs(list,title){return list.length?'<div class="brief"><b>'+esc(title)+'</b><ul>'+list.map(s=>'<li style="--c:'+HEAD[s.topic].c+'"><em>'+esc(s.kicker)+'</em>'+pLink(s)+' <span>'+esc(outletsOf(s)[0])+'</span></li>').join('')+'</ul></div>':''}
function pLead(s){
  const d=deckOf(s),o=outletsOf(s),multi=o.length>1;
  return '<article class="lead" style="--c:'+HEAD[s.topic].c+'"><span class="tag">Lead story · '+esc(s.kicker)+'</span><h2>'+pLink(s)+'</h2><div class="leadrow">'+pArt(s)+'<div class="lbody">'+
   (d?'<p class="'+(d.length>300?'two':'')+'">'+esc(d)+'</p>':'')+
   factBlock(s,5)+
   (s.why?'<div class="also why2"><b>Why it matters</b>'+esc(s.why)+'</div>':'')+
   '<div class="also"><b>'+(multi?'Also reported by':'Reported by')+'</b>'+esc(multi?o.slice(0,4).join(', ')+'. Confirmed by '+o.length+' outlets.':o[0]+'. One outlet so far; read it at the source.')+'</div></div></div></article>'}
function planSec(c,rows){const side=Math.min(2,c-1),r=c-1-side,row1=r>0?Math.min(3,r):0,row2=rows>1?Math.min(3,Math.max(0,r-3)):0;return {side,row1,row2,br:Math.max(0,r-row1-row2)}}
function secEst(c,rows,compact){const p=planSec(c,rows);let h=9+(p.side?(compact?44:70):(compact?30:48));if(p.row1)h+=compact?30:36;if(p.row2)h+=34;if(p.br)h+=9+Math.ceil(p.br/2)*7;return h}