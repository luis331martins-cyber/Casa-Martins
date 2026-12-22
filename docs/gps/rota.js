/* Contas da rota e frases das manobras (sem ecrã nem rede, para se poderem testar) */
const R=6371008.8, rad=Math.PI/180;
/* Pontos sempre em [lon, lat] */
export function dist(a,b){
  const dy=(b[1]-a[1])*rad, dx=(b[0]-a[0])*rad;
  const h=Math.sin(dy/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin(dx/2)**2;
  return 2*R*Math.asin(Math.min(1,Math.sqrt(h)));
}
export function rumo(a,b){
  const x=(b[0]-a[0])*Math.cos((a[1]+b[1])/2*rad), y=b[1]-a[1];
  return (Math.atan2(x,y)/rad+360)%360;
}
export const metros=m=>m<1000?`${m<100?Math.round(m/5)*5:Math.round(m/10)*10} m`:`${(m/1000).toFixed(m<1e5?1:0).replace(".",",")} km`;
export function tempo(s){
  const m=Math.max(1,Math.round(s/60));
  return m<60?`${m} min`:`${Math.floor(m/60)} h${m%60?` ${m%60} min`:""}`;
}

const LADO={left:"à esquerda",right:"à direita","slight left":"ligeiramente à esquerda","slight right":"ligeiramente à direita","sharp left":"tudo à esquerda","sharp right":"tudo à direita"};
const SETA={left:"vira-esq",right:"vira-dir","slight left":"leve-esq","slight right":"leve-dir","sharp left":"tudo-esq","sharp right":"tudo-dir",uturn:"volta",straight:"frente"};
const para2=(nome,mod)=>mod.includes("left")?nome+"-esq":mod.includes("right")?nome+"-dir":"frente";
const artigo=n=>/^(rua|avenida|travessa|estrada|praça|rotunda|alameda|calçada|via|ponte|circular|auto-?estrada|azinhaga|a\d|n\d|en\d|ic\d|ip\d|er\d|em\d)/i.test(n)?"a ":/^(largo|beco|caminho|viaduto|túnel|pátio|jardim|eixo|bairro|campo)/i.test(n)?"o ":"";
/* Passo do OSRM → {seta, texto} */
export function frase(p){
  const m=p.maneuver, mod=m.modifier||"straight", lado=LADO[mod];
  const nome=p.name&&p.ref&&!p.name.includes(p.ref)?`${p.name} (${p.ref})`:p.name||p.ref||"";
  const rua=nome?artigo(nome)+nome:"", para=rua?` para ${rua}`:"";
  const dir=p.destinations?` (direção ${p.destinations.split(":").pop().trim()})`:"";
  const meia=mod==="uturn";
  let seta=SETA[mod]||"frente", texto;
  switch(m.type){
    case "depart": seta="partida";texto=rua?`Segue por ${nome}`:"Começa o percurso";break;
    case "arrive": seta="chegada";texto=lado?`Chegaste. O destino fica ${mod.includes("left")?"à esquerda":"à direita"}`:"Chegaste ao destino";break;
    case "roundabout": case "rotary": case "exit roundabout": case "exit rotary":
      seta="rotunda";texto=(m.exit?`Na rotunda, sai na ${m.exit}.ª saída`:"Sai da rotunda")+para+dir;break;
    case "merge": seta="entra";texto=`Entra na via${para}${dir}`;break;
    case "on ramp": seta=para2("leve",mod);texto=`Toma o acesso${lado?" "+lado:""}${para}${dir}`;break;
    case "off ramp": seta=para2("sai",mod);texto=`Sai${lado?" "+lado:""}${para}${dir}`;break;
    case "fork": seta=para2("mantem",mod);texto=(lado?`Mantém-te ${mod.includes("left")?"à esquerda":"à direita"}`:"Segue em frente")+para+dir;break;
    default: texto=(meia?"Faz inversão de marcha":lado?`Vira ${lado}`:"Segue em frente")+para+dir;
  }
  return {seta,texto,saida:seta==="rotunda"&&m.exit||0};
}

/* Texto do ecrã → texto para dizer em voz alta */
const ORDEM=["","primeira","segunda","terceira","quarta","quinta","sexta","sétima","oitava"];
export const falado=t=>t.replace(/(\d+)\.ª/g,(x,n)=>ORDEM[n]||n).replace(/\s*\([^)]*\)/g,"");
export const metrosFalados=m=>m<950?`${Math.max(50,Math.round(m/50)*50)} metros`:(k=>`${String(k).replace(".",",")} ${k===1?"quilómetro":"quilómetros"}`)(Math.round(m/500)/2);
/* Quando avisar: 1 = "daqui a…", 2 = é agora, 0 = ainda não. Mais depressa, mais cedo. */
export const altura=(ate,vel)=>ate<Math.max(25,vel*5)?2:ate<Math.max(120,vel*25)?1:0;

