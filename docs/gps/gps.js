import {dist,rumo,metros,tempo,preparar,prepararTomTom,nomeTransito,colar,progresso,ligacoes,falado,metrosFalados,altura} from "./rota.js";
import {BONECOS,CORES} from "./bonecos.js";
import {icone} from "./icones.js";
import {limiteOSM} from "./limites.js";
/* Serviços abertos, sem chave nem conta: mapa (OpenFreeMap), moradas (Photon) e percursos (OSRM da FOSSGIS) */
const MAPA=escuro=>`https://tiles.openfreemap.org/styles/${escuro?"fiord":"liberty"}`;
const MORADAS="https://photon.komoot.io/api/";
const MORADAS2="https://nominatim.openstreetmap.org/search"; // só quando a primeira falha
const PERCURSO={car:"routed-car/route/v1/driving",foot:"routed-foot/route/v1/foot",bike:"routed-bike/route/v1/bike"};
/* Trânsito (só com a chave de cada um): percurso com instruções na API v1, desenho no mapa na Orbis v2 */
const TT="https://api.tomtom.com/";
const TT_MAPA=(o,escuro)=>`${TT}maps/orbis/traffic/${o}/raster/tile/{z}/{x}/{y}?apiVersion=2&tileSize=512&style=${escuro?"dark":"light"}&key=${encodeURIComponent(chave)}`;
const LISBOA=[-9.14,38.72];

const $=id=>document.getElementById(id);
const ler=(k,d)=>{try{return JSON.parse(localStorage.getItem("gps:"+k))??d}catch(e){return d}};
const guardar=(k,v)=>{try{localStorage.setItem("gps:"+k,JSON.stringify(v))}catch(e){}};
const el=(t,txt,c)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(c)e.className=c;return e};

let chave=ler("tomtom",""), verTransito=ler("verTransito",true);
let eu=null;            // {p:[lon,lat], prec, rumo, vel}
let destino=null;       // {nome, morada, p}
let modo=ler("modo","car");if(!PERCURSO[modo])modo="car";
let rota=null, viagem=null, centrar=true, pediu=0;

/* ---------- avisos ---------- */
let tAviso;
function aviso(t,ms=5000){$("aviso").textContent=t;$("aviso").hidden=false;clearTimeout(tAviso);if(ms)tAviso=setTimeout(()=>$("aviso").hidden=true,ms)}

/* ---------- mapa ---------- */
/* Definições: ficam só neste aparelho. As que faltam usam estas. */
const DEF={tema:"auto",cor:"azul",vista:"3d",predios:true,grande:false,avisos:true,vel:true,limites:true,margem:"0",vozvel:true,limite:"0",portagens:false,autoestradas:false,barcos:false,boneco:"bolinha",corBoneco:"azul"};
let def={...DEF,...ler("definicoes",{})};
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
  r.classList.toggle("grande",def.grande);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m=>{m.removeAttribute("media");m.content=noite()?"#1c1c1e":"#ffffff"});
}
vestir();
const largo=matchMedia("(min-width:640px) and (orientation:landscape)");
const ultimo=ler("onde",null);
let mapa=null;
try{
  mapa=new maplibregl.Map({container:"mapa",center:ultimo||LISBOA,zoom:ultimo?14:6,attributionControl:false,
    locale:{"AttributionControl.ToggleAttribution":"Mostrar créditos do mapa"}});
}catch(e){aviso("Este aparelho não consegue mostrar o mapa. A pesquisa e os botões das outras apps funcionam.",0)}

