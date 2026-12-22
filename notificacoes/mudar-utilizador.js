/* Mudar o nome de utilizador de uma conta, sem perder nada: a conta é a mesma (mesmo uid, mesmo PIN, mesma casa),
   só muda o nome com que se entra. Corre no GitHub Actions (Actions → Mudar utilizador → Run workflow).
   Os registos do Actions são públicos: este script não escreve o PIN nem o código da casa. */
const {initializeApp, cert} = require("firebase-admin/app");
const {getAuth} = require("firebase-admin/auth");

const SA = process.env.FIREBASE_SERVICE_ACCOUNT;
const key = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, ".");
const DE = key(process.env.ANTIGO), PARA = key(process.env.NOVO);
const ok = (u) => /^[a-z0-9][a-z0-9._-]{1,19}$/.test(u);

(async () => {
  if (!ok(DE) || !ok(PARA)) throw new Error("Nome de utilizador inválido (2 a 20 carateres: letras, números, ponto ou hífen).");
  if (DE === PARA) throw new Error("O nome novo é igual ao antigo.");
  initializeApp(SA ? {credential: cert(JSON.parse(SA))} : undefined);
  const auth = getAuth();
  let u;
  try { u = await auth.getUserByEmail(`${DE}@casa-martins.invalid`); } catch (e) { throw new Error(`Não há nenhuma conta "${DE}".`); }
  try { await auth.getUserByEmail(`${PARA}@casa-martins.invalid`); throw new Error(`Já existe uma conta "${PARA}".`); }
  catch (e) { if (!/user-not-found/.test(e.code || "")) throw e; }
  await auth.updateUser(u.uid, {email: `${PARA}@casa-martins.invalid`});
  console.log(`Utilizador "${DE}" passou a "${PARA}". O PIN e a casa ficam iguais.`);
})().catch((e) => { console.error(e.message); process.exit(1); });
