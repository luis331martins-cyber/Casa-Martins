/* Bonecos em 3D, modelados aqui (desenhos próprios). A frente de cada um aponta para -z (norte).
   Um só renderizador fora do ecrã desenha para as telas que forem precisas. */
import * as T from "./lib/three.module.min.js";

const mat=(cor,o={})=>new T.MeshPhysicalMaterial({color:cor,roughness:.5,metalness:0,...o});
const pintura=c=>mat(c,{roughness:.32,metalness:.15,clearcoat:1,clearcoatRoughness:.06});
const vidro=()=>mat("#0d1420",{roughness:.08,metalness:.3,clearcoat:1});
const preto=()=>mat("#15181c",{roughness:.75}), prata=()=>mat("#d5dbe2",{roughness:.25,metalness:.85});
const luz=(c,i=1)=>new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:i,roughness:.3});
const peca=(g,m,x=0,y=0,z=0)=>{const p=new T.Mesh(g,m);p.position.set(x,y,z);return p};
const caixa=(w,h,d,m,x,y,z,r=.05)=>{
  const f=new T.Shape(), a=w/2-r, b=h/2-r;
  f.absarc(a,b,r,0,Math.PI/2);f.absarc(-a,b,r,Math.PI/2,Math.PI);f.absarc(-a,-b,r,Math.PI,1.5*Math.PI);f.absarc(a,-b,r,1.5*Math.PI,2*Math.PI);
  const g=new T.ExtrudeGeometry(f,{depth:Math.max(.01,d-2*r*.6),bevelEnabled:true,bevelSize:r*.5,bevelThickness:r*.6,bevelSegments:3,curveSegments:5});g.center();
  return peca(g,m,x,y,z)};
const bola=(m,x,y,z,sx,sy=sx,sz=sx)=>{const p=peca(new T.SphereGeometry(1,28,20),m,x,y,z);p.scale.set(sx,sy,sz);return p};
const tubo=(m,a,b,r)=>{const A=new T.Vector3(...a),B=new T.Vector3(...b),p=new T.Mesh(new T.CapsuleGeometry(r,A.distanceTo(B),6,14),m);p.position.copy(A).add(B).multiplyScalar(.5);p.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),B.sub(A).normalize());return p};