/* Resposta do OSRM → rota com as distâncias acumuladas já feitas */
export function preparar(r){
  const pts=r.geometry.coordinates, cum=[0];
  for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+dist(pts[i-1],pts[i]));
  const total=cum[cum.length-1];
  /* as distâncias do OSRM e as nossas diferem um pouco: acerta-se à mesma escala */
  const escala=r.distance?total/r.distance:1;
  let d=0,t=0;const passos=[];
  for(const p of r.legs.flatMap(l=>l.steps)){
    passos.push({...frase(p),em:d,t,dist:p.distance,dur:p.duration});
    d+=p.distance*escala;t+=p.duration;
  }
  return {pts,cum,total,distancia:r.distance,duracao:r.duration,passos};
}
/* Resposta do TomTom → a mesma rota, com as demoras de trânsito e os troços onde estão */
const SETA_TT=[[/^ARRIVE|WAYPOINT/,"chegada"],[/ROUNDABOUT_CROSS/,"rotunda-frente"],[/ROUNDABOUT_RIGHT/,"rotunda-dir"],[/ROUNDABOUT_LEFT/,"rotunda-esq"],[/ROUNDABOUT_BACK/,"rotunda-volta"],[/UTURN/,"volta"],[/FERRY/,"barco"],[/SHARP_LEFT/,"tudo-esq"],[/SHARP_RIGHT/,"tudo-dir"],[/TURN_LEFT/,"vira-esq"],[/TURN_RIGHT/,"vira-dir"],[/KEEP_LEFT/,"mantem-esq"],[/KEEP_RIGHT/,"mantem-dir"],[/BEAR_LEFT/,"leve-esq"],[/BEAR_RIGHT/,"leve-dir"],[/EXIT_LEFT/,"sai-esq"],[/EXIT/,"sai-dir"],[/ENTER_|RAMP/,"entra"],[/DEPART/,"partida"]];
export function prepararTomTom(r){
  const pts=r.legs.flatMap(l=>l.points).map(p=>[p.longitude,p.latitude]), cum=[0];
  for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+dist(pts[i-1],pts[i]));
  const s=r.summary, total=cum[cum.length-1], escala=s.lengthInMeters?total/s.lengthInMeters:1;
  const ins=(r.guidance&&r.guidance.instructions||[]).filter(i=>i.message);
  if(!ins.length)throw new Error("sem instruções");
  const passos=ins.map((i,k)=>{
    const f=ins[k+1]||{routeOffsetInMeters:s.lengthInMeters,travelTimeInSeconds:s.travelTimeInSeconds};
    return {seta:(SETA_TT.find(([e])=>e.test(i.maneuver))||[0,"frente"])[1],saida:i.roundaboutExitNumber||0,texto:i.message.replace(/\.$/,""),em:i.routeOffsetInMeters*escala,t:i.travelTimeInSeconds,
      dist:f.routeOffsetInMeters-i.routeOffsetInMeters,dur:f.travelTimeInSeconds-i.travelTimeInSeconds};
  });
  const transito=(r.sections||[]).filter(x=>x.sectionType==="TRAFFIC").map(x=>({de:x.startPointIndex,ate:x.endPointIndex,em:cum[x.startPointIndex],fim:cum[x.endPointIndex],
    nivel:x.magnitudeOfDelay||0,atraso:x.delayInSeconds||0,tipo:x.simpleCategory}));
  return {pts,cum,total,distancia:s.lengthInMeters,duracao:s.travelTimeInSeconds,passos,transito,atraso:s.trafficDelayInSeconds||0,
    limites:(r.sections||[]).filter(x=>x.sectionType==="SPEED_LIMIT"&&x.maxSpeedLimitInKmh).map(x=>({de:cum[x.startPointIndex],ate:cum[x.endPointIndex],kmh:x.maxSpeedLimitInKmh}))};
}
export const nomeTransito=t=>({JAM:"Trânsito",ROAD_WORK:"Obras",ROAD_CLOSURE:"Estrada cortada"})[t.tipo]||"Demora";

