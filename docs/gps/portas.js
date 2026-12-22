/* Números das portas em Portugal: moradas do INE (CC BY 4.0), via OpenAddresses e Overture Maps.
   Estão em portas/{x}/{y}.json, quadrados de zoom 13 feitos por ferramentas/portas.py; só se descarrega a zona à vista.
   Cada rua é [nome, código postal, terra, número, x, y, número, dx, dy, …], com x e y de 0 a 4095 dentro do quadrado.
   O número "" é uma casa que o INE tem sem número. */
const Q=2**13, guardados=new Map();
export const emPortugal=([x,y])=>x>-9.6&&x<-6.1&&y>36.9&&y<42.2||x>-31.4&&x<-24.9&&y>36.8&&y<39.8||x>-17.4&&x<-15.8&&y>30&&y<33.2;
const plano=([lon,lat])=>[(lon+180)/360*Q,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*Q];
const volta=(x,y)=>[x/Q*360-180,Math.atan(Math.sinh(Math.PI*(1-2*y/Q)))*180/Math.PI];
function quadrado(x,y){
  const k=x+"/"+y;let v=guardados.get(k);
  if(v)guardados.delete(k);
  else v=fetch(`portas/${k}.json`).then(r=>{if(r.status===404)return [];if(!r.ok)throw new Error(r.status);return r.json()}).then(ruas=>ruas.map(([rua,cp,terra,...n])=>{
    const portas=[];let a=0,b=0;
    for(let i=0;i<n.length;i+=3)portas.push({n:String(n[i]),p:volta(x+((a+=n[i+1])+.5)/4096,y+((b+=n[i+2])+.5)/4096)});
    return {rua,cp,terra,portas}}));
  guardados.set(k,v);v.catch(()=>guardados.delete(k));
  if(guardados.size>16)guardados.delete(guardados.keys().next().value);
  return v;
}
/* Distância aproximada em metros, boa para perto */
const metros=(a,b)=>Math.hypot((a[0]-b[0])*Math.cos(a[1]*Math.PI/180),a[1]-b[1])*111320;
async function ruasPerto(p,raio){
  if(!emPortugal(p))return [];
  const g=raio/111320, gx=g/Math.cos(p[1]*Math.PI/180), [x0,y0]=plano([p[0]-gx,p[1]+g]), [x1,y1]=plano([p[0]+gx,p[1]-g]), l=[];
  for(let x=Math.floor(x0);x<=x1;x++)for(let y=Math.floor(y0);y<=y1;y++)l.push(quadrado(x,y));
  return (await Promise.all(l)).flat();
}
export async function portasPerto(p,raio){
  return (await ruasPerto(p,raio)).flatMap(r=>r.portas.filter(q=>q.n&&metros(p,q.p)<raio).map(q=>({...q,rua:r.rua,morada:[r.cp,r.terra].filter(Boolean).join(", ")})));
}
/* As casas sem número, com a rua, para se lhes poder pôr um */
export async function semNumero(p,raio){
  return (await ruasPerto(p,raio)).flatMap(r=>r.portas.filter(q=>!q.n&&metros(p,q.p)<raio).map(q=>({p:q.p,rua:r.rua,morada:[r.cp,r.terra].filter(Boolean).join(", ")})));
}
const morada=(r,q)=>({nome:`${r.rua} ${q.n}`.trim(),morada:[r.cp,r.terra].filter(Boolean).join(", "),p:q.p});
/* A porta mais perto de um sítio */
export async function portaEm(p,raio=45){
  let m=null,d=raio;
  for(const r of await ruasPerto(p,raio))for(const q of r.portas){const e=metros(p,q.p);if(e<d){d=e;m=morada(r,q)}}
  return m;
}
const OCAS=new Set("de da do das dos e a o rua r avenida av travessa tv praceta pct praca largo lg estrada bairro urbanizacao alameda beco caminho".split(" "));
const palavras=t=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().split(/[^a-z0-9]+/).filter(x=>x&&!OCAS.has(x));
/* O número escrito na pesquisa, sem o confundir com o código postal nem com "Rua 25 de Abril" */
export function numeroEscrito(q){
  const t=q.replace(/\b\d{4}-\d{3}\b|\b\d{4}(?=\s+[^\s\d,]{3})/g,c=>" ".repeat(c.length)), re=/([\s,]|n\.?[º°o]\s*)(\d{1,5})(\s?[a-z])?(?=$|[\s,])/gi;let m, fim=null;
  while(m=re.exec(t)){
    if(!t.slice(0,m.index).trim()||/^\s+de\s/i.test(t.slice(re.lastIndex))||/^\s[aeo]$/i.test(m[3]||"")&&/^\s+\S/.test(t.slice(re.lastIndex)))continue;
    fim={n:(m[2]+(m[3]||"").trim()).toUpperCase(),de:m.index,ate:re.lastIndex};
  }
  return fim&&{n:fim.n,resto:(q.slice(0,fim.de).replace(/[\s,]*\bn\.?[º°o]?\s*$/i,"")+" "+q.slice(fim.ate)).replace(/\s*,(\s*,)*/g,",").replace(/\s+/g," ").trim()};
}
/* A porta com aquele número na rua com aquele nome, à volta de p */
export async function porta(rua,n,p,raio=2500){
  const w=palavras(rua);if(!w.length)return null;
  const num=parseInt(n);let m=null,melhor=1/0;
  for(const r of await ruasPerto(p,raio)){
    const s=palavras(r.rua);if(!w.every(x=>s.includes(x))&&!s.every(x=>w.includes(x))||!s.length)continue;
    for(const q of r.portas){
      const [a,b]=q.n.split("-").map(x=>parseInt(x)), certo=q.n===n?0:a===num&&!/[A-Z]/.test(n)?1e4:b&&num>a&&num<=b&&(num-a)%2===0?2e4:-1;
      if(certo<0)continue;
      const e=certo+metros(p,q.p);if(e<melhor&&metros(p,q.p)<raio){melhor=e;m=morada(r,q)}
    }
  }
  return m;
}