/* Nomes em português (ou como se escrevem no local), em vez de inglês */
function emPortugues(_,estilo){
  for(const c of estilo.layers)if(c.type==="symbol"&&/name/.test(JSON.stringify(c.layout?.["text-field"]||"")))
    c.layout["text-field"]=["coalesce",["get","name:pt"],["get","name"]];
  return estilo;
}
function estilo(){mapa?.setStyle(MAPA(noite()),{diff:false,transformStyle:emPortugues})}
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
/* Prédios com volume, nos dois mapas; o percurso é desenhado por cima, para nunca ficar tapado */
function predios(){
  if(!mapa?.getLayer("rota-borda"))return;
  for(const id of ["predios","building-3d"])if(mapa.getLayer(id))mapa.removeLayer(id);
  if(mapa.getLayer("building"))mapa.setLayerZoomRange("building",13,24); // a planta, por baixo
  const fonte=mapa.getStyle().layers.find(c=>c["source-layer"]==="building")?.source;
  if(!def.predios||!fonte)return;
  const alt=["coalesce",["get","render_height"],6], n=noite();
  mapa.setLight({anchor:"map",position:[1.4,215,40],color:"#fff",intensity:n?.3:.42});
  mapa.addLayer({id:"predios",type:"fill-extrusion",source:fonte,"source-layer":"building",minzoom:14,filter:["!",["has","hide_3d"]],paint:{
    "fill-extrusion-color":["interpolate",["linear"],alt,0,n?"#39446b":"#f3ece1",25,n?"#465384":"#e3d9cb",70,n?"#5a6bab":"#bccbe0"],
    "fill-extrusion-height":["interpolate",["linear"],["zoom"],14,0,15.2,alt],
    "fill-extrusion-base":["interpolate",["linear"],["zoom"],14,0,15.2,["coalesce",["get","render_min_height"],0]],
    "fill-extrusion-opacity":.9,"fill-extrusion-vertical-gradient":true}},"rota-borda");
}
if(mapa){
  mapa.addControl(new maplibregl.AttributionControl({compact:true,customAttribution:"Percursos: OSRM/FOSSGIS · Moradas: Photon, Nominatim · Trânsito: TomTom"}),"bottom-left");
  estilo();
  mapa.on("style.load",()=>{
    const cs=mapa.getStyle().layers;
    /* por cima de todas as estradas (a ordem muda de estilo para estilo) e por baixo dos nomes que vêm depois */
    const estrada=cs.map(c=>c["source-layer"]).lastIndexOf("transportation"), antes=estrada<0?undefined:cs[estrada+1]?.id, tinta={"line-cap":"round","line-join":"round"};
    mapa.addSource("rota",{type:"geojson",data:geo()});
    mapa.addLayer({id:"rota-borda",type:"line",source:"rota",layout:tinta,paint:{"line-color":"#fff","line-width":11}},antes);
    mapa.addLayer({id:"rota",type:"line",source:"rota",layout:tinta,paint:{"line-color":["match",["get","nivel"],-1,"#1a73e8",1,"#f2a600",2,"#ea6a00",3,"#c5221f",4,"#7a0c0c","#f2a600"],"line-width":7}},antes);
    predios();camadaTransito();
  });
  /* Os créditos aparecem abertos e recolhem-se para o ⓘ */
  setTimeout(()=>{const a=document.querySelector(".maplibregl-ctrl-attrib");a?.classList.remove("maplibregl-compact-show");a?.removeAttribute("open")},6000);
  let falhou=false;
  mapa.on("error",()=>{if(!falhou&&!mapa.isStyleLoaded()){falhou=true;aviso("O mapa não carregou. Vê se tens rede.")}});
  mapa.on("dragstart",()=>porCentrar(false));
  /* Toque demorado: escolher um ponto do mapa como destino */
  let t0;const largar=()=>clearTimeout(t0);
  const escolher=l=>{if(!viagem)abrir({nome:"Ponto no mapa",morada:`${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}`,p:[l.lng,l.lat]},false)};
  mapa.on("touchstart",e=>{largar();if(e.points.length===1)t0=setTimeout(()=>escolher(e.lngLat),600)});
  for(const n of ["touchend","touchcancel","touchmove","move"])mapa.on(n,largar);
  mapa.on("contextmenu",e=>{largar();escolher(e.lngLat)});
}
const pontoEu=mapa&&new maplibregl.Marker({element:el("div",null,"ponto"),rotationAlignment:"map",pitchAlignment:"map"});
function pintarEu(){
  if(!mapa)return;
  /* a bolinha só vira seta em andamento; os outros ficam virados para onde ias */
  const b=def.boneco==="bolinha"&&eu?.rumo!=null?"seta":def.boneco, k=b+def.corBoneco, e=pontoEu.getElement();
  if(e.dataset.k!==k){e.dataset.k=k;e.innerHTML=(BONECOS[b]||BONECOS.bolinha)[1]((CORES[def.corBoneco]||CORES.azul)[1])}
}
const pontoFim=mapa&&new maplibregl.Marker({color:"#d93025"});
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
  document.documentElement.style.setProperty("--baixo",Math.max($("painel").offsetHeight,$("viagem").offsetHeight,$("topo").offsetHeight)+"px");
}
new ResizeObserver(arrumar).observe($("topo"));new ResizeObserver(arrumar).observe($("painel"));new ResizeObserver(arrumar).observe($("viagem"));
addEventListener("resize",arrumar);

