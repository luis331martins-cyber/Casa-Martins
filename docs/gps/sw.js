/* Service worker do GPS: guarda só os ficheiros da app. Mapa, moradas e percursos vão sempre à rede.
   Ao mudar ficheiros, sobe a versão. O nome começa por "gps-" para não se misturar com a app da casa. */
const VERSION="gps-v30";
const SHELL=["./","gps.js","rota.js","bonecos.js","limites.js","icones.js","bonecos3d.js","estilo.js","alertas.js","partilha.js","portas.js","locais.js","fotos.js","vozes.js","radares.js","radares.json","../firebase-config.js","lib/three.module.min.js","lib/maplibre-gl.js","lib/maplibre-gl.css","manifest.json","icons/simbolo7.svg","icons/simbolo7-180.png","icons/simbolo7-192.png"];
self.addEventListener("install",e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith("gps-")&&k!==VERSION)await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||new URL(e.request.url).origin!==location.origin||/\.(apk|mobileconfig)|\/sw\.js/.test(e.request.url))return;
  const pagina=e.request.mode==="navigate";
  /* Rede primeiro, para página e código serem sempre da mesma versão; cópia guardada se não houver rede.
     A biblioteca do mapa é grande e não muda: sai logo da cópia. */
  e.respondWith((async()=>{
    const c=await caches.open(VERSION), copia=()=>c.match(pagina?"./":e.request,{ignoreSearch:true});
    if(e.request.url.includes("/gps/lib/")){const h=await copia();if(h)return h}
    /* "no-cache": pergunta sempre ao site se mudou; sem isto o telemóvel reutiliza a cópia antiga durante 10 minutos */
    try{const r=await fetch(e.request,{cache:"no-cache"});if(r.ok)e.waitUntil(c.put(pagina?"./":e.request,r.clone()));return r}
    catch(x){return await copia()||Response.error()}
  })());
});
