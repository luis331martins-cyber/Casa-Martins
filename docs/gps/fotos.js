/* Fotografias de um sítio, as tuas e as de fontes abertas, sem chave: Wikimedia Commons e a vista aérea oficial (DGT).
   Cada foto é {url, titulo, autor, link, id?, cima?}. Vai só o sítio escolhido, nunca onde a pessoa está. */
import {dist} from "./rota.js";
import {emPortugal} from "./portas.js";
const simples=t=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const texto=h=>new DOMParser().parseFromString(h||"","text/html").body.textContent.replace(/\s+/g," ").trim();
const seguro=u=>/^https:\/\//.test(u||"")?u:"";
async function pede(u,signal){const r=await fetch(u,{signal:AbortSignal.any?AbortSignal.any([signal,AbortSignal.timeout(8000)]):signal});if(!r.ok)throw new Error(r.status);return r.json()}

export function aerea([lon,lat]){
  if(!emPortugal([lon,lat])||lon<-10)return null;
  const x=lon*111319.490793, y=Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))*6378137, m=75/Math.cos(lat*Math.PI/180);
  return {url:`https://cartografia.dgterritorio.gov.pt/wms/ortos2025?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=Ortos2025-RGB&STYLES=&SRS=EPSG:3857&FORMAT=image/jpeg&WIDTH=720&HEIGHT=480&BBOX=${[x-m,y-m*2/3,x+m,y+m*2/3].map(v=>v.toFixed(1)).join()}`,titulo:"Vista de cima",autor:"DGT, 2025",link:"",cima:true};
}
async function daWikimedia(d,signal){
  const u="https://commons.wikimedia.org/w/api.php?"+new URLSearchParams({action:"query",format:"json",origin:"*",generator:"geosearch",ggscoord:`${d.p[1].toFixed(5)}|${d.p[0].toFixed(5)}`,ggsradius:"250",ggsnamespace:"6",ggslimit:"30",prop:"imageinfo|coordinates",colimit:"max",iiprop:"url|mime|extmetadata",iiextmetadatafilter:"Artist|LicenseShortName|ObjectName",iiurlwidth:"720"});
  const alvo=simples(d.nome).split(/[^a-z0-9]+/).filter(x=>x.length>3);
  return Object.values((await pede(u,signal)).query?.pages||{}).map(p=>{
    const i=p.imageinfo?.[0], c=p.coordinates?.[0];if(!i||i.mime!=="image/jpeg"||!seguro(i.thumburl))return null;
    const nome=p.title.replace(/^[^:]+:/,"").replace(/\.\w+$/,"").replace(/_/g," "), n=simples(nome), iguais=alvo.filter(x=>n.includes(x)).length, longe=c?dist(d.p,[c.lon,c.lat]):250, m=i.extmetadata||{};
    /* sem o nome no título só serve se foi tirada mesmo ali */
    if(!iguais&&longe>60)return null;
    return {url:i.thumburl,titulo:iguais?"":"Mesmo ao lado",autor:[texto(m.Artist?.value).slice(0,40),texto(m.LicenseShortName?.value),"Wikimedia"].filter(Boolean).join(" · "),link:seguro(i.descriptionurl),v:iguais*300-longe};
  }).filter(Boolean).sort((a,b)=>b.v-a.v).slice(0,4);
}
/* ---------- as tuas fotos: ficam só neste aparelho ---------- */
let bd;
const abre=()=>bd||=new Promise((ok,mal)=>{const r=indexedDB.open("rumo-fotos",1);r.onupgradeneeded=()=>r.result.createObjectStore("fotos",{keyPath:"id"});r.onsuccess=()=>ok(r.result);r.onerror=()=>{bd=null;mal(r.error)}});
const faz=async(modo,f)=>{const t=(await abre()).transaction("fotos",modo), q=f(t.objectStore("fotos"));return new Promise((ok,mal)=>{t.oncomplete=()=>ok(q.result);t.onerror=t.onabort=()=>mal(t.error)})};
const minhas=async p=>(await faz("readonly",o=>o.getAll())).filter(f=>dist(f.p,p)<40).sort((a,b)=>b.id-a.id);
export const apagarFoto=id=>faz("readwrite",o=>o.delete(id));
/* reduz a foto; ao redesenhar perde também os dados escondidos (sítio e hora em que foi tirada) */
export async function juntarFoto(p,ficheiro){
  const url=URL.createObjectURL(ficheiro);
  try{
    const i=new Image();i.src=url;await i.decode();
    const k=Math.min(1,1000/Math.max(i.naturalWidth,i.naturalHeight)), c=document.createElement("canvas");c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);
    c.getContext("2d").drawImage(i,0,0,c.width,c.height);
    await faz("readwrite",o=>o.put({id:Date.now(),p,dados:c.toDataURL("image/jpeg",.8)}));
  }finally{URL.revokeObjectURL(url)}
}
/* chama mostra() com a lista à medida que chega: as tuas, as da Wikimedia e, no fim, a vista de cima */
export function fotosDe(d,signal,mostra){
  const a=navigator.onLine?aerea(d.p):null, l={m:[],w:[]}, sai=()=>signal.aborted||mostra([...l.m,...l.w,...a?[a]:[]]);sai();
  return Promise.all([minhas(d.p).then(x=>{l.m=x.map(f=>({url:f.dados,titulo:"A tua foto",autor:new Date(f.id).toLocaleDateString("pt-PT"),link:"",id:f.id}));if(x.length)sai()}).catch(()=>{}),
    navigator.onLine&&d.tipo!=="y"?daWikimedia(d,signal).then(x=>{l.w=x;if(x.length)sai()},()=>{}):0]);
}