function porCentrar(v){centrar=v;$("eu").setAttribute("aria-pressed",v);if(v)camara()}
function camara(){
  if(!mapa||!eu||!centrar)return;
  if(viagem){
    const m=margens(), h=mapa.getContainer().clientHeight;
    mapa.easeTo({center:viagem.ponto||eu.p,bearing:def.vista==="norte"?0:viagem.rumo,zoom:def.vista==="3d"?17:16.5,pitch:def.vista==="3d"?50:0,padding:{...m,top:Math.max(m.top,h*.35)},duration:900,easing:x=>x});
  }else mapa.easeTo({center:eu.p,zoom:Math.max(mapa.getZoom(),def.predios?16:15),bearing:0,pitch:def.predios?50:0,padding:largo.matches?{top:0,bottom:0,left:$("topo").offsetWidth,right:0}:{top:0,bottom:document.body.classList.contains("pesquisa")?0:$("topo").offsetHeight,left:0,right:0},duration:600});
}
$("eu").onclick=()=>{if(!eu){ligarGps();aviso("À procura da tua localização…")}porCentrar(true)};
porCentrar(true);

/* ---------- localização ---------- */
let gps=null, virado=0;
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
    pintarEu();if(anda)virado=c.heading;
    pontoEu.setLngLat(eu.p).setRotation(def.boneco==="bolinha"&&!anda?0:virado).addTo(mapa);
  }
  if(primeira){guardar("onde",eu.p);if(destino&&!rota)calcular()}
  if(viagem)avancar();
  velocidade();
  if(!destino||viagem)camara();
}
ligarGps();

/* ---------- velocidade e limite ---------- */
let passou=false;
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
  $("limite").hidden=!lim;$("limite").textContent=lim||"";$("limite").setAttribute("aria-label",lim?`Limite ${lim}`:"");
  /* a voz avisa uma vez; só volta a avisar depois de abrandar */
  const max=lim&&teu?Math.min(lim,teu):lim||teu;
  if(demais&&!passou){passou=true;if(def.vozvel)dizer(`Atenção, o limite é ${max}`)}
  else if(!max||kmh<=max-2)passou=false;
}

