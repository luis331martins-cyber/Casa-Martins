import {LOCAIS,icone as iconeLocal,locaisPerto,procurar,condiz} from "./locais.js";
import {GRAVADAS,acordar,carregar,calarGravada,dizerGravada,daqui,daquiA,manobra,limite,demora} from "./vozes.js";
import {fotosDe,juntarFoto,apagarFoto} from "./fotos.js";
import * as radares from "./radares.js";
import {emPortugal,portasPerto,semNumero,portaEm,porta,numeroEscrito} from "./portas.js";
import {dist,rumo,metros,tempo,preparar,prepararTomTom,nomeTransito,colar,progresso,ligacoes,noWaze,sitioDoTexto,musicas,sistema,falado,metrosFalados,altura} from "./rota.js";
import {BONECOS,NOMES,CORES} from "./bonecos.js";
import {vestirMapa,satelite,continente} from "./estilo.js";
import {TIPOS,sinal} from "./alertas.js";
import * as casa from "./conta.js";
import {icone} from "./icones.js";
import {limiteOSM} from "./limites.js";
/* Serviços abertos, sem chave nem conta: mapa (OpenFreeMap), moradas (Photon) e percursos (OSRM da FOSSGIS) */
const MAPA="https://tiles.openfreemap.org/styles/liberty";
const MORADAS="https://photon.komoot.io/api/";
const MORADAS2="https://nominatim.openstreetmap.org/search"; // só quando a primeira falha
const PERCURSO={car:"routed-car/route/v1/driving",foot:"routed-foot/route/v1/foot",bike:"routed-bike/route/v1/bike"};
/* Trânsito (só com a chave de cada um): percurso com instruções na API v1, desenho no mapa na Orbis v2 */
const TT="https://api.tomtom.com/";
const TT_MAPA=(o,escuro)=>`${TT}maps/orbis/traffic/${o}/raster/tile/{z}/{x}/{y}?apiVersion=2&tileSize=512&style=${escuro?"dark":"light"}&key=${encodeURIComponent(chave)}`;
const LISBOA=[-9.14,38.72];

const $=id=>document.getElementById(id);
const LISTAS=["favoritos","minhas","alertas","recentes"], NA_CONTA=["tomtom","verTransito","casa","trabalho","definicoes",...LISTAS];
let aReceber=false, primeiraVez=false, tEnviar=0, aEnviar=false;
const ler=(k,d)=>{try{return JSON.parse(localStorage.getItem("gps:"+k))??d}catch(e){return d}};
const guardar=(k,v)=>{try{localStorage.setItem("gps:"+k,JSON.stringify(v))}catch(e){}if(/^(casa|trabalho|favoritos)$/.test(k))setTimeout(marcarMeus);if(NA_CONTA.includes(k))mudou(k)};
const el=(t,txt,c)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(c)e.className=c;return e};

let chave=ler("tomtom",""), verTransito=ler("verTransito",true);
let eu=null;            // {p:[lon,lat], prec, rumo, vel}
let destino=null;       // {nome, morada, p}
let modo=ler("modo","car");if(!PERCURSO[modo])modo="car";
let rota=null, viagem=null, centrar=true, pediu=0;

/* ---------- avisos ---------- */
let tAviso;
function aviso(t,ms=5000){$("aviso").textContent=t;$("aviso").hidden=false;clearTimeout(tAviso);if(ms)tAviso=setTimeout(()=>$("aviso").hidden=true,ms)}

/* Abre a app instalada, nunca a página dela; se nada acontecer, diz porquê */
const SO=sistema();
function abreApp(n,u){
  const a=el("a",n);a.href=u;
  if(SO==="web"){a.target="_blank";a.rel="noopener"}
  else if(SO!=="apk")a.addEventListener("click",()=>setTimeout(()=>{if(!document.hidden)aviso(`Se não abriu, é porque o ${n} não está instalado neste aparelho.`,6000)},2500));
  return a;
}

/* ---------- mapa ---------- */
/* Definições: ficam neste aparelho e na conta, se houver. As que faltam usam estas. */
const DEF={tema:"auto",cor:"azul",vista:"3d",mapa:"desenho",paises:["PT"],fotos:true,predios:true,portas:true,grande:false,avisos:true,qualvoz:"g:rui",ritmo:"1",vel:true,limites:true,margem:"0",vozvel:true,limite:"0",portagens:false,autoestradas:false,barcos:false,meus:true,radares:true,tam:"normal",boneco:"carro",corBoneco:"azul"};
let def={...DEF,...ler("definicoes",{})};
if(!def.qualvoz)def.qualvoz=DEF.qualvoz;
/* a bolinha era a escolha de origem antes de haver bonecos em 3D */
if(!ler("tres",false)){guardar("tres",true);if(def.boneco==="bolinha"){def.boneco="carro";guardar("definicoes",def)}}
/* Automático: de noite quando o sol está abaixo do horizonte, no sítio onde estás (erro de poucos minutos) */
function semSol(){
  const [lon,lat]=eu?.p||ler("onde",null)||LISBOA, g=Math.PI/180, d=new Date(), dias=d/864e5-10957.5; // dias desde 1/1/2000, 12h UTC
  const a=(357.529+.98560028*dias)*g, l=(280.459+.98564736*dias+1.915*Math.sin(a)+.02*Math.sin(2*a))*g, e=23.439*g;
  const h=((18.697374558+24.06570982441908*dias)*15+lon)*g-Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l)), dec=Math.asin(Math.sin(e)*Math.sin(l));
  return Math.sin(lat*g)*Math.sin(dec)+Math.cos(lat*g)*Math.cos(dec)*Math.cos(h)<Math.sin(-.83*g);
}
const noite=()=>def.tema==="auto"?semSol():def.tema==="escuro";
let vestida=null;
function vestir(){
  vestida=noite();guardar("noite",vestida);
  const r=document.documentElement;r.dataset.tema=noite()?"escuro":"claro";r.dataset.cor=def.cor;
  r.classList.toggle("grande",def.grande);r.style.setProperty("--tam",{pequeno:"70px",normal:"88px",grande:"120px"}[def.tam]||"88px");
  document.querySelectorAll('meta[name="theme-color"]').forEach(m=>{m.removeAttribute("media");m.content=noite()?"#1c1c1e":"#ffffff"});
}
vestir();
const largo=matchMedia("(min-width:640px) and (orientation:landscape)");
const ultimo=ler("onde",null);
let mapa=null;
try{
  mapa=new maplibregl.Map({container:"mapa",center:ultimo||LISBOA,zoom:ultimo?14:6,attributionControl:false,maxPitch:70,
    locale:{"AttributionControl.ToggleAttribution":"Mostrar créditos do mapa"}});
}catch(e){aviso("Este aparelho não consegue mostrar o mapa. A pesquisa e os botões das outras apps funcionam.",0)}

/* Satélite: que fotografias usar onde estás. Perto da fronteira e fora do continente, as do TomTom, se houver chave. */
const eSat=()=>def.mapa==="sat";
let satAgora="";
const satQual=()=>{const p=eu?.p||mapa?.getCenter().toArray()||LISBOA, pt=continente(p);return {pt,tt:!!chave&&(!pt||p[0]>-7.5||p[1]>41.75)}};
function estilo(){
  const n=noite(), q=satQual(), sat=eSat();satAgora=sat?JSON.stringify(q):"";
  mapa?.setStyle(MAPA,{diff:false,transformStyle:(a,b)=>{const e=vestirMapa(a,b,n||sat,def.portas);return sat?satelite(e,{pt:q.pt,chave:q.tt?chave:"",noite:n}):e}});
}
function verSat(){if(eSat()&&satAgora!==JSON.stringify(satQual()))estilo()}
const rever=()=>{if(noite()!==vestida){vestir();estilo()}};
setInterval(rever,6e4);
const troco=(c,nivel)=>({type:"Feature",properties:{nivel},geometry:{type:"LineString",coordinates:c}});
const geo=()=>({type:"FeatureCollection",features:rota?[troco(rota.pts,-1),...(rota.transito||[]).filter(t=>t.ate>t.de).map(t=>troco(rota.pts.slice(t.de,t.ate+1),t.nivel))]:[]});
/* Cores do trânsito em todas as estradas, por baixo do percurso */
function camadaTransito(){
  if(!mapa?.getLayer("rota"))return;
  for(const o of ["flow","incidents"]){
    if(mapa.getLayer("tt-"+o))mapa.removeLayer("tt-"+o);
    if(mapa.getSource("tt-"+o))mapa.removeSource("tt-"+o);
    if(!chave||!verTransito)continue;
    mapa.addSource("tt-"+o,{type:"raster",tiles:[TT_MAPA(o,noite())],tileSize:512,maxzoom:18});
    mapa.addLayer({id:"tt-"+o,type:"raster",source:"tt-"+o},"rota-borda");
  }
  $("transito").setAttribute("aria-pressed",!!chave&&verTransito);
}
/* Números das portas à volta do que se vê; onde os há do INE, escondem-se os do OpenStreetMap, que são os mesmos mas menos */
let portasFeitas=null, pedidoPortas=0, minhas=ler("minhas",[])||[];
/* a tua correção que substitui uma porta do INE ("tapa" é o sítio da porta antiga) */
const corrigida=p=>minhas.find(m=>dist(m.tapa||m.p,p)<(m.tapa?1:8));
async function portasNoMapa(){
  if(!mapa||!def.portas||mapa.getZoom()<15.3||!mapa.getLayer("rota"))return;
  const p=mapa.getCenter().toArray();if(portasFeitas&&dist(portasFeitas,p)<250)return;
  const vez=++pedidoPortas;let l;
  let v;try{l=await portasPerto(p,900);v=await semNumero(p,900)}catch(e){return}
  if(vez!==pedidoPortas||!mapa.getLayer("rota")||!def.portas)return;
  portasFeitas=p;listaINE=l;listaSem=v;comOSM=false;desenharPortas();clearTimeout(tTT);tTT=setTimeout(numerosTT,900);
}
/* Junta às do INE as que só o OpenStreetMap tem. Os quadrados do mapa podem ainda estar a chegar: repete-se quando ele acaba. */
let listaINE=[], listaSem=[], comOSM=false;
function desenharPortas(){
  if(!mapa.getLayer("rota"))return;
  const l=listaINE.filter(q=>!corrigida(q.p)), n=noite()||eSat(), osm=mapa.getLayer("portas");
  for(const q of listaSem){const t=doTT.get(idDe(q.p));if(t&&!corrigida(q.p))l.push({...q,n:t})}
  if(l.length&&osm){
    const k=Math.cos(portasFeitas[1]*Math.PI/180), casa=([x,y])=>[Math.floor(x*k*7422),Math.floor(y*7422)], ha=new Set(listaINE.map(q=>casa(q.p).join())), vistos=new Set(); // casas de 15 m
    for(const f of mapa.querySourceFeatures(osm.source,{sourceLayer:"housenumber"})){
      const p=f.geometry.coordinates, t=String(f.properties.housenumber), [x,y]=casa(p);if(f.geometry.type!=="Point"||vistos.has(t+x+","+y)||corrigida(p))continue;
      let perto=false;for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)perto||=ha.has(`${x+a},${y+b}`);
      if(!perto){vistos.add(t+x+","+y);l.push({n:t,p})}
    }
  }
  const dados={type:"FeatureCollection",features:l.map(q=>({type:"Feature",properties:{n:q.n,rua:q.rua||"",morada:q.morada||"",x:q.p[0],y:q.p[1]},geometry:{type:"Point",coordinates:q.p}}))};
  if(mapa.getSource("ine"))mapa.getSource("ine").setData(dados);
  else{
    mapa.addSource("ine",{type:"geojson",data:dados,maxzoom:16});
    const poi=mapa.getStyle().layers.find(c=>c.id==="portas"||/^poi_/.test(c.id))?.id;
    /* muito perto mostram-se todos, mesmo que se toquem */
    mapa.addLayer({id:"ine",type:"symbol",source:"ine",minzoom:15.5,layout:{"text-field":["get","n"],"text-font":["Noto Sans Bold"],"text-size":["interpolate",["linear"],["zoom"],15.5,11,17,14,19,18],"text-padding":["step",["zoom"],2,17,0],"text-allow-overlap":["step",["zoom"],false,18.3,true]},
      paint:{"text-color":n?"#ffd98a":"#8a4b12","text-halo-color":n?"#0d1229":"#fffaf2","text-halo-width":1.6}},poi);
  }
  if(osm)mapa.setLayoutProperty("portas","visibility",listaINE.length?"none":"visible");
  casasEmFalta();
}
/* Onde o INE tem uma porta e o mapa não tem prédio nenhum, desenha-se uma casa simples, virada como as portas vizinhas. O tamanho é aproximado. */
function casasEmFalta(){
  const fonte=mapa.getStyle().layers.find(c=>c["source-layer"]==="building")?.source, feitas=[];
  if(!mapa.getLayer("rota-borda"))return;
  if(def.predios&&!eSat()&&fonte&&comOSM&&portasFeitas){
    const K=111320, k=Math.cos(portasFeitas[1]*Math.PI/180)*K, xy=p=>[(p[0]-portasFeitas[0])*k,(p[1]-portasFeitas[1])*K], L=20, cel=(x,y)=>Math.floor(x/L)+","+Math.floor(y/L);
    const caixas=new Map(), portas=new Map(), todas=[];
    for(const f of mapa.querySourceFeatures(fonte,{sourceLayer:"building"}))for(const pol of f.geometry.type==="MultiPolygon"?f.geometry.coordinates:f.geometry.type==="Polygon"?[f.geometry.coordinates]:[]){
      const v=pol[0].map(xy);
      let a=1/0,b=1/0,c=-1/0,d=-1/0;for(const [x,y] of v){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)}
      if(c<-800||a>800||d<-800||b>800)continue;
      for(let x=Math.floor((a-9)/L);x<=(c+9)/L;x++)for(let y=Math.floor((b-9)/L);y<=(d+9)/L;y++){const q=x+","+y;caixas.has(q)?caixas.get(q).push(v):caixas.set(q,[v])}
    }
    /* distância de um ponto a um prédio; 0 se estiver lá dentro */
    const ate=(v,x,y)=>{let m=1/0,dentro=false;for(let i=0,j=v.length-1;i<v.length;j=i++){
      const [ax,ay]=v[j],[bx,by]=v[i],dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
      m=Math.min(m,Math.hypot(ax+t*dx-x,ay+t*dy-y));if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)dentro=!dentro}return dentro?0:m};
    for(const q of [...minhas,...listaINE,...listaSem]){
      const [x,y]=xy(q.p);if(Math.abs(x)>700||Math.abs(y)>700)continue;
      let perto=null,dm=60;const gx=Math.floor(x/L),gy=Math.floor(y/L);
      for(let i=-3;i<4;i++)for(let j=-3;j<4;j++)for(const o of portas.get(gx+i+","+(gy+j))||[]){const d=Math.hypot(o.x-x,o.y-y);if(d<dm){dm=d;perto=o}}
      if(perto&&dm<6)continue; // a mesma casa
      const o={x,y,viz:perto,dm};todas.push(o);if(perto&&dm<perto.dm){perto.dm=dm;perto.viz=o}
      const c=cel(x,y);portas.has(c)?portas.get(c).push(o):portas.set(c,[o]);
    }
    for(const o of todas){
      if((caixas.get(cel(o.x,o.y))||[]).some(v=>ate(v,o.x,o.y)<8))continue;
      const a=o.viz?Math.atan2(o.viz.y-o.y,o.viz.x-o.x):0, w=Math.max(3,Math.min(5,o.dm/2)), h=4.5, c=Math.cos(a), s=Math.sin(a);
      feitas.push({type:"Feature",properties:{render_height:6},geometry:{type:"Polygon",coordinates:[[[-w,-h],[w,-h],[w,h],[-w,h],[-w,-h]].map(([u,v])=>[portasFeitas[0]+(o.x+u*c-v*s)/k,portasFeitas[1]+(o.y+u*s+v*c)/K])]}});
    }
  }
  const dados={type:"FeatureCollection",features:feitas};
  if(mapa.getSource("casas"))return mapa.getSource("casas").setData(dados);
  if(!feitas.length)return;
  mapa.addSource("casas",{type:"geojson",data:dados,maxzoom:16});
  /* iguais aos prédios do mapa */
  for(const id of ["predios-sombra","predios","predios-telhado"]){const m=mapa.getStyle().layers.find(l=>l.id===id);if(m)mapa.addLayer({id:"casas-"+id,type:m.type,source:"casas",minzoom:Math.max(15,m.minzoom),paint:m.paint},"rota-borda")}
}
/* ---------- casa, trabalho e favoritos no mapa ---------- */
let marcasMinhas=[];
/* alfinete branco com bico; o desenho lá dentro ocupa 24x24 */
const ALFINETE={
  casa:["#2f6bff",'<path d="M5.500 11v9.500h13V11L12 5.500Z" fill="#ffd9a0"/><path d="M15.800 4.500h2.400v4l-2.400-2Z" fill="#b3261e"/><path d="M12 2.600 1.800 11.300l1.700 2L12 6.100l8.500 7.200 1.700-2Z" fill="#e5392f"/><path d="M9.800 20.500v-5.200a2.200 2.200 0 0 1 4.400 0v5.200Z" fill="#7a3b12"/>'],
  trabalho:["#6741d9",'<path d="M8.300 7V4.800c0-.9.700-1.600 1.600-1.600h4.200c.9 0 1.600.7 1.600 1.600V7" fill="none" stroke="#5b3413" stroke-width="2"/><rect x="2" y="6.800" width="20" height="13.700" rx="2.600" fill="#a9642a"/><path d="M2 9.400c0-1.500 1.100-2.600 2.600-2.600h14.800c1.500 0 2.600 1.100 2.600 2.600v3.100c-6 2.300-14 2.300-20 0Z" fill="#c98343"/><rect x="10" y="11.700" width="4" height="4" rx="1" fill="#ffd34d"/>'],
  favoritos:["#e09a00",'<path d="m12 2 3 6.300 7 .9-5.100 4.800 1.300 6.900L12 17.500l-6.200 3.400 1.300-6.900L2 9.200l7-.9Z" fill="#ffb800"/><path d="m12 2 3 6.300 7 .9-10 3.800Z" fill="#ffd34d"/>']};
