/* Avisos que se podem marcar no mapa: [nome, como se diz, cor, desenho] */
export const TIPOS={
  policia:["Polícia","Polícia","#1b3a8f",'<path d="M24 9.500 35.500 14v9.500q0 9-11.500 15-11.500-6-11.500-15V14Z" fill="#fff"/><path d="m24 16 2.300 4.900 5.300.7-3.900 3.700 1 5.300L24 28l-4.700 2.600 1-5.300-3.900-3.700 5.300-.7Z" fill="#1b3a8f"/>'],
  radar:["Radar","Radar","#1c7ed6",'<rect x="13" y="14" width="22" height="15" rx="3.500" fill="#fff"/><circle cx="24" cy="21.500" r="4.600" fill="#1c7ed6"/><path d="M24 29v7M18.500 36h11" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'],
  perigo:["Perigo","Perigo","#f08c00",'<path d="M24 12 37 34H11Z" fill="#fff" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M24 20v6" stroke="#f08c00" stroke-width="3.500" stroke-linecap="round"/><circle cx="24" cy="31" r="2" fill="#f08c00"/>'],
  buraco:["Buraco","Buraco na estrada","#7a5230",'<ellipse cx="24" cy="26" rx="14" ry="7" fill="#2b1c10" stroke="#fff" stroke-width="3"/><path d="m14 15 4 4M34 15l-4 4M24 12v5" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'],
  lomba:["Lomba","Lomba","#5f3dc4",'<path d="M9 31q15-22 30 0Z" fill="#fff" stroke="#fff" stroke-width="2.500" stroke-linejoin="round"/><path d="m19 28 3-6M26 28l3-6" stroke="#5f3dc4" stroke-width="3" stroke-linecap="round"/>'],
  obras:["Obras","Obras","#e8590c",'<path d="M21 12h6l6 21H15Z" fill="#fff"/><path d="M18.500 23h11M16.800 29h14.400" stroke="#e8590c" stroke-width="3.200"/><path d="M11 35h26" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/>'],
  escola:["Escola","Escola","#2b8a3e",'<path d="M24 12 38 19 24 26 10 19Z" fill="#fff"/><path d="M16 24v6q8 6 16 0v-6M37 20v9" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>']
};
export const sinal=k=>{const [,,c,d]=TIPOS[k]||TIPOS.perigo;return `<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21.500" fill="${c}" stroke="#fff" stroke-width="3"/>${d}</svg>`};