/* Ponto da rota mais perto de p. Procura primeiro perto de onde ia, para não saltar
   para outro troço quando a rota passa duas vezes na mesma rua. */
export function colar(rota,p,antes=null){
  const {pts,cum}=rota, kx=Math.cos(p[1]*rad)*R*rad, ky=R*rad;
  const procura=(de,ate)=>{
    let melhor=null;
    for(let i=0;i<pts.length-1;i++){
      if(cum[i+1]<de||cum[i]>ate)continue;
      const ax=(pts[i][0]-p[0])*kx, ay=(pts[i][1]-p[1])*ky, bx=(pts[i+1][0]-p[0])*kx, by=(pts[i+1][1]-p[1])*ky;
      const vx=bx-ax, vy=by-ay, n=vx*vx+vy*vy;
      const u=n?Math.max(0,Math.min(1,-(ax*vx+ay*vy)/n)):0;
      const fora=Math.hypot(ax+u*vx,ay+u*vy);
      if(!melhor||fora<melhor.fora)melhor={fora,em:cum[i]+u*(cum[i+1]-cum[i]),i,
        ponto:[pts[i][0]+u*(pts[i+1][0]-pts[i][0]),pts[i][1]+u*(pts[i+1][1]-pts[i][1])],rumo:n?rumo(pts[i],pts[i+1]):0};
    }
    return melhor;
  };
  if(antes!=null){const perto=procura(antes-60,antes+1000);if(perto&&perto.fora<40)return perto}
  return procura(-1,Infinity)||{fora:dist(pts[0],p),em:0,i:0,ponto:pts[0],rumo:0};
}
/* Quanto falta e qual é a próxima manobra, estando a "em" metros do início */
export function progresso(rota,em){
  const {passos,total,duracao}=rota;
  let k=passos.findIndex(p=>p.em>em+3);
  if(k<0)k=passos.length-1;
  const prox=passos[k], act=passos[Math.max(0,k-1)];
  const troco=prox.em-act.em, feito=troco>0?Math.max(0,Math.min(1,(em-act.em)/troco)):1;
  return {prox,ate:Math.max(0,prox.em-em),faltaDist:Math.max(0,total-em),faltaTempo:Math.max(0,duracao-act.t-act.dur*feito)};
}
/* Um link partilhado do Waze, do Google Maps ou do Apple Maps, ou coordenadas coladas na pesquisa.
   Dá {p,nome}, {p:null} se é um link sem coordenadas, ou null se é texto normal. O link é lido aqui, não se abre. */