const alfinete=k=>`<svg viewBox="0 0 48 58" width="48" height="58" aria-hidden="true"><path d="M24 57c-1.200 0-2-.7-2.700-1.800L16.500 46A23 23 0 1 1 31.500 46l-4.800 9.200C26 56.300 25.200 57 24 57Z" fill="#fff"/><circle cx="24" cy="24" r="19" fill="#eef4ff" stroke="${ALFINETE[k][0]}" stroke-width="2.500"/><g transform="translate(11 10.500) scale(1.083)">${ALFINETE[k][1]}</g></svg>`;
function marcarMeus(){
  if(!mapa)return;for(const m of marcasMinhas)m.remove();marcasMinhas=[];const ja=[];
  for(const [k,d,nome] of [["casa",ler("casa",null),"Casa"],["trabalho",ler("trabalho",null),"Trabalho"],...favoritos.map(f=>["favoritos",f,f.nome])]){
    if(!d?.p||ja.some(p=>dist(p,d.p)<15))continue;ja.push(d.p);
    const b=el("button",null,"meu "+k);b.setAttribute("aria-label",nome);b.innerHTML=alfinete(k);
    b.onclick=e=>{e.stopPropagation();if(!viagem)abrir({...d,nome:k==="favoritos"?d.nome:nome})};
    marcasMinhas.push(new maplibregl.Marker({element:b,anchor:"bottom"}).setLngLat(d.p).addTo(mapa));
  }
}
/* ---------- restaurantes, lojas, empresas e serviços no mapa ---------- */
let locaisFeitos=null, pedidoLocais=0;const imgLocais={};
async function locaisNoMapa(){
  if(!mapa||!def.portas||mapa.getZoom()<14.5||!mapa.getLayer("rota"))return;
  const p=mapa.getCenter().toArray();if(locaisFeitos&&dist(locaisFeitos,p)<700)return;
  const vez=++pedidoLocais;let l;try{l=await locaisPerto(p,2500)}catch(e){return}
  await Promise.all(Object.keys(LOCAIS).map(async t=>{if(imgLocais[t])return;const i=new Image(64,64);i.src="data:image/svg+xml,"+encodeURIComponent(iconeLocal(t,64));try{await i.decode();imgLocais[t]=i}catch(e){}}));
  if(vez!==pedidoLocais||!mapa.getLayer("rota")||!def.portas)return;
  locaisFeitos=p;const n=noite()||eSat();
  const dados={type:"FeatureCollection",features:l.map(d=>({type:"Feature",properties:{nome:d.nome,tipo:d.tipo,c:d.certeza-(d.tipo==="z"?4:0),x:d.p[0],y:d.p[1]},geometry:{type:"Point",coordinates:d.p}}))};
  /* em Portugal, os nossos substituem os do OpenStreetMap, para não virem a dobrar */
  for(const c of mapa.getStyle().layers)if(/^poi_r/.test(c.id))mapa.setLayoutProperty(c.id,"visibility",l.length?"none":"visible");
  if(mapa.getSource("locais"))return mapa.getSource("locais").setData(dados);
  for(const t in imgLocais)if(!mapa.hasImage("l-"+t))mapa.addImage("l-"+t,imgLocais[t],{pixelRatio:2});
  mapa.addSource("locais",{type:"geojson",data:dados,maxzoom:16});
  mapa.addLayer({id:"locais",type:"symbol",source:"locais",minzoom:14.5,layout:{"icon-image":["concat","l-",["get","tipo"]],"icon-size":["interpolate",["linear"],["zoom"],14.5,.55,17,.8],"symbol-sort-key":["-",0,["get","c"]],"text-field":["get","nome"],"text-font":["Noto Sans Regular"],"text-size":["interpolate",["linear"],["zoom"],14.5,11,17,13],"text-anchor":"top","text-offset":[0,.95],"text-max-width":8,"text-optional":true,"icon-padding":4},
    paint:{"text-color":["match",["get","tipo"],...Object.entries(LOCAIS).flatMap(([t,v])=>[t,n?"#dfe5ff":v[1]]),n?"#dfe5ff":"#55483a"],"text-halo-color":n?"#0d1229":"#fffaf2","text-halo-width":1.5}},mapa.getLayer("poi_transit")?"poi_transit":undefined);
}
mapa?.on("moveend",locaisNoMapa);
/* tocar num local ou num número: ir até lá */
mapa?.on("click",e=>{
  if(viagem)return;const {x,y}=e.point, r=14, onde=e.lngLat.toArray();
  const s=mapa.getLayer("locais")&&mapa.queryRenderedFeatures([[x-6,y-6],[x+6,y+6]],{layers:["locais"]})[0]?.properties;
  if(s)return abrirLocal({nome:s.nome,tipo:s.tipo,morada:"",p:[s.x,s.y]});
  if(!mapa.getLayer("ine"))return;
  const f=mapa.queryRenderedFeatures([[x-r,y-r],[x+r,y+r]],{layers:["ine"]}).map(f=>f.properties).filter(q=>q.rua).sort((a,b)=>dist([a.x,a.y],onde)-dist([b.x,b.y],onde))[0];
  if(f)abrir({nome:`${f.rua} ${f.n}`,morada:f.morada,p:[f.x,f.y],porta:[f.x,f.y]});
});
/* Casas que o INE tem sem número: pergunta-se ao TomTom (com a tua chave) pelas que estão perto do meio do mapa. Só se aceitam portas certas,
   nunca números calculados, e nada fica guardado: só em memória. No máximo 300 perguntas por dia. */
const doTT=new Map();let aPerguntar=false, tTT;
const idDe=p=>p[0].toFixed(6)+","+p[1].toFixed(6);
async function numerosTT(){
  if(!chave||aPerguntar||viagem||!def.portas||!mapa||mapa.getZoom()<16||!portasFeitas)return;
  const hoje=new Date().toDateString();let c=ler("ttdia",null);if(c?.d!==hoje)c={d:hoje,n:0};
  const m=mapa.getCenter().toArray(), l=listaSem.map(q=>({q,d:dist(m,q.p)})).filter(o=>o.d<180&&!doTT.has(idDe(o.q.p))&&!corrigida(o.q.p)).sort((a,b)=>a.d-b.d).slice(0,Math.min(20,300-c.n)).map(o=>o.q);
  if(!l.length)return;
  aPerguntar=true;let novos=0, parar=false;
  const um=async()=>{for(let q;!parar&&(q=l.shift());)try{
    c.n++;
    const r=await fetch(`${TT}search/2/reverseGeocode/${q.p[1].toFixed(6)},${q.p[0].toFixed(6)}.json?language=pt-PT&radius=30&returnMatchType=true&key=${encodeURIComponent(chave)}`);
    if(!r.ok){parar=true;break}
    const a=(await r.json()).addresses?.[0], [lat,lon]=String(a?.position||"").split(",").map(Number), certo=a?.matchType==="AddressPoint"&&a.address?.streetNumber&&dist([lon,lat],q.p)<15;
    doTT.set(idDe(q.p),certo?String(a.address.streetNumber):"");if(certo)novos++;
  }catch(e){parar=true}};
  await Promise.all([um(),um(),um()]);
  aPerguntar=false;guardar("ttdia",c);if(novos)desenharPortas();
}
mapa?.on("moveend",()=>{clearTimeout(tTT);tTT=setTimeout(numerosTT,900)});
mapa?.on("idle",()=>{if(def.portas&&portasFeitas&&listaINE.length&&!comOSM&&mapa.getLayer("ine")){comOSM=true;desenharPortas()}});
/* Prédios com volume, nos dois mapas; o percurso é desenhado por cima, para nunca ficar tapado */
function predios(){
  if(!mapa?.getLayer("rota-borda"))return;
  for(const id of ["predios-telhado","predios","predios-sombra","building-3d"])if(mapa.getLayer(id))mapa.removeLayer(id);
  if(mapa.getLayer("building"))mapa.setLayerZoomRange("building",13,24); // a planta, por baixo
  const fonte=mapa.getStyle().layers.find(c=>c["source-layer"]==="building")?.source;
  if(!def.predios||!fonte||eSat())return;
  /* um pouco mais altos do que na realidade, para o volume se notar ao volante */
  const n=noite(), alto=["*",1.4,["max",["coalesce",["get","render_height"],6],5]], pe=["*",1.4,["coalesce",["get","render_min_height"],0]];
  const cresce=v=>["interpolate",["linear"],["zoom"],14,0,15.2,v], comum={source:fonte,"source-layer":"building",filter:["!",["has","hide_3d"]]};
  mapa.setLight({anchor:"map",position:[1.3,235,52],color:"#fff",intensity:n?.36:.34});
  mapa.addLayer({id:"predios-sombra",type:"fill",...comum,minzoom:15,paint:{"fill-color":n?"#02040d":"#5b4a3a","fill-opacity":["interpolate",["linear"],["zoom"],15,0,16,n?.5:.24],"fill-antialias":false,
    "fill-translate":["interpolate",["exponential",2],["zoom"],15,[2,-1.4],19,[26,-18]],"fill-translate-anchor":"map"}},"rota-borda");
  mapa.addLayer({id:"predios",type:"fill-extrusion",...comum,minzoom:14,paint:{
    "fill-extrusion-color":["interpolate",["linear"],alto,0,n?"#33407c":"#fbf3e6",35,n?"#3f4d92":"#efe0cb",100,n?"#5a6bbd":"#cfd8e6"],
    "fill-extrusion-height":cresce(alto),"fill-extrusion-base":cresce(pe),"fill-extrusion-vertical-gradient":true}},"rota-borda");
  /* telhado: telha nas casas, cobertura clara nos prédios altos */
  mapa.addLayer({id:"predios-telhado",type:"fill-extrusion",...comum,minzoom:15.2,paint:{
    "fill-extrusion-color":["interpolate",["linear"],alto,6,n?"#7a5570":"#dd8a63",20,n?"#6d5a86":"#d99d7c",32,n?"#6675b8":"#d9d3ca"],
    "fill-extrusion-height":["+",alto,.9],"fill-extrusion-base":alto,"fill-extrusion-vertical-gradient":false}},"rota-borda");
}
if(mapa){
  mapa.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:"OSRM/FOSSGIS · Photon · Nominatim · TomTom · Portas: INE (CC BY 4.0) · Radares: ANSR · Locais: Overture Maps, Foursquare, OpenStreetMap · Fotos: DGT, Wikimedia"}),"bottom-left");
  estilo();
  mapa.on("style.load",()=>{
    const cs=mapa.getStyle().layers;
    /* por cima de todas as estradas (a ordem muda de estilo para estilo) e por baixo dos nomes que vêm depois */
    const estrada=cs.map(c=>c["source-layer"]).lastIndexOf("transportation"), antes=estrada<0?undefined:cs[estrada+1]?.id, tinta={"line-cap":"round","line-join":"round"};
    mapa.addSource("rota",{type:"geojson",data:geo()});
    mapa.addLayer({id:"rota-borda",type:"line",source:"rota",layout:tinta,paint:{"line-color":noite()&&!eSat()?"#0a0f2a":"#ffffff","line-width":["interpolate",["linear"],["zoom"],10,8,15,13,18,24]}},antes);
    mapa.addLayer({id:"rota",type:"line",source:"rota",layout:tinta,paint:{"line-color":["match",["get","nivel"],-1,noite()?"#7f9bff":"#3457f0",1,"#f2a600",2,"#ea6a00",3,"#c5221f",4,"#7a0c0c","#f2a600"],"line-width":["interpolate",["linear"],["zoom"],10,5,15,8.5,18,17]}},antes);
    predios();camadaTransito();radaresNoMapa();
    portasFeitas=null;portasNoMapa();locaisFeitos=null;locaisNoMapa();
  });
  mapa.on("moveend",portasNoMapa);
  /* Os créditos aparecem abertos e recolhem-se para o ⓘ */
  setTimeout(()=>{const a=document.querySelector(".maplibregl-ctrl-attrib");a?.classList.remove("maplibregl-compact-show");a?.removeAttribute("open")},6000);
  let falhou=false;
  mapa.on("error",()=>{if(!falhou&&!mapa.isStyleLoaded()){falhou=true;aviso("O mapa não carregou. Vê se tens rede.")}});
  mapa.on("dragstart",()=>porCentrar(false));
  const girar=()=>{$("bussola").hidden=Math.abs(mapa.getBearing())<1;$("bussola").firstElementChild.style.transform=`rotateX(${mapa.getPitch()*.6}deg) rotate(${-mapa.getBearing()}deg)`;pintarEu()};
  mapa.on("rotate",girar);mapa.on("pitch",girar);
  $("bussola").onclick=()=>{porCentrar(false);mapa.easeTo({bearing:0,pitch:0,padding:{top:0,bottom:0,left:0,right:0},center:eu?.p||mapa.getCenter(),duration:500})};
  /* Toque demorado: escolher um ponto do mapa como destino */
  let t0;const largar=()=>clearTimeout(t0);
  const escolher=async l=>{
    if(viagem)return;
    const d={nome:"Ponto no mapa",morada:`${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}`,p:[l.lng,l.lat]};abrir(d,false);
    const m=await moradaDe(d.p);if(!m)return;
    Object.assign(d,m);if(destino===d&&!viagem){$("nome").textContent=d.nome;$("morada").textContent=d.morada}
  };
  mapa.on("touchstart",e=>{largar();if(e.points.length===1)t0=setTimeout(()=>escolher(e.lngLat),600)});
  for(const n of ["touchend","touchcancel","touchmove","move"])mapa.on(n,largar);
  mapa.on("contextmenu",e=>{largar();escolher(e.lngLat)});
}
/* O teu boneco. Em 3D, é desenhado outra vez quando o mapa roda ou inclina; sem 3D neste aparelho, fica a seta plana. */
const pontoEu=mapa&&new maplibregl.Marker({element:el("div",null,"ponto")});
let m3d=null, pedido3d=null, sem3d=false;
const abrir3d=()=>pedido3d||=import("./bonecos3d.js").then(m=>{m3d=m}).catch(()=>{sem3d=true});
const corBoneco=()=>(CORES[def.corBoneco]||CORES.azul)[1];
let virado=0;
function pintarEu(){
  if(!mapa||!eu)return;
  const e=pontoEu.getElement(), tipo=NOMES[def.boneco]?def.boneco:"carro", plano=tipo==="bolinha"||sem3d;
  if(plano){
    const b=tipo==="bolinha"&&eu.rumo==null?"bolinha":"seta", k=b+def.corBoneco;
    if(e.dataset.k!==k){e.dataset.k=k;e.classList.remove("tres");e.innerHTML=BONECOS[b][1](corBoneco());pontoEu.setRotationAlignment("map").setPitchAlignment("map")}
    pontoEu.setRotation(b==="bolinha"?0:virado);return;
  }
  if(!m3d){abrir3d().then(pintarEu);return}
  const graus=Math.round((virado-mapa.getBearing())/2)*2, inclina=Math.round(mapa.getPitch()/2)*2, k=[tipo,def.corBoneco,graus,inclina].join();
  if(e.dataset.k===k)return;
  let t=e.firstElementChild;
  if(t?.tagName!=="CANVAS"){t=el("canvas");t.width=t.height=Math.min(420,Math.round(168*(devicePixelRatio||1)));e.replaceChildren(t);e.classList.add("tres");pontoEu.setRotationAlignment("viewport").setPitchAlignment("viewport").setRotation(0)}
  try{m3d.desenhar3d(t,tipo,corBoneco(),graus,inclina);e.dataset.k=k}catch(x){sem3d=true;e.dataset.k="";pintarEu()}
}
const pontoFim=mapa&&new maplibregl.Marker({color:"#d93025",draggable:true});
const desenhar=()=>mapa?.getSource("rota")?.setData(geo());

