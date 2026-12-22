/* Locais e ruas de Portugal, em ficheiros nossos (ferramentas/locais.py): Overture Maps e moradas do INE.
   A pesquisa descarrega só as letras escritas; o mapa, só os quadrados à vista. */
import {dist} from "./rota.js";
import {emPortugal} from "./portas.js";
/* tipo: [nome, cor, desenho em 24×24] */
export const LOCAIS={
  r:["Restaurante","#d9480f",'<path d="M7 4v5a2.500 2.500 0 0 0 5 0V4M9.500 4v16M16.500 20v-7M16.500 13c-2-1-2-8 1-9v9Z"/>'],
  c:["Café","#8a5a2b",'<path d="M5 9h11v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4ZM16 10.500h1.500a2 2 0 0 1 0 4H16M8.500 3.500v2M12.500 3.500v2"/>'],
  b:["Bar","#9c36b5",'<path d="M5 5h14l-7 7.500ZM12 12.500V19M8.500 19h7"/>'],
  s:["Supermercado","#6741d9",'<path d="M3 5h2.500l2 9.500h9.500L19 8H6.500"/><circle cx="9" cy="18.500" r="1.200"/><circle cx="16" cy="18.500" r="1.200"/>'],
  l:["Loja","#7048e8",'<path d="M6 8.500h12l1 11H5ZM9 10V7a3 3 0 0 1 6 0v3"/>'],
  h:["Alojamento","#c2255c",'<path d="M4 6v13M4 16h16v3M20 16v-3a3 3 0 0 0-3-3h-6v6"/><circle cx="7.500" cy="11.500" r="1.600"/>'],
  f:["Farmácia","#2b8a3e",'<path d="M10 4.500h4V10h5.500v4H14v5.500h-4V14H4.500v-4H10Z"/>'],
  m:["Saúde","#e03131",'<path d="M12 19.500S4.500 15 4.500 9.500A3.800 3.800 0 0 1 12 8a3.800 3.800 0 0 1 7.500 1.500c0 5.500-7.500 10-7.500 10Z"/>'],
  g:["Combustível","#e8590c",'<path d="M6 20V5h8v15M4.500 20h11M8.500 8.500h3M14 11h2v5a1.500 1.500 0 0 0 3 0V9l-2-2"/>'],
  k:["Carregamento elétrico","#0ca678",'<path d="M13 3.500 6.500 13.500H12l-1 7 6.500-10H12Z"/>'],
  p:["Parque","#1c7ed6",'<path d="M9 19.500v-15h4.500a4.300 4.300 0 0 1 0 8.600H9"/>'],
  o:["Automóvel","#495057",'<path d="M4.500 16.500v-4l2-1L8 7.500h8l1.500 4 2 1v4ZM6.500 16.500V18M17.500 16.500V18M7 12h10"/>'],
  e:["Ensino","#1971c2",'<path d="m3 9.500 9-4.500 9 4.500-9 4.500ZM7 11.500V16c3 2 7 2 10 0v-4.500"/>'],
  d:["Banco","#2f6f4f",'<path d="M4 9.500 12 5l8 4.500ZM6 10v7M10 10v7M14 10v7M18 10v7M4 19h16"/>'],
  t:["Lazer e turismo","#2f9e44",'<path d="m12 4 2.400 5 5.500.700-4 3.800 1 5.500-4.900-2.700L7.100 19l1-5.500-4-3.800L9.600 9Z"/>'],
  v:["Serviço público","#364fc7",'<path d="M5 20V9l7-4 7 4v11ZM10 20v-5h4v5M9 11h.100M15 11h.100"/>'],
  i:["Igreja ou culto","#5f5a8a",'<path d="M12 3v6M9.500 5.500h5M6 20v-7l6-4 6 4v7ZM10.500 20v-4h3v4"/>'],
  q:["Desporto","#087f5b",'<path d="M4 9.500v5M7 7.500v9M17 7.500v9M20 9.500v5M7 12h10"/>'],
  a:["Transportes","#0b7285",'<path d="M6.500 5h11v11h-11ZM6.500 11h11M8.500 19l1.500-3M15.500 19 14 16"/>'],
  y:["Localidade","#3457f0",'<path d="M4 19.500V11l4-3 4 3v8.500M12 19.500V8l4-3.500L20 8v11.500ZM3 19.500h18"/>'],
  z:["Empresa","#5c677d",'<path d="M5 20V5h9v15M14 10h5v10M3.500 20h17M8 8.500h3M8 12h3M8 15.500h3"/>']};
