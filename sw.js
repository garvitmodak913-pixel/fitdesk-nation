const C='fitdesk-v8-2',PRE=['./','index.html','manifest.json','icon-192.png','icon-512.png','logo-full.png','logo-mark.png','login.jpg','gym-dark.jpg','gym-bright.jpg','quote.jpg','privacy.html','terms.html','config.js','login.mp4'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>Promise.allSettled(PRE.map(u=>c.add(u)))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!=C).map(x=>caches.delete(x)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
const r=e.request;if(r.method!='GET'||r.headers.has('range'))return;
const u=new URL(r.url),ext=['www.gstatic.com','cdnjs.cloudflare.com','fonts.googleapis.com','fonts.gstatic.com'].includes(u.hostname);
if(u.origin==location.origin){
e.respondWith(fetch(r).then(x=>{if(x.ok){const y=x.clone();caches.open(C).then(c=>c.put(r,y))}return x}).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode=='navigate'?caches.match('index.html'):Response.error()))))
}else if(ext){
e.respondWith(caches.match(r).then(m=>m||fetch(r).then(x=>{const y=x.clone();caches.open(C).then(c=>c.put(r,y));return x})))
}});