/* Espaço ocupado pelos painéis, para o que interessa ficar na parte livre do mapa */
function margens(){
  const alt=e=>e.hidden?0:e.offsetHeight+10;
  if(largo.matches)return {top:50,bottom:50,right:60,left:Math.max($("painel").offsetWidth,$("viagem").offsetWidth,$("topo").offsetWidth)+50};
  return {top:Math.max(alt($("manobra")),50)+30,bottom:Math.max(alt($("painel")),alt($("viagem")))+40,left:40,right:40};
}
function arrumar(){
  /* a pesquisar, a folha tapa tudo: os botões ficam onde estavam */
  if(document.body.classList.contains("pesquisa"))return;
  const raiz=document.documentElement.style, alto=e=>e.hidden||!e.offsetHeight?innerHeight:e.getBoundingClientRect().top;
  raiz.setProperty("--manobra",$("manobra").getBoundingClientRect().bottom+"px");
  raiz.setProperty("--baixo",innerHeight-Math.min(alto($("painel")),alto($("viagem")),alto($("topo")))+"px");
}
for(const n of ["manobra","topo"])new ResizeObserver(arrumar).observe($(n));new ResizeObserver(arrumar).observe($("painel"));new ResizeObserver(arrumar).observe($("viagem"));
addEventListener("resize",arrumar);

function porCentrar(v){centrar=v;$("eu").setAttribute("aria-pressed",v);if(v)camara()}
function camara(){
  if(!mapa||!eu||!centrar)return;
  if(viagem){
    const m=margens(), h=mapa.getContainer().clientHeight;
    mapa.easeTo({center:viagem.ponto||eu.p,bearing:def.vista==="norte"?0:viagem.rumo,zoom:def.vista==="3d"?17:16.5,pitch:def.vista==="3d"?62:0,padding:{...m,top:Math.max(m.top,h*.35)},duration:900,easing:x=>x});
  }else{
    /* sem destino: o carro em baixo e o mapa virado para onde vais */
    const h=mapa.getContainer().clientHeight, tres=def.vista==="3d", baixo=document.body.classList.contains("pesquisa")?0:$("topo").offsetHeight;
    mapa.easeTo({center:eu.p,zoom:Math.max(Math.min(mapa.getZoom(),18),16.3),bearing:def.vista==="norte"?0:virado,pitch:tres?60:0,duration:900,easing:x=>x,
      padding:largo.matches?{top:tres?h*.35:0,bottom:0,left:$("topo").offsetWidth,right:0}:{top:tres?(h-baixo)*.42:0,bottom:baixo,left:0,right:0}});
  }
}
/* ---------- vista do mapa: desenho ou satélite, em 3D, 2D ou com o norte para cima ---------- */
function pintarVista(){
  for(const b of document.querySelectorAll("[data-mapa]"))b.setAttribute("aria-pressed",b.dataset.mapa===def.mapa);
  for(const b of document.querySelectorAll("[data-vista]"))b.setAttribute("aria-pressed",b.dataset.vista===def.vista);
  const q=satQual();$("nvista").textContent=!eSat()?"":q.pt?"São fotografias aéreas de 2025. Gastam mais dados móveis do que o mapa.":q.tt?"Gasta mais dados móveis do que o mapa.":"Aqui o satélite precisa da chave do TomTom (botão do semáforo). Sem ela, só há em Portugal continental.";
}
function virarMapa(){
  if(!mapa)return;
  if(centrar&&eu)camara();
  else mapa.easeTo({pitch:def.vista==="3d"?55:0,...def.vista==="norte"&&{bearing:0},duration:600});
}
$("vista").onclick=()=>{pintarVista();$("dvista").showModal()};
$("dvista").addEventListener("click",e=>{
  const b=e.target.closest("[data-mapa],[data-vista]");if(!b)return;
  if(b.dataset.vista){def.vista=b.dataset.vista;guardar("definicoes",def);virarMapa()}
  else if(def.mapa!==b.dataset.mapa){def.mapa=b.dataset.mapa;guardar("definicoes",def);estilo()}
  pintarVista();
});
$("eu").onclick=()=>{if(!eu){ligarGps();aviso("À procura da tua localização…")}porCentrar(true)};
porCentrar(true);

/* ---------- localização ---------- */
let gps=null;
function ligarGps(){
  if(!navigator.geolocation)return aviso("Este browser não dá acesso à localização.",0);
  if(gps!=null)navigator.geolocation.clearWatch(gps);
  gps=navigator.geolocation.watchPosition(posicao,e=>{
    if(e.code===1){eu=null;aviso("Sem acesso à localização. Autoriza-a nas Definições do telemóvel para veres o percurso.",9000);if(destino&&!rota)resumo("Sem a tua localização não dá para calcular o percurso. Podes abrir noutra app.",true)}
    else if(!eu)aviso("Ainda sem sinal de GPS.");
  },{enableHighAccuracy:true,maximumAge:1000,timeout:20000});
}
let antes=null;
function posicao({coords:c0,timestamp:quando}){
  /* há rádios que não dizem a velocidade nem a direção: tiram-se das duas últimas posições */
  let c=c0;const aqui=[c.longitude,c.latitude], t=quando||Date.now(), dt=antes?(t-antes.t)/1000:0;
  if(c.speed==null&&dt>.4&&dt<15){
    const d=dist(antes.p,aqui), v=d>Math.max(3,c.accuracy/4)?d/dt:0;
    c={longitude:c.longitude,latitude:c.latitude,accuracy:c.accuracy,speed:v<70?v:0,heading:v>1?rumo(antes.p,aqui):null};
  }
  if(!antes||dt>.4)antes={p:aqui,t};
  const primeira=!eu, anda=c.speed>1&&c.heading!=null&&!isNaN(c.heading);
  eu={p:[c.longitude,c.latitude],prec:c.accuracy,rumo:anda?c.heading:null,vel:c.speed||0};
  if(mapa){
    if(anda)virado=c.heading;
    pontoEu.setLngLat(eu.p).addTo(mapa);pintarEu();
  }
  if(primeira){guardar("onde",eu.p);if(destino&&!rota)calcular()}
  if(viagem)avancar();
  velocidade();avisarMeus();verSat();if(def.radares)radares.renovar(eu.p).then(n=>{if(n){radaresNoMapa();contarRadares()}});
  if(!destino||viagem)camara();
}
ligarGps();

/* ---------- velocidade e limite ---------- */
let passou=false;
const max0=(a,b)=>{const m=a&&b?Math.min(a,b):a||b;return m?m/.75:0};
function velocidade(){
  $("vel").hidden=!def.vel||!eu||(!!destino&&!viagem);
  if(!eu)return;
  const kmh=Math.round(eu.vel*3.6), carro=!viagem||modo==="car", naRota=viagem&&!viagem.fora&&viagem.em!=null&&rota.limites;
  let lim=null;
  if(def.limites&&carro){
    lim=naRota&&rota.limites.find(l=>viagem.em>=l.de&&viagem.em<l.ate)?.kmh||null;
    if(!lim&&eu.prec<60)lim=limiteOSM(eu.p,eu.rumo,eu.vel);
  }
  const teu=+def.limite||0, demais=!!(lim&&kmh>lim+ +def.margem)||!!(teu&&kmh>teu);
  $("kmh").textContent=kmh;$("vel").classList.toggle("demais",demais);
  /* o arco: com limite, três quartos são o limite; sem limite, vai até 160 */
  $("cheio").style.strokeDashoffset=100-100*Math.min(1,kmh/(max0(lim,teu)||160));$("cheio").style.opacity=kmh?1:0;
  $("vel").classList.toggle("comlimite",!!lim);$("limite").hidden=!lim;$("limite").textContent=lim||"";$("limite").setAttribute("aria-label",lim?`Limite ${lim}`:"");
  /* a voz avisa uma vez; só volta a avisar depois de abrandar */
  const max=lim&&teu?Math.min(lim,teu):lim||teu;
  if(demais&&!passou){passou=true;if(def.vozvel)dizer(`Atenção, o limite é ${max}`,["atencao",...limite(max)])}
  else if(!max||kmh<=max-2)passou=false;
}