/* ---------- pesquisa ---------- */
let tQ, cQ;
function linha(d){
  const b=el("button",null,"res"), s=el("span");s.append(el("b",d.nome));
  if(d.morada)s.append(el("small",d.morada));
  b.append(s);if(eu)b.append(el("i",metros(dist(eu.p,d.p))));
  b.onclick=()=>abrir(d);return b;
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
async function pesquisar(q,outra=true){
  cQ?.abort();const c=cQ=new AbortController();
  const u=new URL(outra?MORADAS:MORADAS2);u.searchParams.set("q",q);u.searchParams.set("limit","7");
  if(outra)u.searchParams.set("lang","default");
  else{u.searchParams.set("format","geocodejson");u.searchParams.set("addressdetails","1");u.searchParams.set("accept-language","pt")}
  /* Dá prioridade ao que está perto; vai só a zona (cerca de 1 km), não a posição exata */
  const c0=eu?.p||ultimo||LISBOA;
  if(outra){u.searchParams.set("lon",c0[0].toFixed(2));u.searchParams.set("lat",c0[1].toFixed(2))}
  else u.searchParams.set("viewbox",[c0[0]-.5,c0[1]+.5,c0[0]+.5,c0[1]-.5].map(x=>x.toFixed(2)).join());
  try{
    const r=await fetch(u,{signal:c.signal});if(!r.ok)throw new Error(r.status);
    const itens=(await r.json()).features.map(local);
    if(c===cQ&&!c.signal.aborted)mostrar("",itens,itens.length?"":"Nada encontrado. Experimenta juntar a localidade.");
  }catch(e){
    if(c.signal.aborted)return;
    if(outra&&navigator.onLine){clearTimeout(tQ);tQ=setTimeout(()=>pesquisar(q,false),1200);return}
    mostrar("",[],navigator.onLine?"A pesquisa não respondeu. Tenta daqui a pouco.":"Sem rede para pesquisar.")}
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

/* ---------- Casa e Trabalho (ficam só neste aparelho) ---------- */
const FAV={casa:"Casa",trabalho:"Trabalho"};
$("atalhos").onclick=e=>{
  const k=e.target.closest("button")?.dataset.a;if(!k)return;
  const d=ler(k,null);if(d)return abrir({...d,nome:FAV[k]},false);
  aviso(`Pesquisa a morada e toca em “Guardar como ${FAV[k]}”.`);$("q").focus();
};
$("accoes").onclick=e=>{
  const k=e.target.dataset.g;if(!k)return;
  guardar(k,{nome:FAV[k],morada:destino.nome===FAV[k]?destino.morada:[destino.nome,destino.morada].filter(Boolean).join(", "),p:destino.p});
  aviso(`Guardado como ${FAV[k]}.`);
};

/* ---------- destino e percurso ---------- */
function abrir(d,lembrar=true){
  limpar();$("q").blur();destino=d;porCentrar(false);
  if(lembrar)guardar("recentes",[d,...ler("recentes",[]).filter(x=>dist(x.p,d.p)>20)].slice(0,8));
  $("nome").textContent=d.nome;$("morada").textContent=d.morada||"";$("painel").hidden=false;$("painel").scrollTop=0;velocidade();document.body.classList.add("destino");
  if(mapa){pontoFim.setLngLat(d.p).addTo(mapa);mapa.easeTo({center:d.p,zoom:14,padding:margens()})}
  porModo(modo);
}
function fechar(){document.body.classList.remove("destino");destino=null;rota=null;pediu++;$("painel").hidden=true;pontoFim?.remove();desenhar();porCentrar(true);velocidade()}
$("fechar").onclick=fechar;
function porModo(m){
  modo=m;guardar("modo",m);
  for(const b of $("modos").children)b.setAttribute("aria-pressed",b.dataset.m===m);
  $("apps").replaceChildren(...ligacoes(destino.p,m).map(([n,u])=>{const a=el("a",n);a.href=u;a.target="_blank";a.rel="noopener";return a}));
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
function abrirPassos(v){$("passos").hidden=!v;$("verpassos").setAttribute("aria-expanded",v);$("verpassos").textContent=v?"Esconder passos":"Ver passos"}
$("verpassos").onclick=()=>abrirPassos($("passos").hidden);

/* ---------- voz ---------- */
let voz=ler("voz",true);
$("voz").setAttribute("aria-pressed",voz);
function dizer(t){
  if(!voz||!window.speechSynthesis)return;
  const f=new SpeechSynthesisUtterance(falado(t)), v=speechSynthesis.getVoices();
  f.lang="pt-PT";f.voice=v.find(x=>/^pt[-_]PT/i.test(x.lang))||v.find(x=>/^pt/i.test(x.lang))||null;
  speechSynthesis.cancel();speechSynthesis.speak(f);
}
function porVoz(v){voz=v;guardar("voz",v);$("voz").setAttribute("aria-pressed",v);if(v)dizer("Voz ligada");else window.speechSynthesis?.cancel()}
$("voz").onclick=()=>porVoz(!voz);
/* Cada manobra é dita no máximo duas vezes: a aproximar e em cima dela */
function anunciar(v,g){
  const a=altura(g.ate,eu.vel);
  if(v.dito?.p!==g.prox)v.dito={p:g.prox,a:v.dito?.texto===g.prox.texto?v.dito.a:0}; // percurso renovado: não repete a mesma manobra
  if(a<=v.dito.a)return;
  v.dito.a=a;
  const fim=g.prox.seta==="chegada";
  if(a===2){if(!fim)dizer(g.prox.texto)}
  else dizer(`Daqui a ${metrosFalados(g.ate)}, ${fim?"chegas ao destino":g.prox.texto[0].toLowerCase()+g.prox.texto.slice(1)}`);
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
  dizer(`A caminho de ${destino.nome}. ${rota.passos[0].texto}`); // no toque, senão o iPhone não deixa falar
  avancar();velocidade();if(viagem){porCentrar(true);ecraLigado()}
};
function terminar(){
  document.body.classList.remove("emviagem");
  window.speechSynthesis?.cancel();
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
  if(!fora&&g.faltaDist<25){terminar();aviso("Chegaste ao destino.",7000);dizer("Chegaste ao destino");return}
  if(!fora){anunciar(v,g);avisarTransito(v)}
  /* De 3 em 3 minutos volta a pedir o melhor caminho com o trânsito do momento */
  if(rota.transito&&!fora&&!v.aPedir&&Date.now()-v.novo>18e4)refazer(v,true);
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
  dizer(`${nomeTransito(t)} daqui a ${metrosFalados(t.em-v.em)}${a.replace("min","minutos")}`);
}
async function refazer(v,calado){
  v.aPedir=true;v.novo=Date.now();
  try{const r=await pedir();if(r&&viagem===v){rota=r;v.em=null;v.fora=0;if(calado&&v.dito)v.dito={...v.dito,texto:v.dito.p.texto};desenhar();avancar();camara()}}
  catch(e){if(viagem===v&&!calado)aviso("Não consegui recalcular. Tento outra vez a seguir.")}
  finally{v.aPedir=false}
}

/* ---------- definições ---------- */
const campos=[...document.querySelectorAll("[data-d]")];
function encherDef(){
  for(const c of campos)c.type==="checkbox"?c.checked=def[c.dataset.d]:c.value=def[c.dataset.d];
  $("dvoz").checked=voz;
  for(const b of $("temas").children)b.setAttribute("aria-pressed",b.dataset.t===def.tema);
  for(const k of ["portagens","autoestradas","barcos"])document.querySelector(`[data-d=${k}]`).disabled=!chave;
  $("devitar").hidden=!!chave;$("dtt").textContent=chave?"Ligado":"Desligado";
  for(const k of ["casa","trabalho"]){const d=ler(k,null);$("d"+k).textContent=d?d.morada||"Guardado":"Por definir";document.querySelector(`[data-apaga=${k}]`).disabled=!d}
  const n=ler("recentes",[]).length;$("drecentes").textContent=n?`${n} ${n===1?"guardada":"guardadas"}`:"Nenhuma";document.querySelector("[data-apaga=recentes]").disabled=!n;
}
function encherBonecos(){
  const cor=(CORES[def.corBoneco]||CORES.azul)[1];
  $("bonecos").replaceChildren(...Object.entries(BONECOS).map(([k,[n,f]])=>{const b=el("button");b.innerHTML=f(cor);b.append(n);b.dataset.boneco=k;b.setAttribute("aria-pressed",def.boneco===k);return b}));
  $("cores").replaceChildren(...Object.entries(CORES).map(([k,[n,c]])=>{const b=el("button"),i=el("i");i.style.background=c;b.append(i);b.dataset.cb=k;b.setAttribute("aria-label",n);b.setAttribute("aria-pressed",def.corBoneco===k);return b}));
}
let mudouRota=false;
$("abredef").onclick=()=>{$("lista").hidden=true;mudouRota=false;encherDef();encherBonecos();$("definicoes").showModal();$("definicoes").scrollTop=0};
$("fdef").onclick=()=>$("definicoes").close();
$("definicoes").onclose=()=>{if(mudouRota&&destino&&!viagem)calcular();mudouRota=false};
$("definicoes").onchange=e=>{
  const c=e.target, k=c.dataset.d;
  if(c===$("dvoz"))return porVoz(c.checked);
  if(!k)return;
  def[k]=c.type==="checkbox"?c.checked:c.value;guardar("definicoes",def);vestir();
  velocidade();
  if(k==="predios"){predios();if(!viagem)camara()}
  if(["portagens","autoestradas","barcos"].includes(k))mudouRota=true;
};
$("definicoes").onclick=e=>{
  const t=e.target.dataset.t;
  if(t){def.tema=t;guardar("definicoes",def);vestir();estilo();return encherDef()}
  const b=e.target.closest("[data-boneco],[data-cb]");
  if(b){
    const s=b.dataset.boneco?"[data-boneco="+(def.boneco=b.dataset.boneco)+"]":"[data-cb="+(def.corBoneco=b.dataset.cb)+"]";
    guardar("definicoes",def);encherBonecos();pintarEu();document.querySelector(s).focus({preventScroll:true});return;
  }
  const k=e.target.dataset.apaga;if(k){guardar(k,k==="recentes"?[]:null);encherDef()}};
$("ouvir").onclick=()=>{if(voz)dizer("Daqui a 200 metros, vira à direita");else{$("dvoz").checked=true;porVoz(true)}};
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
  const k=$("tchave").value.trim(), usar=()=>{guardar("tomtom",chave=k);queixa=0;camadaTransito();if(destino&&!viagem)calcular()};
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
addEventListener("appinstalled",()=>{$("instalar").hidden=true;aviso("Instalada. Abre-a pelo ícone GPS.")});
$("instalar").onclick=async()=>{
  if(pedido){const p=pedido;pedido=null;p.prompt();return}
  const ios=/iPhone|iPad/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  const passos=ios?["Abre esta página no Safari.","Toca em Partilhar (o quadrado com a seta para cima). Se não o vires, está no menu ⋯.","Escolhe “Adicionar ao ecrã principal” e toca em Adicionar."]
    :/Android/.test(navigator.userAgent)?["Abre esta página no Chrome.","Toca no menu ⋮, no canto de cima.","Escolhe “Instalar app” ou “Adicionar ao ecrã principal”."]
    :["Abre esta página no Chrome ou no Edge.","Carrega no ícone de instalar, à direita na barra do endereço."];
  $("setup").hidden=!/Android/.test(navigator.userAgent);$("ipassos").replaceChildren(...passos.map(t=>el("li",t)));$("comoinstalar").showModal();
};

if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});