export const icone=(t,lado=32)=>`<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.500" fill="${t?LOCAIS[t][1]:"#8a94b0"}" stroke="#fff" stroke-width="2"/><g transform="translate(5.200 5.200) scale(.9)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${t?LOCAIS[t][2]:'<path d="M9 3 5.500 21M15 3l3.500 18M12 4v3M12 10.500v3M12 17v3"/>'}</g></svg>`;

/* eventos: o nome traz a data, "(até 3/1/2027)", e depois dela deixam de aparecer */
export const acabou=(n,hoje=new Date())=>{const m=/\(até (\d+)\/(\d+)\/(\d{4})\)$/.exec(n);return !!m&&hoje>=new Date(m[3],m[2]-1,+m[1]+1)};
const guardados=new Map();
function ficheiro(u){
  let v=guardados.get(u);
  if(v)guardados.delete(u);
  else{v=fetch(u).then(r=>{if(r.status===404)return null;if(!r.ok)throw new Error(r.status);return r.json()});v.catch(()=>guardados.delete(u))}
  guardados.set(u,v);if(guardados.size>60)guardados.delete(guardados.keys().next().value);
  return v;
}
/* ---------- à volta de um sítio ---------- */
const Q=2**12, plano=([lon,lat])=>[(lon+180)/360*Q,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*Q];
export async function locaisPerto(p,raio){
  if(!emPortugal(p))return [];
  const g=raio/111320, gx=g/Math.cos(p[1]*Math.PI/180), [x0,y0]=plano([p[0]-gx,p[1]+g]), [x1,y1]=plano([p[0]+gx,p[1]-g]), l=[];
  for(let x=Math.floor(x0);x<=x1;x++)for(let y=Math.floor(y0);y<=y1;y++)l.push(ficheiro(`locais/${x}/${y}.json`).then(v=>(v?.l||[]).map(([n,t,a,b,c,l])=>({nome:n,tipo:t,certeza:c,morada:v.t[l],p:[(x+(a+.5)/4096)/Q*360-180,Math.atan(Math.sinh(Math.PI*(1-2*(y+(b+.5)/4096)/Q)))*180/Math.PI]}))));
  return (await Promise.all(l)).flat().filter(d=>!acabou(d.nome)&&Math.abs(d.p[1]-p[1])<=g&&Math.abs(d.p[0]-p[0])<=gx);
}
/* ---------- pesquisa pelo nome ---------- */
const VAZIAS=new Set("de da do das dos e a o as os em no na the of and lda ld sa unipessoal limitada sociedade portugal r rua".split(" "));
const GERAIS=new Set("restaurante cafe bar hotel pastelaria farmacia loja escola clinica centro casa associacao grupo avenida travessa praceta estrada largo urbanizacao bairro caminho sitio praca beco quinta calcada monte alameda casal vereda canada azinhaga impasse vila".split(" "));
const CURTAS={restorante:"restaurante",restaurant:"restaurante",rest:"restaurante",farmaca:"farmacia",farm:"farmacia",hosp:"hospital",av:"avenida",tv:"travessa",trav:"travessa",lg:"largo",pct:"praceta",prct:"praceta",pc:"praca",pca:"praca",estr:"estrada",est:"estrada",urb:"urbanizacao",sta:"santa",sto:"santo",qta:"quinta",cc:"calcada",al:"alameda",doutor:"dr",doutora:"dra",engenheiro:"eng",professor:"prof",general:"gen",dom:"d"};
const simples=t=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const partes=t=>simples(t).replace(/\b(\w)\.(?=\w\b)/g,"$1").split(/[^a-z0-9]+/).filter(Boolean);
/* os resultados de fora só servem se tiverem o que se escreveu */
export const condiz=(q,texto)=>{const n=partes(texto), w=termos(q).filter(t=>!GERAIS.has(t));return w.every(t=>n.some(x=>x.startsWith(t)||parecida(t,x)))};
export const termos=q=>{const w=partes(q).map(x=>CURTAS[x]||x), b=w.filter(x=>!VAZIAS.has(x));return [...new Set(b.length?b:w)]};
async function comLetras(t){
  const lista=await ficheiro("nomes/lista.json");if(!lista)return [];
  let p=t.slice(0,3);if(!(p in lista))return [];
  while(lista[p]&&t.length>p.length){if(!(t.slice(0,p.length+1) in lista))return [];p=t.slice(0,p.length+1)}
  const f=await ficheiro(`nomes/${p}.json`);if(!f)return [];
  return f.l.map(s=>{const [nome,tipo,l,x,y,c]=s.split("|");return {nome,tipo,morada:f.t[l],p:[+x,+y],certeza:+c}}).filter(d=>!acabou(d.nome));
}
/* iguais, ou com uma só letra trocada, a mais ou a menos (cct = ctt) */
export function parecida(a,b){
  if(Math.min(a.length,b.length)<3)return a===b;
  [a,b]=[a,b].map(x=>x.replace(/([a-z])\1/g,"$1"));
  if(a===b)return true;if(Math.abs(a.length-b.length)>1||Math.min(a.length,b.length)<3)return false;
  let i=0;while(i<a.length&&a[i]===b[i])i++;
  if(a.length===b.length)return a.slice(i+1)===b.slice(i+1)||a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2);
  return a.length>b.length?a.slice(i+1)===b.slice(i):a.slice(i)===b.slice(i+1);
}
/* o mesmo dito de outra maneira ou em inglês: conta como igual */
const IGUAL={parque:"park",logistica:"logistic",logistico:"logistic",logisticos:"logistic",logistics:"logistic",industriais:"industrial",aeroport:"aeroporto",airport:"aeroporto",supermercados:"supermercado",farmacias:"farmacia",restaurantes:"restaurante",transporte:"transportes"};
const comum=l=>l.map(x=>IGUAL[x]||x);
/* quanto condiz com o que se escreveu; negativo: não serve. zonas: terras escritas na pesquisa; solto: aceita uma letra errada */
function nota(d,w,perto,rua,zonas,solto){
  w=comum(w);const n=comum(partes(d.nome)), l=comum(partes(d.morada||"")), g=d.tipo?simples(LOCAIS[d.tipo][0]):"", z=d.tipo==="y"?null:zonas.find(z=>dist(z.p,d.p)<9000);let s=0, iguais=0, naTerra=0;
  for(const t of w){
    if(n.includes(t)){s+=GERAIS.has(t)?22:28;iguais++}
    else if(n.some(x=>x.startsWith(t))){s+=15;iguais++}
    else if(l.some(x=>x.startsWith(t))){s+=16;naTerra++}
    else if(comum(z?.w||[]).includes(t)){s+=9;naTerra++}
    else if(GERAIS.has(t)&&d.tipo){const sim=g.startsWith(t.slice(0,5));if(sim)iguais++;s+=sim?18:-16}
    else if(solto&&n.some(x=>parecida(t,x))){s+=9;iguais++}
    else if(solto&&l.some(x=>parecida(t,x))){s+=7;naTerra++}
    else return -1;
  }
  if(!iguais)return -1;
  if(n[0]===w[0]||n.find(x=>!VAZIAS.has(x))===w[0])s+=8;
  if(rua&&!d.tipo)s+=14;
  if(d.tipo==="y"&&w.length===iguais&&n.filter(x=>!VAZIAS.has(x)).length<=w.length)s+=30;
  else if(d.tipo==="y"&&n[0]===w[0]&&iguais===w.length)s+=14;
  s-=2.5*Math.max(0,n.filter(x=>!VAZIAS.has(x)).length-iguais);
  return s+Math.min(9,d.certeza)*.8-13*Math.log10(1+Math.min(dist(perto,d.p),z&&naTerra?dist(z.p,d.p):1/0)/3000)+40;
}
export async function procurar(q,perto,quantos=12){
  const w=termos(q), rua=/^\s*(r|rua)[\s.]/i.test(q);if(!w.length)return [];
  const fortes=w.filter(t=>!GERAIS.has(t)&&!/^\d+$/.test(t)).sort((a,b)=>b.length-a.length), chaves=(fortes.length?fortes:w).slice(0,3);
  const nomes=(await Promise.all(chaves.map(t=>comLetras(t)))).flat();
  /* "ctt valongo": procura também em Valongo, e não só à volta de quem conduz */
  const zonas=w.length<2?[]:nomes.filter(d=>d.tipo==="y").map(d=>({p:d.p,nome:d.nome,c:d.certeza,w:partes(d.nome).filter(x=>!VAZIAS.has(x))})).filter(z=>z.w.length<w.length&&z.w.every(x=>w.includes(x))).sort((a,b)=>b.w.length-a.w.length||b.c-a.c).filter((z,i,l)=>!i||z.w.join()!==l[0].w.join()||dist(z.p,l[0].p)>15000).slice(0,2);
  const l=[...nomes,...(await Promise.all([[perto,9000],...zonas.map(z=>[z.p,9000])].map(([p,r])=>locaisPerto(p,r).catch(()=>[])))).flat()];
  /* por esta ordem: tudo certo; certo mas noutra terra; com uma letra trocada; com letra trocada e noutra terra */
  let r=[];const o=[], z=zonas[0], resto=w.length<2?[]:z?w.filter(t=>!z.w.includes(t)):w.filter(t=>nomes.some(d=>partes(d.nome).some(x=>x.startsWith(t))));
  const certo=t=>GERAIS.has(t)||t.length<5?t:[...GERAIS].find(g=>parecida(t,g))||t;
  for(const solto of [false,true]){
    const v=solto?w.map(certo):w;
    for(const d of l){const s=nota(d,v,perto,rua,zonas,solto);if(s>0)r.push({d,s})}
    if(r.length)break;
    if(resto.some(t=>!GERAIS.has(t))&&(z||resto.length<w.length)){
      for(const d of l){const s=d.tipo==="y"?-1:nota(d,resto,z?.p||perto,rua,[],solto);if(s>0)r.push({d,s})}
      if(r.length){o.aviso=z?`Nada em “${z.nome}”. Os mais próximos de lá:`:"Não encontrei tudo o que escreveste. O mais parecido:";break}
    }
    /* todas as palavras existem, mas não juntas: experimenta tirar uma de cada vez */
    if(!z&&w.length>2&&resto.length===w.length){
      for(const t of w){const v=w.filter(x=>x!==t);if(v.some(x=>!GERAIS.has(x)))for(const d of l){const s=nota(d,v,perto,rua,[],solto);if(s>0)r.push({d,s})}}
      if(r.length){o.aviso="Não encontrei tudo o que escreveste. O mais parecido:";break}
    }
  }
  r.sort((a,b)=>b.s-a.s);
  for(const {d,s} of r){
    const k=simples(d.nome);
    const i=o.findIndex(x=>simples(x.nome)===k&&!!x.tipo===!!d.tipo&&dist(x.p,d.p)<(d.tipo?150:1500));
    if(i<0){if(o.length<quantos)o.push({...d,morada:d.morada||"",nota:s});else break}
    else if(!o[i].morada&&d.morada)o[i].morada=d.morada;
  }
  return o;
}