/* ---------- pesquisa ---------- */
let tQ, cQ;
function linha(d){
  const b=el("button",null,"res"), s=el("span");s.append(el("b",d.nome));
  if(d.tipo!=null&&(d.tipo===""||LOCAIS[d.tipo])){const i=el("em");i.innerHTML=iconeLocal(d.tipo,34);b.append(i)}
  const nota=[d.tipo&&d.tipo!=="z"?LOCAIS[d.tipo]?.[0]:"",d.morada].filter(Boolean).join(" · ");if(nota)s.append(el("small",nota));
  b.append(s);if(eu)b.append(el("i",metros(dist(eu.p,d.p))));
  b.onclick=()=>abrirLocal(d);return b;
}
function mostrar(titulo,itens,nota){
  const l=$("lista");l.replaceChildren();
  if(titulo)l.append(el("h2",titulo));
  l.append(...itens.map(linha));if(nota)l.append(el("p",nota,"nota"));
  l.hidden=!l.children.length;l.scrollTop=0;
}
const recentes=()=>{const r=ler("recentes",[]);mostrar(r.length?"Recentes":"",r)};
function local(f){
  const p=f.properties.geocoding||f.properties, rua=[p.street,p.housenumber].filter(Boolean).join(" "), nome=p.name||rua||p.city||"Local";
  return {nome,morada:[...new Set([p.name&&rua,p.postcode,p.district,p.city,p.county,p.country==="Portugal"?"":p.country])].filter(x=>x&&x!==nome).slice(0,3).join(", "),p:f.geometry.coordinates};
}
/* Números de porta: o OpenStreetMap tem poucos fora das cidades; com a chave, pergunta-se ao TomTom */
function moradaTT(a,p){
  const nome=[a.streetName||a.street,a.streetNumber].filter(Boolean).join(" ");
  return nome&&{nome,morada:[...new Set([a.extendedPostalCode||a.postalCode,a.municipalitySubdivision,a.municipality,a.countryCode==="PT"?"":a.country])].filter(Boolean).slice(0,3).join(", "),p};
}
async function noTomTom(q,c0,signal,onde){
  const u=new URL(`${TT}search/2/search/${encodeURIComponent(q)}.json`);
  for(const [k,v] of Object.entries({key:chave,language:"pt-PT",limit:6,lat:c0[1].toFixed(2),lon:c0[0].toFixed(2)}))u.searchParams.set(k,v);
  if(onde.length)u.searchParams.set("countrySet",onde.join());
  const r=await fetch(u,{signal:AbortSignal.any?AbortSignal.any([signal,AbortSignal.timeout(6000)]):signal});if(!r.ok)return [];
  return (await r.json()).results.map(x=>{
    const a=x.address||{}, p=[x.position.lon,x.position.lat], m=moradaTT(a,p);
    if(x.type==="POI"&&x.poi?.name)return {nome:x.poi.name,morada:m?[m.nome,m.morada].filter(Boolean).join(", "):a.municipality||"",p,tipo:"z"};
    return a.streetNumber?m:null;
  }).filter(Boolean);
}
/* Morada de um sítio em que se carregou no mapa */
async function moradaDe(p){
  const minha=minhas.find(m=>dist(m.p,p)<12);if(minha)return minha;
  try{const m=await portaEm(p);if(m)return corrigida(m.p)||{...m,p,porta:m.p}}catch(e){}
  if(chave)try{
    const r=await fetch(`${TT}search/2/reverseGeocode/${p[1].toFixed(6)},${p[0].toFixed(6)}.json?language=pt-PT&radius=100&key=${encodeURIComponent(chave)}`);
    const m=r.ok&&moradaTT((await r.json()).addresses?.[0]?.address||{},p);if(m)return m;
  }catch(e){}
  try{
    const r=await fetch(`https://photon.komoot.io/reverse?lon=${p[0].toFixed(6)}&lat=${p[1].toFixed(6)}&radius=0.1&limit=1&lang=default`);
    const f=r.ok&&(await r.json()).features[0];return f?{...local(f),p}:null;
  }catch(e){return null}
}
/* Rua encontrada mas sem a porta: procura-a nas moradas do INE */
async function portasINE(q,ruas,u,signal){
  const e=numeroEscrito(q);if(!e)return [];
  try{
    const l=await Promise.all(ruas.slice(0,4).map(f=>{const p=f.properties.geocoding||f.properties;return porta(p.street||p.name||"",e.n,f.geometry.coordinates)}));
    return l.filter(d=>d&&!corrigida(d.p)).reduce((a,d)=>juntar(a,[d]),[]);
  }catch(x){return []}
}
/* junta as listas sem repetir a mesma porta */
const juntar=(a,b)=>[...a,...b.filter(d=>!a.some(n=>n.nome===d.nome&&n.morada.slice(0,5)===d.morada.slice(0,5)||dist(n.p,d.p)<15))];
const igual=(a,b)=>simples(a.nome)===simples(b.nome)&&dist(a.p,b.p)<250;
const unir=(...ls)=>{const o=[];for(const d of ls.flat())if(d&&!o.some(x=>igual(x,d)||x.nome===d.nome&&x.morada===d.morada||!x.tipo&&!d.tipo&&/\d/.test(x.nome)&&dist(x.p,d.p)<15))o.push(d);return o};
/* Junta quatro fontes, e mostra cada uma mal chega: o que guardaste, a nossa lista (locais e ruas de Portugal), o OpenStreetMap e, com chave, o TomTom */
const PAISES={PT:"Portugal",ES:"Espanha",FR:"França",DE:"Alemanha",CH:"Suíça",LU:"Luxemburgo",BE:"Bélgica",NL:"Países Baixos",GB:"Reino Unido",IT:"Itália"};
/* [] é todo o mundo. Fora de Portugal, "só Portugal" não faria sentido. */
const ondeProcurar=()=>eu&&!emPortugal(eu.p)&&def.paises.join()==="PT"?[]:def.paises;
async function sitioColado(s){
  if(!s.p)return mostrar("",[],"Este link não traz o sítio. No Waze, abre o local, toca em Partilhar e copia o link. Também podes colar as coordenadas.");
  cQ?.abort();const c=cQ=new AbortController(), d={nome:s.nome||"Sítio que colaste",morada:"",p:s.p};mostrar("",[d]);
  const m=await moradaDe(s.p);if(c!==cQ||c.signal.aborted||!m)return;
  mostrar("",[s.nome?{...d,morada:[m.nome,m.morada].filter(Boolean).join(", ")}:{...m,p:s.p}]);
}
async function pesquisar(q,onde=ondeProcurar()){
  const colado=sitioDoTexto(q);if(colado)return sitioColado(colado);
  cQ?.abort();const c=cQ=new AbortController(), vivo=()=>c===cQ&&!c.signal.aborted, nosso=!onde.length||onde.includes("PT");
  const c0=eu?.p||ultimo||LISBOA, e=numeroEscrito(q), f={meus:minhasDe(q),portas:[],nossos:[],terras:[],osm:[],tt:[]};let falta=3, rede=false;
  const pintar=()=>{
    if(!vivo())return;
    const l=unir(f.meus,f.portas,f.terras,f.nossos,f.tt,f.osm).slice(0,14);
    if(l.length)mostrar(f.nossos.aviso&&!f.meus.length&&!f.portas.length&&!f.tt.length&&!f.osm.length?f.nossos.aviso:"",l);
    else if(!falta)mostrar("",[],!navigator.onLine||!rede?navigator.onLine?"A pesquisa não respondeu. Tenta daqui a pouco.":"Sem rede para pesquisar.":"Nada encontrado.");
    if(!l.length&&!falta&&rede&&onde.length){const b=el("button","Procurar em todos os países","todos");b.onclick=()=>pesquisar(q,[]);$("lista").append(b)}
    if(!l.length&&!falta&&navigator.onLine){const a=abreApp("Waze",noWaze(q,SO));a.className="todos";a.textContent="Procurar no Waze";$("lista").append(a,el("p","No Waze, abre o local, toca em Partilhar e copia o link. Volta aqui e cola-o na pesquisa: o Rumo leva-te lá.","nota"))}
    else if($("lista").hidden)mostrar("",[],"À procura…");
  };
  const fim=p=>p.then(()=>{rede=true},()=>{}).then(()=>{falta--;pintar()});
  await Promise.all([
    fim((async()=>{
      if(!nosso)return;f.nossos=await procurar(e?e.resto:q,c0);pintar();
      if(e){
        const ruas=f.nossos.filter(d=>!d.tipo).slice(0,4), l=await Promise.all(ruas.map(r=>porta(r.nome,e.n,r.p,2500)));
        f.portas=unir(l.filter(d=>d&&!corrigida(d.p)));if(f.portas.length)f.nossos=f.nossos.filter(d=>!d.tipo).slice(0,4);
        else if(!ruas.length)f.nossos=unir(await procurar(q,c0),f.nossos);
      }
    })()),
    fim((async()=>{const l=(await deFora(q,c0,c.signal,onde)).filter(d=>(!onde.length||!d.pais||onde.includes(d.pais))&&(d.terra||condiz(e?e.resto:q,d.nome+" "+d.morada))&&!f.nossos.some(n=>n.tipo==="y"&&d.terra&&n.nome===d.nome&&dist(n.p,d.p)<15000));f.terras=l.filter(d=>d.terra&&simples(d.nome).startsWith(simples(q).slice(0,40)));f.osm=l.filter(d=>!f.terras.includes(d));if(e&&!f.portas.length)f.portas=await portasINE(q,l.filter(d=>d.rua).map(d=>d.f),null,c.signal)})()),
    fim(chave?noTomTom(q,c0,c.signal,onde).then(l=>{f.tt=l}):Promise.resolve())
  ]);
}
/* OpenStreetMap: Photon e, se falhar, Nominatim. Vai só a zona (cerca de 1 km), não a posição exata. */
async function deFora(q,c0,signal,onde){
  const pede=async outra=>{
    const u=new URL(outra?MORADAS:MORADAS2);u.searchParams.set("q",q);u.searchParams.set("limit",onde.length>1?"20":"7");
    if(outra){u.searchParams.set("lang","default");u.searchParams.set("lon",c0[0].toFixed(2));u.searchParams.set("lat",c0[1].toFixed(2));if(onde.length===1)u.searchParams.set("countrycode",onde[0])}
    else{u.searchParams.set("format","geocodejson");u.searchParams.set("addressdetails","1");u.searchParams.set("accept-language","pt");u.searchParams.set("viewbox",[c0[0]-.5,c0[1]+.5,c0[0]+.5,c0[1]-.5].map(x=>x.toFixed(2)).join());if(onde.length)u.searchParams.set("countrycodes",onde.join().toLowerCase())}
    const r=await fetch(u,{signal});if(!r.ok)throw new Error(r.status);
    return (await r.json()).features.map(f=>{const p=f.properties.geocoding||f.properties;return {...local(f),f,pais:(p.countrycode||p.country_code||"").toUpperCase(),terra:p.osm_key==="place"||p.osm_value==="administrative",rua:!!p.street||p.osm_key==="highway"}});
  };
  try{return await pede(true)}catch(e){if(signal.aborted||!navigator.onLine)throw e;await new Promise(r=>setTimeout(r,1200));if(signal.aborted)throw e;return pede(false)}
}
$("q").oninput=()=>{
  const q=$("q").value.trim();$("limpar").hidden=!$("q").value;clearTimeout(tQ);
  if(q.length<3){cQ?.abort();recentes();return}
  tQ=setTimeout(()=>pesquisar(q),350);
};
$("q").onfocus=()=>{aPesquisar(true);if($("q").value.trim().length<3)recentes();else $("q").oninput()};
$("q").onkeydown=e=>{
  if(e.key==="Enter"){clearTimeout(tQ);const q=$("q").value.trim();if(q)pesquisar(q);$("q").blur()}
  if(e.key==="Escape"){limpar();$("q").blur()}
};
const aPesquisar=v=>{document.body.classList.toggle("pesquisa",v);arrumar()};
function limpar(){aPesquisar(false);clearTimeout(tQ);cQ?.abort();$("q").value="";$("limpar").hidden=true;$("lista").hidden=true}
$("limpar").onclick=()=>{limpar();$("q").focus()};
$("cancelar").onclick=()=>{limpar();$("q").blur()};
$("mapa").addEventListener("pointerdown",()=>{$("lista").hidden=true;aPesquisar(false);$("q").blur()});

/* ---------- Casa e Trabalho ---------- */
const FAV={casa:"Casa",trabalho:"Trabalho"};
$("atalhos").onclick=e=>{
  const b=e.target.closest("button"), k=b?.dataset.a;if(b?.dataset.p)return perto(b);if(!k)return;
  if(k==="favoritos"){pintarFavoritos();return $("dfavoritos").showModal()}
  const d=ler(k,null);if(d)return abrir({...d,nome:FAV[k]},false);
  definirFav=k;$("fvtit").textContent=`Onde fica: ${FAV[k]}?`;$("dfav").showModal();
};
let definirFav=null, aEscolher=null;
$("fvaqui").onclick=()=>{$("dfav").close();guardarAqui(definirFav)};
$("fvprocura").onclick=()=>{aEscolher=definirFav;$("dfav").close();aviso(`Pesquisa a morada e toca em “Guardar como ${FAV[definirFav]}”.`);$("q").focus()};
/* ---------- favoritos: os locais que quiseres, com o nome que lhes deres ---------- */
let favoritos=ler("favoritos",[]), porNome=null;
setTimeout(marcarMeus);
const favEm=p=>favoritos.find(f=>dist(f.p,p)<15);
function pintarFavoritos(){
  $("lfav").replaceChildren(...favoritos.map(f=>{
    const l=el("div",null,"fila"), b=linha(f), n=el("button","Mudar"), x=el("button","Apagar");
    b.onclick=()=>{$("dfavoritos").close();abrir(f,false)};
    n.setAttribute("aria-label",`Mudar o nome de ${f.nome}`);n.onclick=()=>darNome(f);
    x.className="apagar";x.setAttribute("aria-label",`Apagar ${f.nome}`);x.onclick=()=>{if(confirm(`Apagar ${f.nome} dos favoritos?`)){favoritos=favoritos.filter(y=>y!==f);guardarFavoritos()}};
    l.append(b,n,x);return l;
  }));
  $("semfav").hidden=!!favoritos.length;
}
function guardarFavoritos(){guardar("favoritos",favoritos);pintarFavoritos();pintarEstrela()}
function pintarEstrela(){const f=destino&&favEm(destino.p);$("favoritar").textContent=f?"★ Favorito":"☆ Favorito";$("favoritar").setAttribute("aria-pressed",!!f)}
function darNome(f){porNome=f;$("nomefav").value=f.nome==="Ponto no mapa"?"":f.nome;$("dnome").showModal();$("nomefav").select()}
$("fnome").onsubmit=e=>{
  e.preventDefault();const nome=$("nomefav").value.trim();if(!nome||!porNome)return;
  const n={nome,morada:porNome.morada||"",p:porNome.p}, i=favoritos.indexOf(porNome);
  favoritos=i<0?[...favoritos,n].slice(-100):favoritos.with?favoritos.with(i,n):favoritos.map((x,j)=>j===i?n:x);
  porNome=null;guardarFavoritos();$("dnome").close();aviso(`${nome}: guardado nos favoritos.`);
};
$("nfechar").onclick=()=>$("dnome").close();
$("favoritar").onclick=()=>{
  if(!destino)return;const f=favEm(destino.p);
  if(f){if(confirm(`Tirar ${f.nome} dos favoritos?`)){favoritos=favoritos.filter(y=>y!==f);guardarFavoritos()}return}
  darNome({nome:destino.nome,morada:destino.nome==="Ponto no mapa"?destino.morada:[destino.nome,destino.morada].filter(Boolean).join(", "),p:destino.p});
};
async function favoritoAqui(){
  if(!seiOnde())return;const p=eu.p, m=await moradaDe(p);
  darNome({nome:m?.nome||"",morada:m?[m.nome,m.morada].filter(Boolean).join(", "):"",p});
}
$("favaqui").onclick=favoritoAqui;
/* Guarda o sítio onde estás agora */
const seiOnde=()=>{if(eu&&eu.prec<=60)return true;aviso(eu?"A localização ainda não está certa. Espera um pouco.":"Ainda sem a tua localização.");return false};
async function guardarAqui(k){
  if(!seiOnde())return;
  const p=eu.p, velho=ler(k,null);if(velho&&dist(velho.p,p)>30&&!confirm(`Já tens ${FAV[k]} guardado noutro sítio. Trocar para aqui?`))return;
  const m=await moradaDe(p);
  guardar(k,{nome:FAV[k],morada:m?[m.nome,m.morada].filter(Boolean).join(", "):"",p});
  encherDef();aviso(`${FAV[k]}: guardado onde estás.`);
}
$("aqui").onclick=async e=>{
  const k=e.target.closest("button")?.dataset.aqui;if(!k)return;$("dreportar").close();
  if(k==="favorito")return favoritoAqui();
  if(k!=="numero")return guardarAqui(k);
  if(viagem)return aviso("Termina primeiro a viagem.");
  if(!seiOnde())return;
  const p=eu.p, m=await moradaDe(p);abrir({nome:"Ponto no mapa",morada:"",...m,p},false);corrigir(p,"Fica no sítio onde estás.");
};
$("accoes").onclick=e=>{
  const k=e.target.dataset.g;if(!k)return;
  guardar(k,{nome:FAV[k],morada:destino.nome===FAV[k]?destino.morada:[destino.nome,destino.morada].filter(Boolean).join(", "),p:destino.p});
  aviso(`Guardado como ${FAV[k]}.`);
};

