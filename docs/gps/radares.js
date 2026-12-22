/* Radares fixos: primeiro os oficiais (ANSR/SINCRO, radares.json, feito com ferramentas/radares.py; "m" é o comprimento dos troços de
   velocidade média, "s" o sentido controlado) e, a completar, os do OpenStreetMap, que incluem os municipais. Destes, pede-se uma zona grande de uma vez, guarda-se no aparelho e renova-se de semana a semana.
   Só em Portugal e Espanha: noutros países, como França, estes avisos são proibidos. */
import {dist} from "./rota.js";
const FONTES=["https://overpass-api.de/api/interpreter","https://overpass.private.coffee/api/interpreter"];
const LADO=1.5, SEMANA=6048e5;
const ler=()=>{try{const v=JSON.parse(localStorage.getItem("gps:radares"));return v&&Array.isArray(v.l)&&v.c?v:null}catch(e){return null}};
let zona=ler(), aPedir=false, espera=0, falhas=0;
export const permitido=([x,y])=>x>-10&&x<3.4&&y>35.8&&y<(x<-1.8?43.9:x<.7?42.7:42.3)||x>-31.5&&x<-13&&y>27&&y<40;
let oficiais=[], juntos=[];
function juntar(){juntos=[...oficiais,...(zona?zona.l:[]).filter(r=>!oficiais.some(o=>Math.abs(o.p[1]-r.p[1])<.003&&dist(o.p,r.p)<200))]}
juntar();
export const prontos=fetch("radares.json").then(r=>r.ok?r.json():[]).then(l=>{oficiais=l;juntar()}).catch(()=>{});
export const lista=()=>juntos;
export const estado=()=>({oficiais:oficiais.length,outros:juntos.length-oficiais.length,t:zona?.t});
const LADOS={"Norte-Sul":180,"Sul-Norte":0,"Este-Oeste":270,"Oeste-Este":90};
/* o sentido oficial é o da estrada toda, por isso a folga é grande */
export const paraMim=(r,rumo)=>!(r.s in LADOS)||Math.abs((LADOS[r.s]-rumo+540)%360-180)<=110;
export function converter(j){
  const l=[];
  for(const e of j.elements||[]){
    if(e.type!=="node"||typeof e.lat!=="number"||typeof e.lon!=="number")continue;
    const p=[+e.lon.toFixed(6),+e.lat.toFixed(6)], v=/^\d{2,3}$/.exec(e.tags?.maxspeed||"");
    if(!l.some(r=>Math.abs(r.p[1]-p[1])<.0004&&dist(r.p,p)<25))l.push(v?{p,v:+v[0]}:{p});
  }
  return l;
}
/* Chama-se a cada posição; só vai à rede se sair da zona ou se a lista tiver mais de uma semana. Devolve true quando há lista nova. */
export async function renovar(p){
  if(aPedir||Date.now()<espera||!permitido(p)||!navigator.onLine)return false;
  const dentro=zona&&Math.abs(p[0]-zona.c[0])<LADO-.5&&Math.abs(p[1]-zona.c[1])<LADO-.5;
  if(dentro&&Date.now()-zona.t<SEMANA)return false;
  aPedir=true;
  try{
    /* o centro vai arredondado a meio grau (dezenas de km): não diz onde estás */
    const c=p.map(v=>Math.round(v*2)/2), q=`[out:json][timeout:25];node["highway"="speed_camera"](${c[1]-LADO},${c[0]-LADO},${c[1]+LADO},${c[0]+LADO});out;`;
    const r=await fetch(FONTES[falhas%2],{method:"POST",body:new URLSearchParams({data:q}),signal:AbortSignal.timeout?.(30000)});
    if(!r.ok)throw new Error(r.status);
    const j=await r.json();if(!Array.isArray(j.elements)||j.remark)throw new Error("resposta");
    zona={c,t:Date.now(),l:converter(j)};falhas=0;juntar();
    try{localStorage.setItem("gps:radares",JSON.stringify(zona))}catch(e){}
    return true;
  }catch(e){espera=Date.now()+Math.min(6e5,5000*2**falhas++);return false}
  finally{aPedir=false}
}
