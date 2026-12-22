/* Avisos partilhados com a casa (Polícia). Usa a conta e a base de dados da app da casa.
   Ficam em households/{código}/files com file:"gps", que as regras do Firestore já deixam aos membros;
   a app da casa só lê essa coleção por ficheiro, por isso nunca os mostra. */
const SDK="https://www.gstatic.com/firebasejs/12.19.0/firebase-";
export const DURA=36e5; // 1 hora
let F=null, codigo="", uid="", nome="", parar=null;

const script=u=>new Promise((ok,mal)=>{const s=document.createElement("script");s.src=u;s.onload=ok;s.onerror=()=>mal(new Error("rede"));document.head.append(s)});
let aCarregar=null;
const carregar=()=>aCarregar||=(async()=>{
  if(!self.FIREBASE_CONFIG)await script("../firebase-config.js");
  const [A,U,D]=await Promise.all(["app","auth","firestore"].map(n=>import(`${SDK}${n}.js`)));
  const app=A.initializeApp(self.FIREBASE_CONFIG), auth=U.getAuth(app), db=D.getFirestore(app);
  if(self.FIREBASE_EMULATORS){U.connectAuthEmulator(auth,"http://127.0.0.1:9099",{disableWarnings:true});D.connectFirestoreEmulator(db,"127.0.0.1",8080)}
  await auth.authStateReady();F={U,D,auth,db};
})().catch(e=>{aCarregar=null;throw e});

/* Liga-se com a sessão que houver. Devolve o nome, ou null se for preciso entrar. */
export async function ligar(receber,cair){
  await carregar();const {D,auth,db}=F, u=auth.currentUser;
  if(!u||u.isAnonymous)return null;
  const s=await D.getDoc(D.doc(db,"users",u.uid));codigo=s.exists()&&s.get("code")||"";
  if(!codigo)throw new Error("casa");
  uid=u.uid;nome=(u.displayName||s.get("name")||u.email.split("@")[0]).slice(0,30);
  parar?.();
  parar=D.onSnapshot(D.query(D.collection(db,"households",codigo,"files"),D.where("file","==","gps")),q=>{
    const agora=Date.now(), l=q.docs.map(d=>d.data());
    /* arruma os que já passaram há muito */
    for(const a of l)if(!(agora-a.t<2*DURA))D.deleteDoc(D.doc(db,"households",codigo,"files",a.id)).catch(()=>{});
    receber(l.filter(a=>Array.isArray(a.p)&&agora-a.t<DURA).map(a=>({...a,meu:a.by===uid})));
  },()=>{parar=null;cair()});
  return nome;
}
export async function entrar(quem,pin){
  await carregar();
  const u=quem.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g,".");
  await F.U.signInWithEmailAndPassword(F.auth,u.includes("@")?u:u+"@casa-martins.invalid",pin);
}
export const ligado=()=>!!parar;
export async function sair(){parar?.();parar=null;if(F)await F.U.signOut(F.auth)}
export function marcar(tipo,p,rumo){
  const id="gps-"+crypto.getRandomValues(new Uint32Array(3)).join("");
  return F.D.setDoc(F.D.doc(F.db,"households",codigo,"files",id),{id,file:"gps",tipo,p:p.map(x=>+x.toFixed(5)),rumo:rumo==null?null:Math.round(rumo),t:Date.now(),by:uid,nome});
}
export const apagar=id=>F.D.deleteDoc(F.D.doc(F.db,"households",codigo,"files",id));