/* Casco: cortes [z, meia largura, y de baixo, y de cima] ligados numa superfície lisa. n: 2 oval, 6 quase caixa */
function casco(cortes,m,n=3){
  const N=40, M=36, v=[], ix=[], sinal=(x,e)=>Math.sign(x)*Math.abs(x)**e;
  const cs=[0,1,2,3].map(k=>cortes.map(c=>c[k])), L=cortes.length-1;
  const em=(a,t)=>{const i=Math.min(L-1,Math.floor(t)),f=t-i,p=j=>a[Math.max(0,Math.min(L,j))],d0=(p(i+1)-p(i-1))/2,d1=(p(i+2)-p(i))/2,s=f*f,c=s*f;return (2*c-3*s+1)*p(i)+(c-2*s+f)*d0+(3*s-2*c)*p(i+1)+(c-s)*d1};
  for(let i=0;i<=N;i++){const t=i/N*L,[z,w,b,c]=cs.map(a=>em(a,t));
    for(let j=0;j<M;j++){const a=j/M*2*Math.PI;v.push(w*sinal(Math.cos(a),2/n),(b+c)/2+(c-b)/2*sinal(Math.sin(a),2/n),z)}}
  for(let i=0;i<N;i++)for(let j=0;j<M;j++){const a=i*M+j,b=i*M+(j+1)%M;ix.push(a,b,a+M,b,b+M,a+M)}
  for(const [i,vira] of [[0,1],[N,0]]){const o=v.length/3,[z,,b,c]=cs.map(a=>em(a,i/N*L));v.push(0,(b+c)/2,z);
    for(let j=0;j<M;j++){const a=i*M+j,d=i*M+(j+1)%M;vira?ix.push(o,d,a):ix.push(o,a,d)}}
  const g=new T.BufferGeometry();g.setAttribute("position",new T.Float32BufferAttribute(v,3));g.setIndex(ix);g.computeVertexNormals();
  m.side=T.DoubleSide;return new T.Mesh(g,m);
}
function rodas(g,x,zs,r,larg=.28){
  for(const z of zs)for(const s of [-1,1]){
    const p=peca(new T.CylinderGeometry(r,r,larg,30),preto(),s*x,r,z);p.rotation.z=Math.PI/2;g.add(p);
    const j=peca(new T.CylinderGeometry(r*.62,r*.62,larg+.02,24),prata(),s*x,r,z);j.rotation.z=Math.PI/2;g.add(j);
    const c=peca(new T.CylinderGeometry(r*.2,r*.2,larg+.05,12),preto(),s*x,r,z);c.rotation.z=Math.PI/2;g.add(c)}
}
const FEITIOS={
  carro(c){const g=new T.Group(),p=pintura(c);
    g.add(casco([[-2.12,.5,.3,.46],[-1.98,.78,.2,.6],[-1.3,.96,.16,.76],[-.5,.88,.16,.83],[.4,.88,.16,.88],[1.3,1,.18,.98],[1.9,.9,.24,.94],[2.1,.7,.36,.8]],p,2.9));
    for(const [z,s] of [[-1.32,1],[1.3,1.12]])for(const x of [-1,1])g.add(bola(p,x*.76,.5,z,.27*s,.42*s,.6*s));
    g.add(casco([[-1,.34,.72,.76],[-.55,.62,.6,1.04],[.1,.68,.6,1.26],[.7,.64,.6,1.22],[1.3,.5,.7,1.02],[1.65,.36,.8,.92]],vidro(),2.5));
    g.add(casco([[-.22,.5,1.1,1.19],[.1,.55,1.1,1.29],[.7,.52,1.08,1.25],[1.05,.44,1,1.12]],pintura(c),3));
    rodas(g,.88,[-1.32,1.3],.37,.3);
    for(const x of [-1,1]){g.add(bola(luz("#f4fbff",1.4),x*.62,.55,-1.88,.17,.07,.14));g.add(caixa(.5,.1,.08,luz("#ff2018",1.5),x*.48,.76,2.06,.04));g.add(peca(new T.CylinderGeometry(.07,.07,.12,14).rotateX(Math.PI/2),prata(),x*.3,.34,2.06));g.add(tubo(preto(),[x*.6,.92,1.72],[x*.6,1.16,1.86],.035));g.add(bola(p,x*.86,.95,-.42,.15,.09,.1))}
    g.add(caixa(1.62,.07,.34,p,0,1.2,1.9,.03));g.add(caixa(1.1,.16,.06,preto(),0,.42,2.08,.03));
    for(const x of [-.16,.16])g.add(caixa(.1,.02,.62,mat("#fff",{roughness:.4}),x,1.285,.4,.009));
    return g},
  jipe(c){const g=new T.Group(),p=pintura(c),pr=preto();
    g.add(casco([[-1.95,.8,.5,1],[-1.85,.86,.42,1.06],[-.6,.9,.4,1.12],[1.7,.9,.4,1.14],[1.9,.86,.45,1.1]],p,6));
    g.add(casco([[-.85,.74,1,1.1],[-.5,.78,1,1.72],[1.6,.78,1,1.74],[1.82,.76,1,1.66]],vidro(),6));
    g.add(casco([[-.55,.76,1.68,1.8],[-.4,.82,1.66,1.86],[1.65,.82,1.66,1.88],[1.85,.76,1.68,1.8]],p,6));
    for(const x of [-.79,.79])for(const z of [-.42,.45,1.72])g.add(caixa(.07,.66,.12,p,x,1.4,z,.03));
    for(const x of [-.6,.6])g.add(tubo(pr,[x,1.97,-.2],[x,1.97,1.5],.035));for(const z of [-.1,.45,1,1.45])g.add(tubo(pr,[-.6,1.97,z],[.6,1.97,z],.03));
    rodas(g,.9,[-1.25,1.2],.47,.34);
    for(const z of [-1.25,1.2])for(const x of [-1,1])g.add(caixa(.3,.12,1.15,pr,x*.94,.98,z,.05));
    g.add(caixa(1.8,.2,.2,pr,0,.52,-1.98,.06),caixa(1.8,.2,.2,pr,0,.52,1.96,.06));
    const r=peca(new T.CylinderGeometry(.4,.4,.24,30).rotateX(Math.PI/2),pr,0,1.05,2.08),t=peca(new T.CylinderGeometry(.25,.25,.27,24).rotateX(Math.PI/2),prata(),0,1.05,2.08);g.add(r,t);
    for(const x of [-1,1]){g.add(bola(luz("#f6fbff",1.4),x*.58,.86,-1.94,.15,.15,.07));g.add(caixa(.13,.28,.07,luz("#ff2018",1.5),x*.74,.9,1.92,.04));g.add(caixa(.12,.18,.1,pr,x*1,1.28,-.5,.04))}
    return g},
  carrinha(c){const g=new T.Group(),p=pintura(c),pr=preto();
    g.add(casco([[-2.2,.72,.4,.8],[-2.05,.88,.28,1],[-1.45,.93,.26,1.2],[-1,.93,.26,1.86],[-.7,.93,.26,2.02],[2,.93,.28,2.04],[2.2,.88,.34,1.96]],p,5.5));
    const v=caixa(1.5,.74,.05,vidro(),0,1.52,-1.33,.05);v.rotation.x=.62;g.add(v);
    for(const x of [-1,1]){g.add(caixa(.05,.5,.8,vidro(),x*.925,1.48,-.65,.05));g.add(caixa(.66,.52,.05,vidro(),x*.38,1.55,2.19,.05));g.add(bola(luz("#f6fbff",1.4),x*.66,.78,-2.1,.17,.12,.1));g.add(caixa(.12,.5,.06,luz("#ff2018",1.5),x*.8,.98,2.2,.04));g.add(caixa(.13,.26,.12,pr,x*1.04,1.35,-1.15,.04))}
    g.add(caixa(1.8,.18,.16,pr,0,.42,2.2,.05),caixa(.02,1.3,.03,pr,0,1.2,2.215,.008));rodas(g,.86,[-1.4,1.35],.4,.3);return g},
  taxi(c){const g=FEITIOS.familiar("#20242a");const v=pintura("#1f9d76");g.add(casco([[-.3,.56,1.31,1.38],[-.1,.61,1.3,1.46],[.7,.61,1.3,1.46],[.95,.54,1.3,1.38]],v,4));g.add(caixa(.56,.2,.2,luz("#fff4c4",.8),0,1.6,.2,.05));return g},
  familiar(c){const g=new T.Group(),p=pintura(c);
    g.add(casco([[-2.15,.62,.32,.6],[-2,.84,.2,.72],[-1.2,.92,.18,.88],[0,.92,.18,.94],[1.5,.92,.2,.98],[2,.86,.24,.92],[2.12,.7,.36,.82]],p,3.6));
    g.add(casco([[-1,.6,.8,.86],[-.4,.72,.7,1.3],[.3,.74,.7,1.42],[.9,.72,.7,1.36],[1.6,.58,.8,.98]],vidro(),3.2));
    g.add(casco([[-.32,.58,1.26,1.34],[0,.63,1.24,1.44],[.7,.63,1.24,1.43],[1,.56,1.22,1.32]],p,3.4));
    for(const x of [-1,1]){g.add(bola(luz("#f4fbff",1.4),x*.62,.64,-1.98,.2,.09,.12));g.add(caixa(.4,.14,.08,luz("#ff2018",1.5),x*.55,.78,2.06,.04));g.add(bola(p,x*.94,1.02,-.55,.13,.09,.1))}
    rodas(g,.84,[-1.3,1.3],.37,.28);return g},
  mota(c){const g=new T.Group(),p=pintura(c),pr=preto(),fato=mat("#2a3038",{roughness:.8});
    for(const z of [-1.05,1.05]){const r=peca(new T.TorusGeometry(.4,.14,14,32).rotateY(Math.PI/2),pr,0,.52,z),d=peca(new T.CylinderGeometry(.3,.3,.08,24).rotateZ(Math.PI/2),prata(),0,.52,z);g.add(r,d)}
    g.add(casco([[-1.1,.1,.75,.95],[-.8,.26,.6,1.12],[-.2,.32,.4,1.16],[.4,.24,.5,.98],[1.1,.18,.85,1.06],[1.45,.08,1,1.12]],p,2.4));
    g.add(casco([[0,.16,.98,1.06],[.4,.22,.94,1.06],[.95,.18,1,1.1]],pr,3));
    for(const x of [-.13,.13])g.add(tubo(prata(),[x,.52,-1.05],[x*1.3,1.15,-.72],.045));g.add(tubo(pr,[-.52,1.26,-.6],[.52,1.26,-.6],.045));
    g.add(bola(luz("#f6fbff",1.4),0,.92,-1.12,.13));g.add(caixa(.26,.1,.06,luz("#ff2018",1.6),0,1.06,1.46,.03));g.add(tubo(prata(),[.24,.5,.2],[.26,.62,1.2],.075));
    g.add(casco([[-.45,.2,1.45,1.8],[-.2,.36,1.2,1.92],[.2,.36,1.04,1.8],[.5,.28,1.02,1.4]],fato,2.6));
    for(const x of [-1,1]){g.add(tubo(fato,[x*.33,1.68,-.2],[x*.46,1.32,-.55],.09));g.add(bola(pr,x*.46,1.28,-.6,.1));g.add(tubo(fato,[x*.24,1.12,.3],[x*.36,.95,-.2],.13));g.add(tubo(fato,[x*.36,.95,-.2],[x*.32,.5,.2],.1))}
    g.add(bola(p,0,2.08,-.3,.33,.34,.37));g.add(bola(vidro(),0,2.08,-.42,.28,.17,.29));return g},
  foguetao(c){const g=new T.Group(),b=pintura("#f4f7fb"),p=pintura(c);
    const perfil=(a,b0)=>a.map(([r,z])=>new T.Vector2(r,z)), lathe=(a,m)=>{const l=new T.Mesh(new T.LatheGeometry(perfil(a),40),m);m.side=T.DoubleSide;l.rotation.x=-Math.PI/2;return l};
    const f=new T.Group();f.add(lathe([[0,-1.5],[.5,-1.5],[.62,-1.2],[.72,-.5],[.74,.1],[.68,.75]],b),lathe([[.68,.75],[.58,1.15],[.4,1.6],[.2,1.95],[0,2.15]],p),lathe([[.3,-1.75],[.46,-1.72],[.4,-1.48]],preto()));
    for(const a of [Math.PI/2,Math.PI*7/6,Math.PI*11/6]){const s=new T.Shape();s.moveTo(.55,-.35);s.quadraticCurveTo(1.35,-.75,1.35,-1.85);s.quadraticCurveTo(1,-1.45,.5,-1.45);const e=new T.Mesh(new T.ExtrudeGeometry(s,{depth:.1,bevelSize:.04,bevelThickness:.04,bevelSegments:3}).translate(0,0,-.05),p);const h=new T.Group();e.rotation.x=-Math.PI/2;h.add(e);h.rotation.z=a;f.add(h)}
    const w=peca(new T.TorusGeometry(.27,.07,12,30).rotateX(Math.PI/2),prata(),0,.69,-.35);f.add(w,bola(vidro(),0,.62,-.35,.27,.13,.27));
    const ch=(r,h,m)=>{const x=peca(new T.ConeGeometry(r,h,24).rotateX(Math.PI/2),m,0,0,1.65+h/2);f.add(x)};ch(.36,1.1,luz("#ff8a1c",1.3));ch(.2,.75,luz("#fff0a0",1.6));
    f.position.y=1;f.scale.setScalar(.95);g.add(f);return g},
  joaninha(c){const g=new T.Group(),p=pintura(c),pr=mat("#16191d",{roughness:.35,clearcoat:.8});
    const R=[1.18,1.05,1.32];g.add(bola(p,0,.35,.2,...R));g.add(bola(pr,0,.32,.15,1.1,.6,1.28));
    for(const [x,z] of [[.5,-.35],[.72,.3],[.42,.85],[.0,-.0]])for(const s of x?[-1,1]:[]){const h=1.05*Math.sqrt(Math.max(0,1-(x/R[0])**2-((z)/R[2])**2)),n=new T.Vector3(s*x/R[0]**2,h/R[1]**2,z/R[2]**2).normalize(),q=bola(pr,s*x,.35+h,.2+z,.23,.035,.23);q.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),n);g.add(q)}
    for(let i=0;i<14;i++){const z=-.95+i*.155,h=1.05*Math.sqrt(Math.max(0,1-(z/R[2])**2));g.add(bola(pr,0,.35+h,.2+z,.035,.03,.1))}
    g.add(bola(pr,0,.55,-1.15,.68,.58,.5));
    for(const s of [-1,1]){g.add(bola(mat("#fff",{roughness:.2}),s*.36,.85,-1.38,.21,.23,.17));g.add(bola(pr,s*.37,.9,-1.5,.1,.12,.09));g.add(tubo(pr,[s*.2,1,-1.3],[s*.42,1.5,-1.6],.035));g.add(bola(p,s*.43,1.54,-1.62,.09));for(const z of [-.5,.2,.9])g.add(tubo(pr,[s*.95,.3,z],[s*1.42,.05,z+.1],.07))}
    return g},
  descapotavel(c){const g=new T.Group(),p=pintura(c),pr=preto(),banco=mat("#8c2f2a",{roughness:.7});
    g.add(casco([[-2.05,.6,.3,.55],[-1.9,.86,.2,.72],[-1.2,.98,.16,.86],[-.4,.94,.16,.9],[.6,.94,.16,.92],[1.4,1,.18,1],[1.9,.9,.24,.94],[2.05,.68,.36,.8]],p,3));
    for(const z of [-1.28,1.28])for(const x of [-1,1])g.add(bola(p,x*.76,.56,z,.29,.46,.62));
    g.add(caixa(1.36,.1,1.75,pr,0,.93,.42,.045));
    for(const x of [-.36,.36]){g.add(caixa(.5,.2,.55,banco,x,1.02,.42,.08));const e=caixa(.5,.6,.16,banco,x,1.24,.78,.07);e.rotation.x=.22;g.add(e);g.add(caixa(.28,.18,.12,banco,x,1.6,.87,.05))}
    const v=caixa(1.4,.42,.05,vidro(),0,1.16,-.42,.02);v.rotation.x=.6;g.add(v);
    const w=peca(new T.TorusGeometry(.16,.035,10,24),pr,-.36,1.16,-.1);w.rotation.x=.5;g.add(w);
    for(const x of [-1,1]){g.add(bola(luz("#f4fbff",1.4),x*.62,.68,-1.84,.2,.13,.13));g.add(caixa(.36,.13,.08,luz("#ff2018",1.5),x*.56,.78,1.99,.04));g.add(bola(p,x*1.02,1.08,-.5,.14,.1,.1));g.add(peca(new T.CylinderGeometry(.07,.07,.12,14).rotateX(Math.PI/2),prata(),x*.42,.34,2))}
    g.add(caixa(1,.2,.06,pr,0,.44,-2,.04));rodas(g,.88,[-1.28,1.28],.4,.32);return g},
  /* bichos e companhia: vão num carrinho pequeno, redondo */
  carrinho(c){const g=new T.Group(),p=pintura(c);
    g.add(casco([[-1.75,.55,.3,.62],[-1.6,.86,.2,.86],[-.8,1.04,.16,1],[.8,1.04,.16,1.02],[1.6,.86,.2,.9],[1.75,.55,.32,.68]],p,2.8));
    const a=peca(new T.TorusGeometry(.78,.1,14,36).rotateX(Math.PI/2),prata(),0,1,.05);g.add(a);
    for(const x of [-1,1]){g.add(bola(luz("#f4fbff",1.4),x*.55,.66,-1.56,.2,.2,.14));g.add(bola(luz("#ff2018",1.5),x*.55,.68,1.58,.16,.16,.1))}
    rodas(g,.86,[-1,1],.42,.34);return g},
  gato(c){const g=FEITIOS.carrinho(c),l=mat("#f39a3d",{roughness:.65}),b=mat("#fff3e2",{roughness:.65}),pr=preto(),rosa=mat("#ff8fa3");
    g.add(casco([[-.55,.3,.9,1.3],[-.3,.55,.8,1.7],[.3,.55,.8,1.7],[.6,.3,.9,1.3]],l,2.3));g.add(bola(l,0,2.05,-.12,.78,.66,.66));g.add(bola(b,0,1.86,-.62,.36,.24,.22));g.add(bola(rosa,0,1.98,-.83,.07,.05,.05));
    for(const s of [-1,1]){const o=peca(new T.ConeGeometry(.26,.5,20),l,s*.48,2.68,-.1);o.rotation.z=-s*.28;g.add(o);const i=peca(new T.ConeGeometry(.14,.32,18),rosa,s*.47,2.66,-.24);i.rotation.z=-s*.28;g.add(i);
      g.add(bola(mat("#fff",{roughness:.2}),s*.31,2.18,-.66,.17,.19,.1));g.add(bola(pr,s*.3,2.18,-.75,.09,.12,.05));g.add(tubo(l,[s*.42,1.4,-.35],[s*.5,1.12,-.75],.12))}
    for(const z of [-.05,.2,.42])g.add(bola(mat("#c96a1c"),0,2.05+.66*Math.sqrt(1-((z+.12)/.7)**2)-.015,z,.3,.04,.06));
    g.add(tubo(l,[0,1.15,.7],[.25,1.75,1.05],.1),tubo(l,[.25,1.75,1.05],[.12,2.2,1.12],.1),bola(b,.12,2.26,1.12,.13));return g},
  robo(c){const g=FEITIOS.carrinho("#e9edf2"),p=pintura(c),pr=preto(),br=mat("#f4f6f9",{roughness:.3,clearcoat:1});
    g.add(caixa(1,.8,.75,br,0,1.35,.05,.16));g.add(caixa(1.36,1,.95,p,0,2.2,0,.24));g.add(caixa(1.06,.62,.1,vidro(),0,2.22,-.47,.16));
    for(const s of [-1,1]){g.add(bola(luz("#7df3ff",1.6),s*.25,2.28,-.54,.11,.15,.05));g.add(peca(new T.CylinderGeometry(.2,.2,.16,22).rotateZ(Math.PI/2),prata(),s*.76,2.2,0));g.add(tubo(prata(),[s*.56,1.5,0],[s*.5,1.15,-.65],.09))}
    g.add(caixa(.34,.06,.05,luz("#7df3ff",1.4),0,2.04,-.54,.02));g.add(tubo(prata(),[0,2.7,0],[0,3,0],.035),bola(luz("#ff5b3a",1.4),0,3.05,0,.1));g.add(bola(luz("#ffd43b",1.2),0,1.4,-.36,.11,.11,.05));return g},
  seta(c){const g=new T.Group(),s=new T.Shape();s.moveTo(0,1.75);s.lineTo(1.3,-1.35);s.quadraticCurveTo(1.36,-1.62,1.08,-1.5);s.lineTo(0,-.95);s.lineTo(-1.08,-1.5);s.quadraticCurveTo(-1.36,-1.62,-1.3,-1.35);s.closePath();
    const ex=(m,e,d,y)=>{const x=new T.Mesh(new T.ExtrudeGeometry(s,{depth:d,bevelSize:e,bevelThickness:.12,bevelSegments:6,curveSegments:10}),m);x.rotation.x=-Math.PI/2;x.position.y=y;return x};
    g.add(ex(mat("#fff",{roughness:.35,clearcoat:1}),.28,.12,.15),ex(pintura(c),.06,.2,.35));return g}
};

