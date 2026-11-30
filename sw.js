const V="ctodrs-v5";
const SHELL=["/","/offline.html","/icon-192.png"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
 const r=e.request,u=new URL(r.url);
 if(r.method!=="GET"||u.origin!==location.origin)return;
 if(u.pathname.startsWith("/videos/"))return; // never cached or precached: the browser streams from the network
 if(u.pathname.startsWith("/api")||u.pathname.startsWith("/admin")||u.pathname.startsWith("/orbit")||u.pathname.startsWith("/app/"))return;
 if(r.mode==="navigate"){
  e.respondWith(fetch(r).then(x=>{const cp=x.clone();if(x.ok)caches.open(V).then(c=>c.put(u.pathname==="/"?"/":r,cp));return x;}).catch(()=>caches.match(r).then(h=>h||caches.match("/")).then(h=>h||caches.match("/offline.html"))));return;
 }
 e.respondWith(caches.match(r).then(hit=>{
  const net=fetch(r).then(x=>{if(x.ok){const cp=x.clone();caches.open(V).then(c=>c.put(r,cp));}return x;}).catch(()=>hit);
  return hit||net;
 }));
});

self.addEventListener("push",e=>{e.waitUntil((async()=>{
 let d={};try{d=await (await fetch("/api/latest-update",{cache:"no-store"})).json();}catch(x){}
 if(!d||!d.tag)return; // nothing real to announce: show nothing
 const ar=(self.registration.scope,true);
 await self.registration.showNotification("تحديث جديد: "+d.ar+" "+d.tag,{body:"New update: "+d.en+" "+d.tag,icon:"/icon-192.png",badge:"/icon-192.png",tag:"upd-"+d.id,data:{id:d.id}});
})());});
self.addEventListener("notificationclick",e=>{e.notification.close();const id=e.notification.data&&e.notification.data.id;
 e.waitUntil(self.clients.matchAll({type:"window"}).then(cs=>{const u="/"+(id?"#app="+id:"");for(const c of cs){if("focus"in c){c.navigate(u).catch(()=>{});return c.focus();}}return self.clients.openWindow(u);}));});