export function sitioDoTexto(t){
  const bom=(lat,lon)=>Math.abs(lat)<=85&&Math.abs(lon)<=180&&(lat||lon)?[+lon,+lat]:null;
  const u=/https?:\/\/\S+/i.exec(t)?.[0];
  if(!u){const m=/^\s*\(?(-?\d{1,2}[.,]\d{3,})\s*[,; ]\s*(-?\d{1,3}[.,]\d{3,})\)?\s*$/.exec(t);if(!m)return null;const p=bom(...m.slice(1).map(x=>+x.replace(",",".")));return p&&{p,nome:""}}
  let d=u;try{d=decodeURIComponent(u)}catch(e){}
  const n="(-?\\d{1,2}\\.\\d+)", o="(-?\\d{1,3}\\.\\d+)", acha=[`!3d${n}!4d${o}`,`[?&](?:ll|q|query|daddr|destination|coordinate|to)=(?:loc:|ll\\.)?${n},\\s*${o}`,`@${n},${o}`].map(r=>new RegExp(r).exec(d)).find(Boolean);
  let p=acha&&bom(+acha[1],+acha[2]);
  const h=/waze\.com\/ul\/h([0-9b-hjkmnp-z]{6,12})(?![0-9a-z])/i.exec(u);
  if(!p&&h){
    let a=[-180,180], b=[-90,90], par=true;
    for(const c of h[1].toLowerCase()){const v="0123456789bcdefghjkmnpqrstuvwxyz".indexOf(c);for(let i=4;i>=0;i--){const x=par?a:b, m=(x[0]+x[1])/2;x[v>>i&1?0:1]=m;par=!par}}
    p=bom((b[0]+b[1])/2,(a[0]+a[1])/2);
    /* fora da Europa é sinal de que o link não era o que parecia */
    if(p&&!(p[0]>-32&&p[0]<40&&p[1]>30&&p[1]<72))p=null;
  }
  const antes=t.slice(0,t.indexOf(u)).replace(/\s+/g," ").replace(/^.*\b(?:até|para|to)\s+/i,"").replace(/[\s:,.\-–]+$/,"").trim(), lugar=/\/maps\/place\/([^/@]+)/.exec(d)?.[1]?.replace(/\+/g," ");
  return {p,nome:lugar&&!/^-?\d/.test(lugar)?lugar.slice(0,60):antes.length<61?antes:""};
}
/* Ligações que abrem as outras apps já com o destino */
/* Endereços que abrem a app instalada e não a página dela. No setup Android vão em https: é ele que escolhe a app. */
export function sistema(){
  const u=navigator.userAgent;
  return window.AndroidVoz?"apk":/iPhone|iPad|iPod/.test(u)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1)?"ios":/Android/.test(u)?"android":"web";
}
const naApp=(s,pacote,esquema,https)=>s==="ios"?esquema:s==="android"?`intent://${https.slice(8)}#Intent;scheme=https;package=${pacote};end`:https;
export function ligacoes([lon,lat],modo,s="web"){
  const ll=`${lat.toFixed(6)},${lon.toFixed(6)}`, m={car:"driving",foot:"walking",bike:"bicycling"}[modo];
  const l=[["Google Maps",naApp(s,"com.google.android.apps.maps",`comgooglemaps://?daddr=${ll}&directionsmode=${m}`,`https://www.google.com/maps/dir/?api=1&destination=${ll}&travelmode=${m}`)]];
  if(modo==="car")l.push(["Waze",naApp(s,"com.waze",`waze://?ll=${ll}&navigate=yes`,`https://waze.com/ul?ll=${ll}&navigate=yes`)]);
  if(modo!=="bike"&&(s==="ios"||s==="web")){const q=`?daddr=${ll}&dirflg=${modo==="car"?"d":"w"}`;l.push(["Apple Maps",s==="ios"?"maps://"+q:"https://maps.apple.com/"+q])}
  return l;
}
export const noWaze=(q,s)=>naApp(s,"com.waze",`waze://?q=${encodeURIComponent(q)}`,`https://waze.com/ul?q=${encodeURIComponent(q)}`);
export const musicas=s=>[["Spotify","#1db954",naApp(s,"com.spotify.music","spotify://","https://open.spotify.com/")],["Apple Music","#fa2d48",naApp(s,"com.apple.android.music","music://","https://music.apple.com/")],["YouTube Music","#e00000",naApp(s,"com.google.android.apps.youtube.music","youtubemusic://","https://music.youtube.com/")]];
