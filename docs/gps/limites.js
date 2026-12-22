/* Limites de velocidade do OpenStreetMap (Overpass), para quando não há percurso com limites do TomTom.
   Pede as estradas à volta de uma vez e procura nelas a cada posição, para fazer poucos pedidos. */
import {dist,rumo} from "./rota.js";
/* públicos e às vezes cheios: se um falhar, tenta o outro a seguir */
const FONTES=["https://overpass-api.de/api/interpreter","https://overpass.private.coffee/api/interpreter"];
const RAIO=1100, rad=Math.PI/180, MLAT=111195;

/* "50", "PT:urban"… → km/h, ou null se não der para saber */
export function valor(m){
  if(!m)return null;
  const n=/^(\d+)( ?km\/h)?$/.exec(m);if(n)return +n[1]||null;
  const z={urban:50,rural:90,trunk:100,motorway:120,living_street:20}[/^PT:(\w+)$/.exec(m)?.[1]];
  return z||null;
}
/* Estrada onde vais: a mais perto que tenha a mesma direção. Devolve o limite, ou null. */
export function limiteEm(vias,p,dir){
  const kx=Math.cos(p[1]*rad)*MLAT;let m=null;
  for(const v of vias)for(let i=0;i<v.pts.length-1;i++){
    const a=v.pts[i],b=v.pts[i+1],ax=(a[0]-p[0])*kx,ay=(a[1]-p[1])*MLAT,vx=(b[0]-a[0])*kx,vy=(b[1]-a[1])*MLAT,n=vx*vx+vy*vy;
    if(!n)continue;
    const u=Math.max(0,Math.min(1,-(ax*vx+ay*vy)/n)), d=Math.hypot(ax+u*vx,ay+u*vy);
    if(d>25)continue;
    let dif=0, tras=false;
    if(dir!=null){
      dif=Math.abs((rumo(a,b)-dir+540)%360-180);
      if(dif>90){tras=true;dif=180-dif}
      if(dif>35||(tras&&v.sentido===1)||(!tras&&v.sentido===-1))continue;
    }
    const nota=d+dif/3;
    if(!m||nota<m.nota)m={nota,v,tras};
  }
  return m&&(valor(m.tras?m.v.tras:m.v.frente)??valor(m.v.ambos));
}
export function ler(j){
  return j.elements.filter(e=>e.geometry).map(({tags:t,geometry:g})=>({pts:g.map(q=>[q.lon,q.lat]),ambos:t.maxspeed,frente:t["maxspeed:forward"],tras:t["maxspeed:backward"],
    sentido:t.oneway==="-1"?-1:t.oneway==="yes"||t.junction==="roundabout"||t.highway==="motorway"?1:0}));
}

let vias=[], centro=null, aPedir=false, espera=0, qual=0, falhas=0;
export function limiteOSM(p,dir,vel){
  /* em andamento, pede mais para a frente do que para trás */
  const f=dir!=null?Math.min(600,vel*25):0, c=[p[0]+f*Math.sin((dir||0)*rad)/(MLAT*Math.cos(p[1]*rad)),p[1]+f*Math.cos((dir||0)*rad)/MLAT];
  if(!aPedir&&Date.now()>espera&&(!centro||dist(centro,c)>650))pedir(c);
  return centro&&dist(centro,p)<RAIO?limiteEm(vias,p,dir):null;
}
async function pedir(c){
  aPedir=true;
  try{
    const q=`[out:json][timeout:10];way(around:${RAIO},${c[1].toFixed(4)},${c[0].toFixed(4)})[highway~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$"];out tags geom;`;
    const r=await fetch(FONTES[qual],{method:"POST",body:new URLSearchParams({data:q}),signal:AbortSignal.timeout?.(12000)});
    if(!r.ok)throw new Error(r.status);
    vias=ler(await r.json());centro=c;falhas=0;espera=Date.now()+8000;
  }catch(e){qual=(qual+1)%FONTES.length;espera=Date.now()+Math.min(60000,3000*2**falhas++)} // cada vez mais devagar
  finally{aPedir=false}
}
