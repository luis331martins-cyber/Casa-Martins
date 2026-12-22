/* Conta do Rumo: a mesma nos vários aparelhos. Guarda o que é teu e os avisos de Polícia.
   Usa o projeto Firebase da casa, mas com contas, sessão e dados à parte: cada conta tem um espaço só dela,
   households/RUMO…, com um código que só essa conta conhece. As regras do Firestore já o permitem. */
const SDK="https://www.gstatic.com/firebasejs/12.19.0/firebase-";
export const DURA=36e5; // 1 hora
const aparelho=(()=>{try{let a=localStorage.getItem("gps:aparelho");if(!a)localStorage.setItem("gps:aparelho",a=letras(12));return a}catch(e){return letras(12)}})();
function letras(n){const abc="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";return Array.from(crypto.getRandomValues(new Uint8Array(n)),x=>abc[x%32]).join("")}
let F=null, codigo="", parar=[];

const script=u=>new Promise((ok,mal)=>{const s=document.createElement("script");s.src=u;s.onload=ok;s.onerror=()=>mal(new Error("rede"));document.head.append(s)});
let aCarregar=null;
const carregar=()=>aCarregar||=(async()=>{
  if(!self.FIREBASE_CONFIG)await script("../firebase-config.js");
  const [A,U,D]=await Promise.all(["app","auth","firestore"].map(n=>import(`${SDK}${n}.js`)));
  /* o nome "rumo" separa esta sessão da que a app da casa tenha no mesmo browser */
  const app=A.initializeApp(self.FIREBASE_CONFIG,"rumo"), auth=U.getAuth(app), db=D.getFirestore(app);
  if(self.FIREBASE_EMULATORS){U.connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});D.connectFirestoreEmulator(db,"127.0.0.1",8080)}
  auth.languageCode="pt";await auth.authStateReady();F={U,D,auth,db};
})().catch(e=>{aCarregar=null;throw e});

/* Aceita um e-mail ou só um nome */
const comoEmail=q=>{q=q.trim();return q.includes("@")?q:q.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g,".")+"@rumo-gps.invalid"};
export async function entrar(quem,senha,nova){
  await carregar();
  await F.U[nova?"createUserWithEmailAndPassword":"signInWithEmailAndPassword"](F.auth,comoEmail(quem),senha);
}
export async function recuperar(email){await carregar();await F.U.sendPasswordResetEmail(F.auth,email.trim())}

const sitio=(...c)=>F.D.doc(F.db,"households",codigo,...c);
async function espaco(u){
  const {D,db}=F, eu=D.doc(db,"users",u.uid), s=await D.getDoc(eu);
  codigo=s.exists()&&s.get("code")||"";
  if(codigo&&!codigo.startsWith("RUMO")){await F.U.signOut(F.auth);throw new Error("casa")}
  if(codigo)return;
  codigo="RUMO"+letras(28);
  await D.setDoc(D.doc(db,"households",codigo),{created:D.serverTimestamp(),by:u.uid});
  await D.setDoc(sitio("members",u.uid),{joined:D.serverTimestamp()});
  await D.setDoc(eu,{code:codigo,updated:D.serverTimestamp()});
}
/* Liga-se com a sessão que houver. Devolve {uid,nome}, ou null se for preciso entrar.
   dados(o): o que está guardado na conta, {chave:valor}; avisos(l): a Polícia marcada; cair(): perdeu-se a ligação */
export async function ligar({dados,avisos,cair}){
  await carregar();const {D,auth,db}=F, u=auth.currentUser;
  if(!u)return null;
  await espaco(u);desligar();
  const caiu=()=>{desligar();cair()}, fs=D.collection(db,"households",codigo,"files");
  parar=[
    D.onSnapshot(sitio("files","rumo"),{includeMetadataChanges:true},s=>{
      if(s.metadata.fromCache||s.metadata.hasPendingWrites)return; // só conta o que o servidor confirmou
      const o={};for(const [k,v] of Object.entries(s.data()||{}))if(k.startsWith("d_"))try{o[k.slice(2)]=JSON.parse(v)}catch(e){}
      dados(o);
    },caiu),
    D.onSnapshot(D.query(fs,D.where("file","==","gps")),q=>{
      const agora=Date.now(), l=q.docs.map(d=>d.data());
      for(const a of l)if(!(agora-a.t<2*DURA))D.deleteDoc(sitio("files",a.id)).catch(()=>{}); // arruma os antigos
      avisos(l.filter(a=>Array.isArray(a.p)&&agora-a.t<DURA).map(a=>({...a,meu:a.by===aparelho})));
    },caiu)];
  return {uid:u.uid,nome:u.email.replace(/@rumo-gps\.invalid$/,"")};
}
function desligar(){for(const f of parar)f();parar=[]}
export const ligado=()=>!!parar.length;
export async function sair(){desligar();if(F)await F.U.signOut(F.auth)}
/* Escreve só as chaves que mudaram, para não pisar o que outro aparelho mudou */
export const escrever=o=>F.D.setDoc(sitio("files","rumo"),{id:"rumo",file:"rumo",...Object.fromEntries(Object.entries(o).map(([k,v])=>["d_"+k,JSON.stringify(v)]))},{merge:true});
export function marcar(tipo,p,rumo){
  const id="gps-"+crypto.getRandomValues(new Uint32Array(3)).join("");
  return F.D.setDoc(sitio("files",id),{id,file:"gps",tipo,p:p.map(x=>+x.toFixed(5)),rumo:rumo==null?null:Math.round(rumo),t:Date.now(),by:aparelho});
}
export const apagar=id=>F.D.deleteDoc(sitio("files",id));