/* ---------- moradas corrigidas por ti: número no mapa e primeiras na pesquisa ---------- */
let placas=[], corr=null;
const simples=t=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function minhasDe(q){const t=simples(q).split(/[\s,]+/).filter(Boolean);return [...minhas,...favoritos].filter(d=>{const m=simples(d.nome+" "+d.morada);return t.every(x=>/^\d/.test(x)?m.split(/[\s,]+/).includes(x):m.includes(x))})}
const verPlacas=()=>{const v=mapa.getZoom()>=14.5;placas.forEach(m=>m.getElement().hidden=!v)};
function pintarPlacas(){
  if(!mapa)return;placas.forEach(m=>m.remove());
  placas=minhas.map(d=>{const b=el("button",/(\d+\s?\p{L}?)$/u.exec(d.nome)?.[1]||"•","porta");b.setAttribute("aria-label",d.nome);b.onclick=e=>{e.stopPropagation();if(!viagem)abrir(d)};return new maplibregl.Marker({element:b}).setLngLat(d.p).addTo(mapa)});
  verPlacas();
}
pintarPlacas();mapa?.on("zoom",verPlacas);
/* "Rua X, 27, Terra" → nome "Rua X 27" e morada "Terra" */
function partir(t){
  const p=t.split(",").map(x=>x.trim()).filter(Boolean);if(/^(n\.?\s?[ºo°]?\s*)?\d+\s?\p{L}?$/iu.test(p[1]||""))p.splice(0,2,p[0]+" "+p[1].replace(/^\D+/,""));
  return {nome:p[0],morada:p.slice(1).join(", ")};
}
const favDe=d=>Object.keys(FAV).find(k=>FAV[k]===d.nome);
function corrigir(p,nota){
  if(!destino||viagem)return;corr={d:destino,p:p||destino.p};
  $("novamorada").value=favDe(destino)?destino.morada:destino.nome==="Ponto no mapa"?"":[destino.nome,destino.morada].filter(Boolean).join(", ");
  $("mnota").textContent=nota||"";$("dcorrigir").showModal();
}
$("corrigir").onclick=()=>corrigir();
$("mfechar").onclick=()=>$("dcorrigir").close();
$("dcorrigir").addEventListener("close",()=>{if(destino)pontoFim?.setLngLat(destino.p)});
$("maqui").onclick=()=>{
  if(!eu||eu.prec>40){$("mnota").textContent="A localização ainda não está certa. Espera um pouco ou acerta no mapa.";return}
  corr.p=eu.p;$("mnota").textContent="O alfinete vai para o sítio onde estás.";
};
$("mmapa").onclick=()=>{$("dcorrigir").close();mapa?.easeTo({center:destino.p,zoom:18,pitch:0,padding:margens()});aviso("Arrasta o alfinete vermelho para a porta certa.",8000)};
pontoFim?.on("dragend",()=>{const l=pontoFim.getLngLat();if(viagem)pontoFim.setLngLat(destino.p);else corrigir([l.lng,l.lat],"O alfinete fica no sítio novo.")});
$("fcorrigir").onsubmit=async e=>{
  e.preventDefault();const m=partir($("novamorada").value);if(!m.nome||!corr)return;
  const {d:velho,p}=corr, k=favDe(velho), antes=minhas.find(x=>dist(x.p,velho.p)<5);corr=null;
  const tapa=velho.porta&&dist(velho.porta,velho.p)<20&&velho.porta||antes?.tapa||(await portaEm(p,15).catch(()=>null))?.p, n={...m,p,...tapa&&{tapa}};
  const outra=x=>dist(x.p,velho.p)>5&&dist(x.p,p)>5;
  minhas=[n,...minhas.filter(outra)].slice(0,500);guardar("minhas",minhas);
  for(const f of Object.keys(FAV)){const g=ler(f,null);if(f===k||g&&dist(g.p,velho.p)<5)guardar(f,{nome:FAV[f],morada:[m.nome,m.morada].filter(Boolean).join(", "),p})}
  if(favoritos.some(f=>dist(f.p,velho.p)<5)){favoritos=favoritos.map(f=>dist(f.p,velho.p)<5?{...f,morada:[m.nome,m.morada].filter(Boolean).join(", "),p}:f);guardarFavoritos()}
  guardar("recentes",ler("recentes",[]).filter(outra));
  $("dcorrigir").close();pintarPlacas();if(portasFeitas)desenharPortas();
  abrir(k?ler(k,null):n,!k);aviso("Morada corrigida.");
};

/* ---------- perto de mim ---------- */
async function perto(b){
  const c0=eu?.p||(mapa&&mapa.getCenter().toArray())||LISBOA, nome=b.textContent.trim();
  cQ?.abort();const c=cQ=new AbortController();clearTimeout(tQ);
  aPesquisar(true);mostrar(nome,[],"À procura…");
  const t={"amenity:fuel":"g","amenity:restaurant":"r","amenity:cafe":"c","amenity:pharmacy":"f","shop:supermarket":"s"}[b.dataset.p];
  if(t)try{
    const l=(await locaisPerto(c0,15000)).filter(d=>d.tipo===t&&d.certeza>=5&&(t!=="s"||/lidl|pingo|continente|aldi|intermarch|minipre|mercadona|auchan|super|mini ?mercado|spar|covir|amanhecer|froiz|leclerc/i.test(d.nome))).sort((x,y)=>dist(c0,x.p)-dist(c0,y.p)).slice(0,30);
    if(c.signal.aborted)return;if(l.length)return mostrar(nome,l);
  }catch(e){}
  const u=new URL("https://photon.komoot.io/reverse");
  for(const [k,v] of Object.entries({lon:c0[0].toFixed(3),lat:c0[1].toFixed(3),osm_tag:b.dataset.p,radius:15,limit:20,lang:"default"}))u.searchParams.set(k,v);
  for(let vez=0;vez<3;vez++)try{
    const r=await fetch(u,{signal:c.signal});if(!r.ok)throw new Error(r.status);
    const itens=(await r.json()).features.map(f=>{const d=local(f);if(!f.properties.name)d.nome=nome.replace(/Parques/,"Parque");return d}).sort((x,y)=>dist(c0,x.p)-dist(c0,y.p));
    if(c===cQ&&!c.signal.aborted)mostrar(nome,itens,itens.length?"":"Não encontrei nada a menos de 15 km.");
    return;
  }catch(e){if(c.signal.aborted)return;await new Promise(r=>setTimeout(r,900*(vez+1)))}
  if(c===cQ&&!c.signal.aborted)mostrar(nome,[],navigator.onLine?"A pesquisa não respondeu. Tenta daqui a pouco.":"Sem rede para pesquisar.");
}
/* Dizer o destino, onde o browser souber ouvir */
const Ouvido=window.SpeechRecognition||window.webkitSpeechRecognition;
if(Ouvido){
  $("micro").hidden=false;let o=null;
  $("micro").onclick=()=>{
    if(o)return o.stop();
    calar();o=new Ouvido();o.lang="pt-PT";
    const fim=()=>{o=null;$("micro").classList.remove("ouve");$("q").placeholder="Para onde vamos?"};
    o.onresult=e=>{const t=e.results[0][0].transcript;aPesquisar(true);$("q").value=t;$("limpar").hidden=false;pesquisar(t)};
    o.onerror=e=>{fim();if(e.error!=="aborted")aviso(e.error==="not-allowed"||e.error==="service-not-allowed"?"Sem acesso ao microfone. Escreve o destino.":"Não percebi. Tenta outra vez.")};o.onend=fim;
    try{o.start();$("micro").classList.add("ouve");$("q").placeholder="Diz o destino…"}catch(e){fim()}
  };
}
$("musica").onclick=()=>$("dmusica").showModal();
$("players").append(...musicas(SO).map(([n,c,u])=>{const a=abreApp(n,u);a.style.setProperty("--c",c);return a}));
$("players").onclick=()=>$("dmusica").close();

/* ---------- avisos marcados: os teus ficam neste aparelho; a Polícia vai para a casa toda, durante uma hora ---------- */
let daCasa=[];
const chaveDe=a=>a.id||a.t, todos=()=>[...alertas,...daCasa.filter(a=>Date.now()-a.t<casa.DURA)];
let alertas=ler("alertas",[])||[], marcas=[], ditos=new Map();
function pintarMarcas(){
  marcas.forEach(m=>m.remove());
  marcas=!mapa?[]:todos().filter(a=>TIPOS[a.tipo]).map(a=>{
    const b=el("button",null,"marca");b.innerHTML=sinal(a.tipo);b.setAttribute("aria-label",TIPOS[a.tipo][0]+", apagar");
    b.onclick=e=>{e.stopPropagation();const n=TIPOS[a.tipo][0];
      if(a.id){if(confirm(`${n}: ${a.meu?"marcado aqui":"marcado noutro aparelho teu"}, ${haQuanto(a.t)}. Já não está lá? Apaga em todos os aparelhos.`))casa.apagar(a.id).catch(()=>aviso("Não consegui apagar. Vê se tens rede."));return}
      if(confirm(`Apagar “${n}” do mapa?`)){alertas=alertas.filter(x=>x!==a);guardar("alertas",alertas);pintarMarcas()}};
    return new maplibregl.Marker({element:b}).setLngLat(a.p).addTo(mapa)});
}
pintarMarcas();
const haQuanto=t=>{const m=Math.round((Date.now()-t)/6e4);return m<1?"agora mesmo":`há ${m} min`};
for(const [k,[n]] of Object.entries(TIPOS)){const b=el("button");b.innerHTML=sinal(k);b.append(n);b.dataset.r=k;$("tipos").append(b)}
let onde=null;
$("reportar").onclick=()=>{if(!eu)return aviso("Ainda sem a tua localização.");onde={p:eu.p,rumo:eu.rumo};$("dreportar").showModal()};
$("tipos").onclick=e=>{
  const k=e.target.closest("button")?.dataset.r;if(!k)return;
  if(k==="policia"){$("dreportar").close();return marcarPolicia(onde)}
  const a={tipo:k,...onde,t:Date.now()};ditos.set(chaveDe(a),Date.now()+3e5);
  alertas=[...alertas,a].slice(-200);guardar("alertas",alertas);pintarMarcas();$("dreportar").close();aviso(`${TIPOS[k][0]}: marcado aqui.`);
};
/* Avisa quando te aproximas, uma vez por passagem. Se o marcaste em andamento, só no mesmo sentido. */
const desvio=(a,b)=>Math.abs((a-b+540)%360-180);
function avisarMeus(){
  if(!eu||eu.rumo==null)return;
  const perto=Math.max(150,Math.min(600,eu.vel*18)), seus=def.meus?todos():[];
  for(const a of seus){
    if(!TIPOS[a.tipo])continue;
    const d=dist(eu.p,a.p), c=chaveDe(a), pol=a.tipo==="policia", longe=pol?Math.max(400,perto*1.6):perto;
    if(d>longe*2){if(ditos.get(c)<Date.now())ditos.delete(c);continue}
    if(d>longe||d<15||ditos.has(c)||desvio(rumo(eu.p,a.p),eu.rumo)>40||(!pol&&a.rumo!=null&&desvio(a.rumo,eu.rumo)>60))continue;
    ditos.set(c,Date.now()+6e4);aviso(`${TIPOS[a.tipo][0]} a ${metros(d)}`,7000);dizer(`${TIPOS[a.tipo][1]} daqui a ${metrosFalados(d)}`,[a.tipo,daqui(d)]);return;
  }
  avisarRadar(seus);
}
/* Radares fixos: com ou sem percurso, acima de 18 km/h, e com mais antecedência quanto mais depressa */
function avisarRadar(seus){
  if(!def.radares||eu.vel<5||!radares.permitido(eu.p))return;
  const base=Math.max(300,Math.min(900,eu.vel*25));
  for(const r of radares.lista()){
    if(Math.abs(r.p[1]-eu.p[1])>.08)continue;
    /* velocidade média nos dois sentidos: só se conhece uma das pontas, por isso conta-se o troço todo */
    const d=dist(eu.p,r.p), c="r"+r.p, zona=r.m&&!r.s, longe=zona?r.m+400:base;
    if(d>longe*2){if(ditos.get(c)<Date.now())ditos.delete(c);continue}
    if(d>longe||d<15||ditos.has(c)||desvio(rumo(eu.p,r.p),eu.rumo)>(zona?45:30)||!radares.paraMim(r,eu.rumo)||seus.some(a=>a.tipo==="radar"&&dist(a.p,r.p)<120))continue;
    ditos.set(c,Date.now()+6e4);
    if(r.m){const km=(r.m/1000).toLocaleString("pt-PT",{maximumFractionDigits:1});
      aviso(`Velocidade média: ${r.e}, ${km} km, limite ${r.v}`,9000);dizer(zona?`Zona de velocidade média na ${r.e}. O limite é ${r.v}`:`Radar de velocidade média daqui a ${metrosFalados(d)}, durante ${km} quilómetros. O limite é ${r.v}`,zona?["zona",...limite(r.v)]:["media",daqui(d),...limite(r.v)]);return}
    aviso(`Radar a ${metros(d)}${r.v?`, limite ${r.v}`:""}`,8000);dizer(`Radar daqui a ${metrosFalados(d)}${r.v?`. O limite é ${r.v}`:""}`,["radar",daqui(d),...limite(r.v)]);return;
  }
}
async function radaresNoMapa(){
  if(!mapa?.getLayer("rota"))return;
  const dados={type:"FeatureCollection",features:(def.radares?radares.lista():[]).map(r=>({type:"Feature",properties:{},geometry:{type:"Point",coordinates:r.p}}))};
  if(mapa.getSource("radares"))return mapa.getSource("radares").setData(dados);
  if(!desenhoRadar){const i=new Image(96,96);i.src="data:image/svg+xml,"+encodeURIComponent(sinal("radar").replace("<svg ",'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" '));try{await i.decode()}catch(e){return}desenhoRadar=i}
  if(!mapa.getLayer("rota")||mapa.getSource("radares"))return;
  if(!mapa.hasImage("radar"))mapa.addImage("radar",desenhoRadar,{pixelRatio:2});
  mapa.addSource("radares",{type:"geojson",data:dados});
  mapa.addLayer({id:"radares",type:"symbol",source:"radares",minzoom:10,layout:{"icon-image":"radar","icon-size":["interpolate",["linear"],["zoom"],10,.4,15,.75],"icon-allow-overlap":true}});
}
let desenhoRadar=null;
radares.prontos.then(()=>{radaresNoMapa();contarRadares()});
function contarRadares(){
  const e=radares.estado();
  $("dradares").textContent=eu&&!radares.permitido(eu.p)?"Só em Portugal e Espanha":e.oficiais?`${e.oficiais} oficiais${e.outros?` e mais ${e.outros} na tua região`:""}`:"A lista ainda não chegou";
}

