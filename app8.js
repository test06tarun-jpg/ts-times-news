document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{tab=b.dataset.v;route()});
profile=lsGet(); loadCache(); route(); initDb(); loadLive();
if('serviceWorker' in navigator&&/^https?:/.test(location.protocol))navigator.serviceWorker.register('sw.js').catch(()=>{});
