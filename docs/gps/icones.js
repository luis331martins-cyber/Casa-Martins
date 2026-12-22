/* Ícones das manobras: linha cheia = por onde vais; linha apagada = as outras estradas */
const ponta=(x,y,g)=>`<path d="M0-7.500 9 6H-9Z" transform="translate(${x} ${y}) rotate(${g})" fill="currentColor" stroke="currentColor" stroke-width="2.500" stroke-linejoin="round"/>`;
const via=d=>`<path d="${d}" fill="none" stroke="currentColor" stroke-width="6.500" stroke-linecap="round" stroke-linejoin="round"/>`;
const outra=d=>`<path d="${d}" fill="none" stroke="currentColor" stroke-opacity=".32" stroke-width="6.500" stroke-linecap="round"/>`;
const DIR={ // desenhados para a direita; os da esquerda são o espelho
  vira:outra("M16 26V6")+via("M16 43V27a9 9 0 0 1 9-9h6")+ponta(36,18,90),
  leve:outra("M17 28V6")+via("M17 43V32L29 17")+ponta(32.5,12.5,39),
  tudo:outra("M15 14V6")+via("M15 43V15L30 28")+ponta(34,31.500,131),
  mantem:outra("M22 31 11 13")+via("M22 43V31L32 16")+ponta(35,11.500,34),
  sai:outra("M15 43V6")+via("M15 43v-7q0-8 7-13l8-6")+ponta(34.500,13.500,53)
};
const espelho=s=>`<g transform="matrix(-1 0 0 1 48 0)">${s}</g>`;
/* rotunda: contorna-se ao contrário dos ponteiros do relógio, a partir de baixo */
const ANEL='<circle cx="24" cy="20" r="11" fill="none" stroke="currentColor" stroke-opacity=".32" stroke-width="5.500"/>';
const grossa=d=>via(d).replace("6.500","5.500"), pq=(x,y,g)=>`<g transform="translate(${x} ${y}) rotate(${g}) scale(.7)">${ponta(0,0,0)}</g>`;
const ROT={
  rotunda:ANEL+grossa("M24 45V31A11 11 0 1 0 14.500 25.500")+pq(11.500,25,205),
  "rotunda-dir":ANEL+grossa("M24 45V31A11 11 0 0 0 35 20h2")+pq(42,20,90),
  "rotunda-frente":ANEL+grossa("M24 45V31A11 11 0 0 0 24 9V8")+pq(24,5,0),
  "rotunda-esq":ANEL+grossa("M24 45V31A11 11 0 1 0 13 20h-2")+pq(6,20,270),
  "rotunda-volta":ANEL+grossa("M27 45V31A11 11 0 1 0 15 27l-2 6")+pq(11.500,38,198)
};
const FIXOS={
  frente:via("M24 43V15")+ponta(24,11,0),
  volta:via("M34 43V20a9.500 9.500 0 0 0-19 0v9")+ponta(15,34,180),
  entra:outra("M35 43q0-11-11-18")+via("M13 43q0-11 11-18V15")+ponta(24,11,0),
  partida:'<path d="M24 5 40 42 24 34 8 42Z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>',
  chegada:'<path d="M24 3a16 16 0 0 0-16 16c0 11 16 26 16 26s16-15 16-26A16 16 0 0 0 24 3Z" fill="currentColor"/><path d="m16.500 19.500 5.500 5.500 10-11" fill="none" stroke="var(--furo,#1c1c1e)" stroke-width="4.500" stroke-linecap="round" stroke-linejoin="round"/>',
  barco:'<path d="M7 28h34l-6 11H13ZM15 28V17h18v11M24 17V8" fill="none" stroke="currentColor" stroke-width="4.500" stroke-linejoin="round" stroke-linecap="round"/>',
  recalcula:via("M38 24a14 14 0 1 1-4.500-10.300")+ponta(37,12,140)
};
/* nome: "vira-dir", "leve-esq", "rotunda"…; saida: número escrito dentro da rotunda */
export function icone(nome,saida){
  const [a,b]=nome.split("-"), d=FIXOS[nome]||ROT[nome]||(DIR[a]?(b==="esq"?espelho(DIR[a]):DIR[a]):FIXOS.frente);
  const n=saida&&ROT[nome]?`<text x="24" y="25" text-anchor="middle" font-size="14" font-weight="800" fill="currentColor">${Number(saida)}</text>`:"";
  return `<svg viewBox="0 0 48 48" aria-hidden="true">${d}${n}</svg>`;
}
