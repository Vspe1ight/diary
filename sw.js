const C='diary-v297';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.endsWith('version.json'))return;
  const isCode=u.pathname.endsWith('.js')||u.pathname.endsWith('.html')||u.pathname.endsWith('/');
  e.respondWith(
    fetch(e.request.url,{cache:isCode?'no-store':'no-cache',credentials:'same-origin'})
      .then(r=>{if(r.ok){const c=r.clone();caches.open(C).then(x=>x.put(u.pathname,c))}return r})
      .catch(()=>caches.match(u.pathname))
  );
});
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch(x){}
  e.waitUntil(self.registration.showNotification(d.title||'日记本',{body:d.body||'今天想记下什么？来写几句吧。',icon:'icon-192.png',tag:'daily'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(l=>l[0]?l[0].focus():clients.openWindow('./')))});
// release 297