/* ---------- a tua conta: os mesmos dados em todos os aparelhos ---------- */
/* Listas juntam-se quando se entra; no resto vale o que está na conta */
/* dependem da força, do ecrã e das vozes de cada aparelho */
const DO_APARELHO=["predios","grande","tam","qualvoz"];
const paraConta=(k,v)=>k==="definicoes"&&v?Object.fromEntries(Object.entries(v).filter(([x])=>!DO_APARELHO.includes(x))):v;
const MOSTRAR={
  tomtom:v=>{chave=v||"";queixa=0;camadaTransito();verSat();numerosTT();$("transito").setAttribute("aria-pressed",!!chave&&verTransito)},
  verTransito:v=>{verTransito=v!==false;camadaTransito();$("transito").setAttribute("aria-pressed",!!chave&&verTransito)},
  favoritos:v=>{favoritos=v||[];pintarFavoritos();pintarEstrela()},
  minhas:v=>{minhas=v||[];pintarPlacas();if(portasFeitas)desenharPortas()},
  alertas:v=>{alertas=v||[];pintarMarcas()},
  definicoes:v=>{const antes=JSON.stringify([def.tema,def.mapa,def.portas]);def={...def,...v};vestir();if(JSON.stringify([def.tema,def.mapa,def.portas])!==antes)estilo();virarMapa();pintarEu();retrato();pintarPaises();radaresNoMapa();velocidade()}
};
function daConta(k,v){
  if(k==="definicoes")v={...def,...v};
  if(JSON.stringify(ler(k,null))===JSON.stringify(v))return;
  aReceber=true;guardar(k,v);aReceber=false;MOSTRAR[k]?.(v);
  if($("definicoes").open)encherDef();
}
/* o que mudou aqui e a conta ainda não tem; fica guardado para quando houver rede */
const porEnviar=()=>new Set(ler("porEnviar",[]));
function mudou(k){
  if(aReceber||!ler("conta",null))return;
  guardar("porEnviar",[...porEnviar().add(k)]);clearTimeout(tEnviar);tEnviar=setTimeout(enviar,700);
}
async function enviar(){
  const l=[...porEnviar()];if(!l.length||!casa.ligado()||primeiraVez||aEnviar)return;
  aEnviar=true;const o=Object.fromEntries(l.map(k=>[k,paraConta(k,ler(k,null))]));
  try{
    await casa.escrever(o);
    guardar("porEnviar",[...porEnviar()].filter(k=>!(k in o)||JSON.stringify(paraConta(k,ler(k,null)))!==JSON.stringify(o[k])));
  }catch(e){}
  aEnviar=false;if(porEnviar().size){clearTimeout(tEnviar);tEnviar=setTimeout(enviar,5000)}
}
function receberDados(o){
  if(primeiraVez){
    for(const k of NA_CONTA){
      const meu=ler(k,null), dela=o[k];
      if(LISTAS.includes(k)&&meu?.length){
        const junto=[...dela||[],...meu.filter(x=>!(dela||[]).some(y=>dist(x.p,y.p)<15&&(x.tipo||"")===(y.tipo||"")))];
        if(junto.length!==(dela||[]).length)guardar("porEnviar",[...porEnviar().add(k)]);
        daConta(k,k==="recentes"?junto.slice(0,8):junto);
      }else if(dela!=null&&dela!=="")daConta(k,dela);
      else if(meu!=null&&meu!=="")guardar("porEnviar",[...porEnviar().add(k)]);
    }
    primeiraVez=false;enviar();return;
  }
  const fica=porEnviar();for(const k of NA_CONTA)if(k in o&&!fica.has(k))daConta(k,o[k]);
}
let conhecidos=null, porMarcar=null;
function receberAvisos(l){
  daCasa=l;pintarMarcas();
  /* os que chegam de novo de outro aparelho, a menos de 15 km, dizem-se logo */
  for(const a of l){
    if(conhecidos&&!conhecidos.has(a.id)&&!a.meu&&eu&&dist(eu.p,a.p)<15000){const d=dist(eu.p,a.p);aviso(`Marcaram ${TIPOS[a.tipo]?.[0].toLowerCase()||"um aviso"} a ${metros(d)} daqui`,8000);dizer(`Marcaram polícia a ${metrosFalados(d)} daqui`,["marcaram",daqui(d)])}
    if(a.meu&&!ditos.has(a.id)&&Date.now()-a.t<6e4)ditos.set(a.id,Date.now()+3e5);
  }
  conhecidos=new Set(l.map(a=>a.id));
}
setInterval(()=>{if(daCasa.some(a=>Date.now()-a.t>=casa.DURA)){daCasa=daCasa.filter(a=>Date.now()-a.t<casa.DURA);pintarMarcas()}},3e4);
let aLigar=null;
const ligarConta=()=>aLigar||=(async()=>{
  conhecidos=null;let espera=[], pronto=false;
  const c=await casa.ligar({dados:o=>pronto?receberDados(o):espera.push(o),avisos:receberAvisos,cair:()=>{daCasa=[];pintarMarcas()}});
  if(!c)return null;
  const velha=ler("conta",null);
  if(velha?.uid!==c.uid){
    /* outra conta neste aparelho: não misturar os dados de uma com os da outra sem perguntar */
    const outra=ler("ultimaConta",null);
    if(outra&&outra!==c.uid&&NA_CONTA.some(k=>LISTAS.includes(k)?ler(k,[])?.length:/casa|trabalho|tomtom/.test(k)&&ler(k,null))&&!confirm("Este aparelho tem dados de outra conta. Juntá-los a esta?")){
      aReceber=true;for(const k of NA_CONTA)if(k!=="definicoes"&&k!=="verTransito"){const v=LISTAS.includes(k)?[]:null;guardar(k,v);MOSTRAR[k]?.(v)}aReceber=false;
    }
    guardar("porEnviar",[]);primeiraVez=true;
  }
  guardar("conta",c);guardar("ultimaConta",c.uid);
  pronto=true;espera.forEach(receberDados);if(!primeiraVez)enviar();
  return c;
})().finally(()=>aLigar=null);
const porqueConta=e=>{const c=e.code||"";return e.message==="casa"?"Esse e-mail já é da app Casa Martins. Cria a conta do Rumo com outro e-mail ou só com um nome."
  :/email-already/.test(c)?"Já existe uma conta com esse nome. Se é tua, toca em Entrar.":/weak-password/.test(c)?"A palavra-passe tem de ter pelo menos 6 letras ou números.":/invalid-email|missing-email/.test(c)?"Esse e-mail ou nome não serve. Usa só letras, números e pontos."
  :/invalid|wrong|not-found|missing-password/.test(c)?"O nome ou a palavra-passe não estão certos. Se ainda não tens conta, toca em Criar conta.":c==="auth/too-many-requests"?"Demasiadas tentativas. Espera uns minutos.":"Não consegui ligar. Vê se tens rede e tenta outra vez."};
async function marcarPolicia(o){
  try{
    if(!casa.ligado()&&!await ligarConta()){porMarcar=o;return pedirConta()}
    const foi=casa.marcar("policia",o.p,o.rumo).then(()=>true);
    const r=await Promise.race([foi,new Promise(r=>setTimeout(()=>r(false),8000))]);
    aviso(r?"Polícia marcada. Aparece em todos os aparelhos com a tua conta.":"Sem rede. Segue quando a ligação voltar, se deixares a app aberta.",7000);
  }catch(e){aviso(porqueConta(e),8000)}
}
function pedirConta(){$("cerro").textContent="";$("cpin").value="";$("dconta").showModal()}
async function abrirConta(nova){
  const b=[$("cok"),$("cnova")];if(b[0].disabled||!$("fconta").reportValidity())return;b.forEach(x=>x.disabled=true);$("cerro").textContent="Um momento…";
  try{
    await casa.entrar($("cnome").value,$("cpin").value,nova);$("cpin").value="";
    await ligarConta();$("dconta").close();encherDef();
    const o=porMarcar;porMarcar=null;if(o)marcarPolicia(o);else aviso(nova?"Conta criada. Entra com ela no outro aparelho.":"Entraste. Os teus dados estão a chegar.",7000);
  }catch(x){$("cerro").textContent=porqueConta(x)}
  b.forEach(x=>x.disabled=false);
}
$("fconta").onsubmit=e=>{e.preventDefault();abrirConta(false)};
$("cnova").onclick=()=>abrirConta(true);
$("cesqueci").onclick=async()=>{
  const q=$("cnome").value.trim();
  if(!q.includes("@")){$("cerro").textContent=q?"As contas só com nome não têm como recuperar a palavra-passe.":"Escreve primeiro o teu e-mail.";return}
  try{await casa.recuperar(q);$("cerro").textContent="Se houver conta com esse e-mail, chega lá uma mensagem para escolheres outra palavra-passe."}catch(e){$("cerro").textContent=porqueConta(e)}
};
$("cfechar").onclick=()=>$("dconta").close();
$("dconta").addEventListener("close",()=>{if(!casa.ligado())porMarcar=null});
$("dligar").onclick=async()=>{
  if(ler("conta",null)){
    if(porEnviar().size&&casa.ligado())await Promise.race([enviar(),new Promise(r=>setTimeout(r,4000))]);
    if(!confirm(porEnviar().size?"Há mudanças que ainda não chegaram à conta. Sair mesmo assim? Ficam só neste aparelho.":"Sair da conta neste aparelho? O que tens guardado continua aqui e na conta."))return;
    localStorage.removeItem("gps:conta");daCasa=[];pintarMarcas();encherDef();return casa.sair().catch(()=>{});
  }
  try{if(await ligarConta())encherDef();else{porMarcar=null;pedirConta()}}catch(e){pedirConta();$("cerro").textContent=porqueConta(e)}
};
{const tenta=()=>{if(ler("conta",null)&&!casa.ligado())ligarConta().then(c=>{if(!c)localStorage.removeItem("gps:conta")}).catch(()=>{});else enviar()};
localStorage.removeItem("gps:familia");tenta();addEventListener("online",tenta);setInterval(tenta,6e4)}

/* ---------- destino e percurso ---------- */
/* Os locais trazem só a terra: a rua e o número vêm da porta mais perto */
async function abrirLocal(d){
  const l={nome:d.nome,morada:d.morada||"",p:d.p,...d.porta&&{porta:d.porta}};abrir(l);
  if(!d.tipo||d.tipo==="y"||/\d/.test(l.morada))return;
  const m=await portaEm(d.p,40).catch(()=>null);if(!m)return;
  l.morada=[m.nome,m.morada].filter(Boolean).join(", ");
  if(destino===l){$("morada").textContent=l.morada;guardar("recentes",[l,...ler("recentes",[]).filter(x=>dist(x.p,l.p)>20)].slice(0,8))}
}
let cFotos;
function fotografias(d){
  cFotos?.abort();const c=cFotos=new AbortController(), t=$("fotos");t.replaceChildren();t.hidden=true;t.scrollLeft=0;
  if(!def.fotos)return;
  fotosDe(d,c.signal,l=>{
    if(c!==cFotos||destino!==d)return;
    t.replaceChildren(...l.map(f=>{
      const g=el("figure"), leg=el("figcaption"), i=new Image();i.alt=f.titulo||d.nome;i.referrerPolicy="no-referrer";i.onerror=()=>g.remove();i.src=f.url;g.append(i);
      if(f.cima)g.append(el("i"));
      if(f.titulo)leg.append(el("b",f.titulo),el("br"));
      if(f.link){const a=el("a",f.autor);a.href=f.link;a.target="_blank";a.rel="noopener";leg.append(a)}else leg.append(f.autor);
      g.append(leg);
      if(f.id){const x=el("button","✕");x.setAttribute("aria-label","Apagar a tua foto");x.onclick=()=>{if(confirm("Apagar esta foto?"))apagarFoto(f.id).then(()=>destino===d&&fotografias(d),()=>aviso("Não consegui apagar a foto."))};g.append(x)}
      return g}));
    /* o rádio (setup Android) não sabe escolher ficheiros */
    if(SO!=="apk"){
      const n=el("label",null,"junta"), i=el("input");i.type="file";i.accept="image/*";n.append(el("b","+"),"Foto",i);
      i.onchange=async()=>{const f=i.files[0];if(!f)return;try{await juntarFoto(d.p,f);if(destino===d)fotografias(d)}catch(e){aviso("Não consegui guardar a foto.")}};t.append(n);
    }
    t.hidden=!t.children.length;
  });
}
function abrir(d,lembrar=true){
  limpar();$("q").blur();destino=d;porCentrar(false);
  if(lembrar)guardar("recentes",[d,...ler("recentes",[]).filter(x=>dist(x.p,d.p)>20)].slice(0,8));
  $("nome").textContent=d.nome;$("morada").textContent=d.morada||"";pintarEstrela();abrirMais(!!aEscolher);aEscolher=null;$("painel").hidden=false;$("painel").scrollTop=0;velocidade();document.body.classList.add("destino");fotografias(d);
  if(mapa){pontoFim.setLngLat(d.p).addTo(mapa);mapa.easeTo({center:d.p,zoom:14,padding:margens()})}
  porModo(modo);
}
function fechar(){document.body.classList.remove("destino");destino=null;rota=null;pediu++;$("painel").hidden=true;pontoFim?.remove();desenhar();porCentrar(true);velocidade()}
$("fechar").onclick=fechar;
function porModo(m){
  modo=m;guardar("modo",m);
  for(const b of $("modos").children)b.setAttribute("aria-pressed",b.dataset.m===m);
  $("apps").replaceChildren(...ligacoes(destino.p,m,SO).map(([n,u])=>abreApp(n,u)));
  calcular();
}
$("modos").onclick=e=>{const m=e.target.closest("button")?.dataset.m;if(m)porModo(m)};
function resumo(t,erro){$("resumo").className=erro?"erro":"";$("resumo").textContent=t}

