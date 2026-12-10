const CACHE_NAME="mantra-pwa-v13-absolute-cache-urls";
const APP_SHELL=["./","./index.html","./styles.css","./security.css","./phase4-ui.css","./crypto-core.js","./vault-storage.js","./vault-security-bridge.js","./security.js","./app.js","./drive-vault.js","./phase4-ui.js","./manifest.webmanifest","./icon-512.png"];
self.addEventListener("install",event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE_NAME);
  const urls=APP_SHELL.map(path=>new URL(path,self.registration.scope).href);
  await cache.addAll(urls);
  await self.skipWaiting();
 })());
});
self.addEventListener("activate",event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith("mantra-")&&key!==CACHE_NAME).map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});
self.addEventListener("fetch",event=>{
 const request=event.request,url=new URL(request.url);
 if(request.method!=="GET"||url.origin!==self.location.origin||url.pathname.includes("/api/"))return;
 const refresh=request.mode==="navigate"||["script","style"].includes(request.destination)||url.pathname.endsWith(".webmanifest");
 if(refresh){
  event.respondWith((async()=>{
   try{
    const fresh=await fetch(new Request(request,{cache:"no-store"}));
    if(fresh.ok)(await caches.open(CACHE_NAME)).put(request,fresh.clone());
    return fresh;
   }catch{
    return(await caches.match(request))||(request.mode==="navigate"?(await caches.match(new URL("./index.html",self.registration.scope).href)):Response.error());
   }
  })());
  return;
 }
 event.respondWith((async()=>{
  const cached=await caches.match(request);
  if(cached)return cached;
  const response=await fetch(request);
  if(response.ok)(await caches.open(CACHE_NAME)).put(request,response.clone());
  return response;
 })());
});