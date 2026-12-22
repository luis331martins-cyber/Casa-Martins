/* Desenhos planos: a bolinha, e a seta que serve de recurso onde não houver 3D. Os outros estão em bonecos3d.js. */
const svg=d=>`<svg viewBox="0 0 48 48" aria-hidden="true">${d}</svg>`;
export const BONECOS={
  bolinha:["Bolinha",c=>svg(`<circle cx="24" cy="24" r="10" fill="${c}" stroke="#fff" stroke-width="3.5"/>`)],
  seta:["Seta",c=>svg(`<path d="M24 5 39 41 24 33 9 41Z" fill="${c}" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/>`)],
};
export const NOMES={carro:"Desportivo",descapotavel:"Descapotável",familiar:"Carro",jipe:"Jipe",carrinha:"Carrinha",taxi:"Táxi",mota:"Mota",foguetao:"Foguetão",gato:"Gato",robo:"Robô",joaninha:"Joaninha",seta:"Seta",bolinha:"Bolinha"};
export const CORES={azul:["Azul","#1a73e8"],vermelho:["Vermelho","#d93025"],amarelo:["Amarelo","#f5b400"],verde:["Verde","#1e9e55"],rosa:["Rosa","#e0529c"],preto:["Preto","#3a4046"],branco:["Cinzento claro","#c9d1d6"]};