/* Percurso de carro com trânsito */
async function pedirTomTom(){
  const u=new URL(`${TT}routing/1/calculateRoute/${[eu.p,destino.p].map(p=>p[1]+","+p[0]).join(":")}/json`);
  for(const [k,v] of Object.entries({key:chave,traffic:"true",travelMode:"car",instructionsType:"text",language:"pt-PT",sectionType:"traffic"}))u.searchParams.set(k,v);
  u.searchParams.append("sectionType","speedLimit");
  for(const [k,v] of [["portagens","tollRoads"],["autoestradas","motorways"],["barcos","ferries"]])if(def[k])u.searchParams.append("avoid",v);
  if(eu.rumo!=null)u.searchParams.set("vehicleHeading",Math.round(eu.rumo)%360);
  const r=await fetch(u,{signal:AbortSignal.timeout?.(12000)});
  if(!r.ok)throw Object.assign(new Error("tomtom"),{estado:r.status});
  return prepararTomTom((await r.json()).routes[0]);
}
const semTransito=e=>e===401||e===403?"O TomTom não aceitou a chave do trânsito.":e===429?"Chegaste ao limite de pedidos do TomTom.":"O TomTom não respondeu.";
let queixa=0;
async function pedir(){
  const n=++pediu;
  if(modo==="car"&&chave){
    try{const t=await pedirTomTom();return n===pediu?t:null}
    catch(e){
      if(n!==pediu)return null;
      /* sem o TomTom, segue-se com o percurso normal; avisa no máximo de 10 em 10 minutos */
      if(Date.now()-queixa>6e5){queixa=Date.now();aviso(semTransito(e.estado)+" O percurso não conta com o trânsito.",8000)}
    }
  }
  const r=await fetch(`https://routing.openstreetmap.de/${PERCURSO[modo]}/${eu.p.join()};${destino.p.join()}?overview=full&geometries=geojson&steps=true`,{signal:AbortSignal.timeout?.(20000)});
  const j=await r.json().catch(()=>({}));
  if(n!==pediu)return null;              // entretanto mudou o destino ou o modo
  if(j.code==="NoRoute"||j.code==="NoSegment")throw new Error("caminho");
  if(!r.ok||j.code!=="Ok")throw new Error("servico");
  return preparar(j.routes[0]);
}
async function calcular(){
  rota=null;pediu++;desenhar();$("seguir").disabled=$("verpassos").disabled=true;abrirPassos(false);
  if(!eu)return resumo("À espera da tua localização…");
  resumo("A calcular o percurso…");
  const d=destino, m=modo;
  try{
    const r=await pedir();if(!r)return;
    rota=r;desenhar();
    resumo("");$("resumo").append(el("b",tempo(r.duracao)),`${metros(r.distancia)}${m!=="car"?"":!r.transito?`, sem contar com o trânsito${chave&&(def.portagens||def.autoestradas||def.barcos)?" nem evitar estradas":""}`:r.atraso>=60?`, com ${tempo(r.atraso)} de trânsito`:", sem demoras no trânsito"}`);
    $("passos").replaceChildren(...r.passos.map(p=>{const l=el("li");const b=el("b");b.innerHTML=icone(p.seta,p.saida);l.append(b,el("span",p.texto),el("i",p.dist?metros(p.dist):""));return l}));
    $("seguir").disabled=$("verpassos").disabled=false;
    if(mapa){
      const b=new maplibregl.LngLatBounds();r.pts.forEach(p=>b.extend(p));
      mapa.easeTo({padding:{top:0,bottom:0,left:0,right:0},duration:0});
      mapa.fitBounds(b,{padding:margens(),maxZoom:16,bearing:0,pitch:0});
    }
  }catch(e){
    if(d!==destino||m!==modo)return;
    resumo(e.message==="caminho"?"Não há caminho até aqui neste modo.":"Não consegui calcular o percurso. Podes abrir noutra app.",true);
  }
}
function abrirPassos(v){$("passos").hidden=!v;$("verpassos").setAttribute("aria-expanded",v);$("verpassos").textContent=v?"Fechar passos":"Passos"}
/* o resto das opções fica recolhido; abre-se sozinho quando se anda a escolher a Casa ou o Trabalho */
function abrirMais(v){$("extra").hidden=!v;$("maisop").setAttribute("aria-expanded",v);$("maisop").textContent=v?"Menos":"Mais"}
$("maisop").onclick=()=>{abrirMais($("extra").hidden);if(!$("extra").hidden)$("extra").scrollIntoView({block:"nearest",behavior:"smooth"})};
$("verpassos").onclick=()=>abrirPassos($("passos").hidden);

/* ---------- voz ---------- */
let voz=ler("voz",true);
$("voz").setAttribute("aria-pressed",voz);
/* as vozes em português que o aparelho tem: primeiro as de Portugal */
function vozes(){
  const vistas=new Set(), l=[];
  for(const v of window.speechSynthesis?.getVoices()||[]){const id=v.voiceURI||v.name;if(/^pt/i.test(v.lang)&&!vistas.has(id)){vistas.add(id);l.push({v,id,pt:/^pt[-_]PT/i.test(v.lang)})}}
  l.sort((a,b)=>b.pt-a.pt);let n=0;
  for(const x of l){n++;const nome=x.v.name.replace(/\s*\(.*$/,"").trim();x.nome=(!nome||/^(pt[-_]|portugu)/i.test(nome)?`Voz ${n}`:nome)+(/enhanced|premium|melhorad/i.test(x.v.name+x.id)?", melhorada":"")+(x.pt?"":" (Brasil)")}
  return l;
}
function encherVozes(){
  const l=vozes(), s=$("dqualvoz"), o=(t,v)=>{const e=el("option",t);e.value=v;return e};
  const grupo=(n,x)=>{const e=el("optgroup");e.label=n;e.append(...x);return e};
  s.replaceChildren(grupo("Do Rumo",Object.entries(GRAVADAS).map(([k,[n,q]])=>o(`${n} (${q})`,"g:"+k))),grupo("Deste aparelho",l.length?l.map(x=>o(`${x.nome}, do aparelho`,x.id)):[o("A do aparelho","aparelho")]));
  s.value=gravada()?def.qualvoz:l.find(x=>x.id===def.qualvoz)?.id||l[0]?.id||"aparelho";
  $("dvozes").textContent=gravada()?"Não diz os nomes das ruas":"Diz também os nomes das ruas";
}
/* o Chrome só sabe as vozes um pouco depois de abrir */
window.speechSynthesis?.addEventListener?.("voiceschanged",()=>{if($("definicoes").open)encherVozes()});
const gravada=()=>{const g=/^g:(\w+)$/.exec(def.qualvoz)?.[1];return GRAVADAS[g]?g:null};
/* t: a frase toda, para a voz do aparelho; frases: as gravações que dizem o mesmo */
async function dizer(t,frases,espera){
  if(!voz)return;
  const g=gravada();
  if(g&&frases){window.speechSynthesis?.cancel();if(await dizerGravada(g,def.ritmo,frases,espera)||!voz)return}
  doAparelho(t);
}
function exemplo(){dizer("Daqui a 200 metros, vira à direita",["d200","vira-dir"],true)}
function calar(){calarGravada();window.speechSynthesis?.cancel()}
for(const e of ["pointerdown","click"])document.addEventListener(e,()=>{if(voz&&gravada())acordar()},{passive:true,capture:true});
/* a voz vem logo ao abrir, para depois funcionar sem rede */
setTimeout(()=>{if(voz&&gravada())carregar(gravada(),def.ritmo)},4000);
function doAparelho(t){
  if(!window.speechSynthesis)return;
  const f=new SpeechSynthesisUtterance(falado(t)), v=vozes(), q=v.find(x=>x.id===def.qualvoz)||v[0];
  f.voice=q?.v||null;f.lang=q?.v.lang.replace("_","-")||"pt-PT";f.rate=+def.ritmo||1;
  speechSynthesis.cancel();speechSynthesis.speak(f);
}
function porVoz(v){voz=v;guardar("voz",v);$("voz").setAttribute("aria-pressed",v);if(v)dizer("Voz ligada",["ligada"],true);else calar()}
$("voz").onclick=()=>porVoz(!voz);
/* Cada manobra é dita no máximo duas vezes: a aproximar e em cima dela */
function anunciar(v,g){
  const a=altura(g.ate,eu.vel);
  if(v.dito?.p!==g.prox)v.dito={p:g.prox,a:v.dito?.texto===g.prox.texto?v.dito.a:0}; // percurso renovado: não repete a mesma manobra
  if(a<=v.dito.a)return;
  v.dito.a=a;
  const fim=g.prox.seta==="chegada";
  if(a===2){if(!fim)dizer(g.prox.texto,manobra(g.prox))}
  else dizer(`Daqui a ${metrosFalados(g.ate)}, ${fim?"chegas ao destino":g.prox.texto[0].toLowerCase()+g.prox.texto.slice(1)}`,[daquiA(g.ate),...manobra(g.prox)]);
}

/* ---------- seguir o percurso ---------- */
let ecra=null;
async function ecraLigado(){try{if(viagem&&!document.hidden)ecra=await navigator.wakeLock?.request("screen")}catch(e){}}
document.addEventListener("visibilitychange",ecraLigado);
$("seguir").onclick=()=>{
  if(!rota||!eu)return;
  viagem={em:null,rumo:0,fora:0,novo:Date.now()};
  $("aviso").hidden=true;document.body.classList.add("emviagem");
  $("painel").hidden=$("topo").hidden=true;$("manobra").hidden=$("viagem").hidden=false;
  dizer(`A caminho de ${destino.nome}. ${rota.passos[0].texto}`,["acaminho",...manobra(rota.passos[0])]); // no toque, senão o iPhone não deixa falar
  avancar();velocidade();if(viagem){porCentrar(true);ecraLigado()}
};
function terminar(){
  document.body.classList.remove("emviagem");
  calar();
  viagem=null;ecra?.release().catch(()=>{});ecra=null;
  $("manobra").hidden=$("viagem").hidden=true;$("topo").hidden=false;
  fechar();
}
$("parar").onclick=terminar;
function avancar(){
  const v=viagem, c=colar(rota,eu.p,v.em);
  const fora=c.fora>Math.max(modo==="car"?50:35,eu.prec);
  v.fora=fora?v.fora+1:0;
  v.ponto=fora?null:c.ponto;
  if(!fora){v.em=c.em;v.rumo=c.rumo}else if(eu.rumo!=null)v.rumo=eu.rumo;
  if(v.fora>=3&&!v.aPedir&&Date.now()-v.novo>10000)refazer(v);
  const g=progresso(rota,v.em??c.em);
  if(!fora&&g.faltaDist<25){terminar();aviso("Chegaste ao destino.",7000);dizer("Chegaste ao destino",["chegaste"]);return}
  if(!fora){anunciar(v,g);avisarTransito(v)}
  /* De 3 em 3 minutos volta a pedir o melhor caminho com o trânsito do momento */
  if(rota.transito&&!fora&&!v.aPedir&&Date.now()-v.novo>18e4)refazer(v,true);
  /* a barra da manobra enche desde que ela passou a ser a próxima (no máximo, o último quilómetro) */
  if(v.de!==g.prox){v.de=g.prox;v.deDist=Math.max(60,Math.min(1000,g.ate))}
  $("manobra").style.setProperty("--anda",fora?0:Math.max(0,Math.min(1,1-g.ate/v.deDist)).toFixed(3));
  const ic=fora?["recalcula"]:[g.prox.seta,g.prox.saida];
  if($("mseta").dataset.i!==String(ic)){$("mseta").dataset.i=String(ic);$("mseta").innerHTML=icone(...ic)}
  $("mdist").textContent=fora?"Fora do percurso":metros(g.ate);
  $("mtexto").textContent=fora?(v.aPedir?"A calcular outro caminho…":"Volta à linha azul ou continua"):g.prox.texto;
  $("vtempo").textContent=new Date(Date.now()+g.faltaTempo*1000).toLocaleTimeString("pt-PT",{hour:"2-digit",minute:"2-digit"});
  $("vresto").textContent=`${tempo(g.faltaTempo)}, ${metros(g.faltaDist)}`;
}
/* Diz uma vez cada demora, a menos de 2 km */
function avisarTransito(v){
  if(!def.avisos)return;
  const t=(rota.transito||[]).find(t=>t.em>v.em&&t.em-v.em<2000&&(t.atraso>=60||t.tipo==="ROAD_CLOSURE"));
  if(!t||v.vistos?.some(p=>dist(p,rota.pts[t.de])<500))return;
  (v.vistos??=[]).push(rota.pts[t.de]);
  const a=t.atraso>=60?`, mais ${tempo(t.atraso)}`:"";
  aviso(`${nomeTransito(t)} daqui a ${metros(t.em-v.em)}${a}`,8000);
  dizer(`${nomeTransito(t)} daqui a ${metrosFalados(t.em-v.em)}${a.replace("min","minutos")}`,[{JAM:"transito",ROAD_WORK:"obras",ROAD_CLOSURE:"cortada"}[t.tipo]||"demora",daqui(t.em-v.em),...demora(t.atraso)]);
}
async function refazer(v,calado){
  v.aPedir=true;v.novo=Date.now();
  try{const r=await pedir();if(r&&viagem===v){rota=r;v.em=null;v.fora=0;if(calado&&v.dito)v.dito={...v.dito,texto:v.dito.p.texto};desenhar();avancar();camara()}}
  catch(e){if(viagem===v&&!calado)aviso("Não consegui recalcular. Tento outra vez a seguir.")}
  finally{v.aPedir=false}
}

/* ---------- definições ---------- */
const campos=[...document.querySelectorAll("[data-d]")];
function pintarPaises(){
  $("dpaises").replaceChildren(...[["","Todo o mundo"],...Object.entries(PAISES)].map(([k,n])=>{
    const b=el("button",n);b.setAttribute("aria-pressed",k?def.paises.includes(k):!def.paises.length);
    b.onclick=()=>{def.paises=!k?[]:def.paises.includes(k)?def.paises.filter(x=>x!==k):[...def.paises,k];if(k&&!def.paises.length)def.paises=["PT"];guardar("definicoes",def);pintarPaises()};
    return b}));
}
pintarPaises();
/* Diz quantas portas há nos dados à volta de ti, para se perceber porque não aparecem */
async function contarPortas(){
  const d=$("dportas"), diz=t=>{d.textContent=t};
  if(!eu)return diz("Aparecem ao aproximar");
  if(!emPortugal(eu.p))return diz("Aparecem ao aproximar, onde os houver");
  try{
    const l=[...(await portasPerto(eu.p,900)).filter(q=>!corrigida(q.p)),...minhas].map(q=>dist(eu.p,q.p)), n=l.filter(x=>x<200).length, m=l.reduce((a,b)=>Math.min(a,b),1/0);
    diz(n?`Há ${n===1?"1 porta":n+" portas"} com número a menos de 200 m de ti. Aproxima o mapa para ${n===1?"a":"as"} ver.`:m<900?`Não há números registados a menos de 200 m de ti. O mais perto fica a ${metros(m)}.`:"Não há números registados na zona onde estás.");
  }catch(e){diz("Não consegui carregar os números. Vê se tens rede.")}
}
function encherDef(){
  contarPortas();contarRadares();
  for(const c of campos)c.type==="checkbox"?c.checked=def[c.dataset.d]:c.value=def[c.dataset.d];
  $("dvoz").checked=voz;encherVozes();
  fetch("lista.json").then(r=>r.json()).then(d=>{$("dlista").textContent=`Locais e moradas de ${d.dia.split("-").reverse().join("/")}`}).catch(()=>{});
  for(const b of $("temas").children)b.setAttribute("aria-pressed",b.dataset.t===def.tema);
  for(const k of ["portagens","autoestradas","barcos"])document.querySelector(`[data-d=${k}]`).disabled=!chave;
  $("devitar").hidden=!!chave;$("dtt").textContent=chave?"Ligado":"Desligado";
  for(const k of ["casa","trabalho"]){const d=ler(k,null);$("d"+k).textContent=d?d.morada||"Guardado":"Por definir";document.querySelector(`[data-apaga=${k}]`).disabled=!d}
  $("dminhas").textContent=minhas.length?`${minhas.length} no mapa`:"Nenhuma";document.querySelector("[data-apaga=minhas]").disabled=!minhas.length;
  $("dalertas").textContent=alertas.length?`${alertas.length} no mapa`:"Nenhum";document.querySelector("[data-apaga=alertas]").disabled=!alertas.length;
  const cta=ler("conta",null);$("dcontanome").textContent=cta?`Entraste como ${cta.nome}`:"Tudo igual no telemóvel e no rádio";$("dligar").textContent=cta?"Sair":"Entrar";
  const n=ler("recentes",[]).length;$("drecentes").textContent=n?`${n} ${n===1?"guardada":"guardadas"}`:"Nenhuma";document.querySelector("[data-apaga=recentes]").disabled=!n;
}
/* o teu boneco é o botão do menu */
function retrato(){
  const t=$("retrato");if(def.boneco==="bolinha"||sem3d){t.hidden=true;return}
  abrir3d().then(()=>{if(m3d)try{m3d.desenhar3d(t,NOMES[def.boneco]?def.boneco:"carro",corBoneco(),215,58,false);t.hidden=false}catch(e){sem3d=true;t.hidden=true}});
}
retrato();
function encherBonecos(){
  $("bonecos").replaceChildren(...Object.entries(NOMES).map(([k,n])=>{
    const b=el("button");b.dataset.boneco=k;b.setAttribute("aria-pressed",def.boneco===k);
    if(k==="bolinha"||(sem3d&&k==="seta"))b.innerHTML=BONECOS[k][1](corBoneco());
    else if(!sem3d){const t=el("canvas");t.width=t.height=220;b.append(t)}
    b.append(n);return b}));
  if(!sem3d)abrir3d().then(()=>{if(m3d)try{for(const t of $("bonecos").querySelectorAll("canvas"))m3d.desenhar3d(t,t.parentNode.dataset.boneco,corBoneco(),215,58,false)}catch(e){sem3d=true}});
  $("cores").replaceChildren(...Object.entries(CORES).map(([k,[n,c]])=>{const b=el("button"),i=el("i");i.style.background=c;b.append(i);b.dataset.cb=k;b.setAttribute("aria-label",n);b.setAttribute("aria-pressed",def.corBoneco===k);return b}));
}
let mudouRota=false;
$("abredef").onclick=()=>{$("lista").hidden=true;mudouRota=false;encherDef();encherBonecos();$("definicoes").showModal();$("definicoes").scrollTop=0};
$("fdef").onclick=()=>$("definicoes").close();
/* tocar fora também fecha */
$("definicoes").addEventListener("click",e=>{if(e.target!==$("definicoes"))return;const r=e.target.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)e.target.close()});
$("definicoes").onclose=()=>{if(mudouRota&&destino&&!viagem)calcular();mudouRota=false};
$("definicoes").onchange=e=>{
  const c=e.target, k=c.dataset.d;
  if(c===$("dvoz"))return porVoz(c.checked);
  if(!k)return;
  def[k]=c.type==="checkbox"?c.checked:c.value;guardar("definicoes",def);vestir();
  velocidade();
  if(k==="predios"){estilo()}
  if((k==="qualvoz"||k==="ritmo")&&voz){exemplo();encherVozes()}
  if(k==="vista")virarMapa();
  if(k==="portas")estilo();
  if(k==="radares"){radaresNoMapa();if(eu&&def.radares)radares.renovar(eu.p).then(n=>{if(n){radaresNoMapa();contarRadares()}})}
  if(["portagens","autoestradas","barcos"].includes(k))mudouRota=true;
};
$("definicoes").onclick=e=>{
  const t=e.target.dataset.t;
  if(t){def.tema=t;guardar("definicoes",def);vestir();estilo();return encherDef()}
  const b=e.target.closest("[data-boneco],[data-cb]");
  if(b){
    const s=b.dataset.boneco?"[data-boneco="+(def.boneco=b.dataset.boneco)+"]":"[data-cb="+(def.corBoneco=b.dataset.cb)+"]";
    guardar("definicoes",def);encherBonecos();pintarEu();retrato();document.querySelector(s).focus({preventScroll:true});return;
  }
  if(e.target.dataset.fixa)return guardarAqui(e.target.dataset.fixa);
  const k=e.target.dataset.apaga;if(k){guardar(k,k==="recentes"||k==="alertas"||k==="minhas"?[]:null);if(k==="minhas"){minhas=[];pintarPlacas();if(portasFeitas)desenharPortas()}if(k==="alertas"){alertas=[];pintarMarcas()}encherDef()}};