let R, cena, cam, dono, halo, atual="", feitos=new Map();
function preparar(){
  R=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=1.02;
  /* reflexos: um estúdio simples, com painéis de luz */
  const e=new T.Scene(), painel=(c,i,w,h,x,y,z)=>{const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(c).multiplyScalar(i),side:T.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);e.add(m)};
  e.background=new T.Color("#7d8896");painel("#fff",7,6,4,0,7,2);painel("#fff",4,3,6,-7,4,0);painel("#dcebff",3,3,6,7,4,-2);painel("#fff",2.5,8,2,0,4,8);painel("#2c333c",1,30,30,0,-4,0);
  const pm=new T.PMREMGenerator(R);cena=new T.Scene();cena.environment=pm.fromScene(e,.03).texture;pm.dispose();
  const s=new T.DirectionalLight("#fff",1.7);s.position.set(-3,7,3);cena.add(s);
  cam=new T.PerspectiveCamera(26,1,.1,60);
  /* sombra suave no chão */
  const k=document.createElement("canvas");k.width=k.height=128;const x=k.getContext("2d"),gr=x.createRadialGradient(64,64,8,64,64,64);gr.addColorStop(0,"rgba(0,0,0,.62)");gr.addColorStop(.55,"rgba(0,0,0,.34)");gr.addColorStop(1,"rgba(0,0,0,0)");x.fillStyle=gr;x.fillRect(0,0,128,128);
  const sombra=new T.Mesh(new T.PlaneGeometry(3.5,5.8),new T.MeshBasicMaterial({map:new T.CanvasTexture(k),transparent:true,depthWrite:false}));sombra.rotation.x=-Math.PI/2;sombra.position.y=.01;
  dono=new T.Group();dono.add(sombra);cena.add(dono);
  const chao=(g,cor,o)=>{const m=new T.Mesh(g,new T.MeshBasicMaterial({color:cor,transparent:true,opacity:o,depthWrite:false}));m.rotation.x=-Math.PI/2;halo.add(m)};
  halo=new T.Group();chao(new T.CircleGeometry(2.75,64),"#5b87b0",.26);chao(new T.RingGeometry(2.68,2.8,64),"#ffffff",.65);cena.add(halo);
}
/* Desenha o boneco na tela 2D; graus: para onde aponta em relação ao cimo do ecrã; inclina: a do mapa (0 = de cima) */
export function desenhar3d(tela,tipo,cor,graus,inclina,aureola=true){
  if(!R)preparar();
  halo.visible=aureola;
  const k=tipo+cor;
  if(k!==atual){
    if(!feitos.has(k)){feitos.set(k,FEITIOS[tipo](cor))}
    if(dono.children[1])dono.remove(dono.children[1]);dono.add(feitos.get(k));atual=k;
  }
  const n=tela.width;R.setSize(n,n,false);
  dono.rotation.y=-graus*Math.PI/180;
  const a=(90-Math.min(62,Math.max(inclina,12)))*Math.PI/180, d=12.4;
  cam.position.set(0,.55+Math.sin(a)*d,Math.cos(a)*d);cam.lookAt(0,.55,0);
  R.render(cena,cam);
  const x=tela.getContext("2d");x.clearRect(0,0,n,n);x.drawImage(R.domElement,0,0,n,n);
}