$("ouvir").onclick=()=>{if(voz)exemplo();else{$("dvoz").checked=true;porVoz(true)}};
/* Levar os teus dados para outro aparelho, ou guardá-los antes de instalar outra vez */
const LEVA=["tomtom","verTransito","casa","trabalho","favoritos","minhas","alertas","recentes","definicoes","modo"];
$("dcopiar").onclick=async()=>{
  const o={};for(const k of LEVA){const v=ler(k,null);if(v!=null)o[k]=v}
  const t="RUMO1:"+btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))));
  try{await navigator.clipboard.writeText(t);$("dleva").textContent="Copiado. Cola-o já nas Notas e não o partilhes: leva a tua chave e as tuas moradas."}
  catch(e){prompt("Copia este texto e guarda-o nas Notas:",t)}
};
$("dcolar").onclick=()=>{
  const t=(prompt("Cola aqui o texto que copiaste:")||"").trim();if(!t)return;
  let o;try{if(!t.startsWith("RUMO1:"))throw 0;o=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.slice(6).replace(/\s/g,"")),c=>c.charCodeAt(0))));if(!o||typeof o!=="object")throw 0}
  catch(e){$("dleva").textContent="Esse texto não está completo. Copia-o outra vez.";return}
  if(!confirm("Trocar os dados deste aparelho pelos do texto?"))return;
  for(const k of LEVA)if(k in o)guardar(k,o[k]);
  location.reload();
};
$("dabrir").onclick=()=>{$("definicoes").close();abrirTransito()};

/* ---------- trânsito: chave e botão ---------- */
function abrirTransito(){
  $("tchave").value=chave;$("tver").hidden=!chave;$("tcomo").hidden=!!chave;$("tmapa").checked=verTransito;
  $("testado").textContent="";$("dtransito").showModal();
}
$("transito").onclick=abrirTransito;
$("transito").setAttribute("aria-pressed",!!chave&&verTransito);
$("tfechar").onclick=()=>$("dtransito").close();
$("tmapa").onchange=()=>{verTransito=$("tmapa").checked;guardar("verTransito",verTransito);camadaTransito()};
$("tguardar").onclick=async()=>{
  const diz=(t,erro)=>{$("testado").className=erro?"erro":"";$("testado").textContent=t};
  const k=$("tchave").value.trim(), usar=()=>{guardar("tomtom",chave=k);queixa=0;camadaTransito();verSat();numerosTT();if(destino&&!viagem)calcular()};
  if(!k){usar();$("dtransito").close();return aviso("Trânsito desligado.")}
  diz("A experimentar a chave…");$("tguardar").disabled=true;
  try{
    /* um percurso curto e um quadrado do mapa: são as duas coisas de que a app precisa */
    const q=encodeURIComponent(k), [a,b]=await Promise.all([fetch(`${TT}routing/1/calculateRoute/38.7139,-9.1393:38.7200,-9.1450/json?key=${q}`),fetch(`${TT}maps/orbis/traffic/flow/raster/tile/12/1944/1569?apiVersion=2&key=${q}`)]);
    const mau=[a,b].find(r=>!r.ok);
    if(mau)return diz(semTransito(mau.status)+(mau.status===401||mau.status===403?" Confirma se a copiaste toda.":""),true);
    verTransito=true;guardar("verTransito",true);usar();$("dtransito").close();aviso("Trânsito ligado.");
  }catch(e){diz(navigator.onLine?`O TomTom recusou o pedido. Se limitaste a chave a um domínio, tem de ser ${location.hostname}.`:"Sem rede para experimentar a chave.",true)}
  finally{$("tguardar").disabled=false}
};
setInterval(()=>{if(!document.hidden&&chave&&verTransito)camadaTransito()},18e4);

/* ---------- instalar ---------- */
let pedido=null;
const instalada=matchMedia("(display-mode:standalone)").matches||navigator.standalone===true;
$("instalar").hidden=instalada;
addEventListener("beforeinstallprompt",e=>{e.preventDefault();pedido=e});
addEventListener("appinstalled",()=>{$("instalar").hidden=true;aviso("Instalada. Abre-a pelo ícone Rumo.")});
$("instalar").onclick=async()=>{
  if(pedido){const p=pedido;pedido=null;p.prompt();return}
  const ios=/iPhone|iPad/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  const passos=ios?["Abre esta página no Safari.","Toca em Partilhar (o quadrado com a seta para cima). Se não o vires, está no menu ⋯.","Escolhe “Adicionar ao ecrã principal” e toca em Adicionar."]
    :/Android/.test(navigator.userAgent)?["Abre esta página no Chrome.","Toca no menu ⋮, no canto de cima.","Escolhe “Instalar app” ou “Adicionar ao ecrã principal”."]
    :["Abre esta página no Chrome ou no Edge.","Carrega no ícone de instalar, à direita na barra do endereço."];
  $("setupios").hidden=SO!=="ios";$("setup").hidden=!/Android/.test(navigator.userAgent);$("ipassos").replaceChildren(...passos.map(t=>el("li",t)));$("comoinstalar").showModal();
};

if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});

/* ---------- atualizar ---------- */
/* igual à versão em sw.js: sobem as duas juntas */
const VERSAO="gps-v34", nrVersao=v=>v.replace("gps-v","");
$("dversao").textContent=`Versão ${nrVersao(VERSAO)}`;
async function publicada(){
  const r=await fetch(`sw.js?${Date.now()}`,{cache:"no-store"});if(!r.ok)throw new Error(r.status);
  const v=/VERSION="(gps-v\d+)"/.exec(await r.text())?.[1];if(!v)throw new Error("versao");return v;
}
/* Instala os ficheiros novos todos e só depois recarrega, para não misturar versões */
async function atualizar(){
  const r=await navigator.serviceWorker?.getRegistration();
  if(r){
    await r.update();const n=r.installing||r.waiting;
    if(n&&n.state!=="activated")await new Promise((ok,mal)=>{const t=setTimeout(()=>mal(new Error("tempo")),45000);const ve=()=>{if(n.state==="activated"){clearTimeout(t);ok()}else if(n.state==="redundant"){clearTimeout(t);mal(new Error("falhou"))}};n.addEventListener("statechange",ve);ve()});
  }
  location.reload();
}
async function porAtualizar(b,estado){
  b.disabled=true;estado("A atualizar…");
  try{await atualizar()}catch(e){estado("Não consegui atualizar. Vê se tens rede e tenta outra vez.");b.disabled=false}
}
$("datualizar").onclick=async()=>{
  const b=$("datualizar"), estado=t=>{$("dversao").textContent=t};b.disabled=true;estado("A procurar…");
  try{
    if(await publicada()===VERSAO){estado(`Versão ${nrVersao(VERSAO)}. Já tens a mais recente.`);b.disabled=false;return}
  }catch(e){estado("Não consegui ver se há versão nova. Vê se tens rede.");b.disabled=false;return}
  porAtualizar(b,estado);
};
$("novidade").onclick=()=>porAtualizar($("novidade"),t=>{$("novidade").textContent=t});
let vistoEm=0;
async function haNova(){
  if(document.hidden||Date.now()-vistoEm<6e5)return;
  vistoEm=Date.now();try{$("novidade").hidden=await publicada()===VERSAO}catch(e){vistoEm=0}
}
setTimeout(haNova,3000);document.addEventListener("visibilitychange",haNova);setInterval(haNova,36e5);
