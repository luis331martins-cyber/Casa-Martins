/* Aspeto do mapa: parte do estilo "liberty" do OpenFreeMap e pinta-o de novo, limpo, para as estradas e o percurso saltarem à vista */
const CLARO={fundo:"#fafbfa",zona:"#eceff0",verde:"#e2f0dc",agua:"#a8dcf6",est:"#cbd2d9",estB:"#a9b2bb",pri:"#bcc6d1",priB:"#93a0ad",auto:"#a9b7c9",autoB:"#7f8fa5",pe:"#e4e7e9",letra:"#4a535c",halo:"#ffffff",terra:"#4f7f9c",fronteira:"#b9bec4",comboio:"#d3d7da"};
const ESCURO={fundo:"#1b212b",zona:"#222a36",verde:"#1d2f2c",agua:"#17405c",est:"#465162",estB:"#10151d",pri:"#58667c",priB:"#10151d",auto:"#6f82a0",autoB:"#0d1219",pe:"#2c3543",letra:"#dbe3ee",halo:"#171c25",terra:"#8fc1de",fronteira:"#4d5768",comboio:"#38424f"};
const FORA=/^(natural_earth|poi_r20|poi_r7|building-3d|road_area_pattern|landcover_wetland|park_outline)$|hatching/;
/* estradas mais largas do que no original, para se verem bem ao volante */
const largar=(w,k)=>Array.isArray(w)&&w[0]==="interpolate"?w.map((x,i)=>i>3&&i%2===0&&typeof x==="number"?x*k:x):w;
export function vestirMapa(_,estilo,noite){
  const c=noite?ESCURO:CLARO;
  estilo.layers=estilo.layers.filter(l=>!FORA.test(l.id));
  for(const l of estilo.layers){
    const p=l.paint||={}, de=l["source-layer"], id=l.id;
    if(l.type==="background")p["background-color"]=c.fundo;
    else if(l.type==="fill"){
      const cor=de==="water"?c.agua:/wood|grass|park|pitch|track|cemetery/.test(id)?c.verde:/ice|sand/.test(id)?c.fundo:c.zona;
      l.paint={"fill-color":cor};
    }
    else if(l.type==="line"){
      if(de==="waterway")p["line-color"]=c.agua;
      else if(de==="boundary")p["line-color"]=c.fronteira;
      else if(de==="aeroway")p["line-color"]=c.zona;
      else if(/rail/.test(id))p["line-color"]=c.comboio;
      else if(/path/.test(id))p["line-color"]=c.pe;
      else if(de==="transportation"){
        const t=/motorway/.test(id)?"auto":/trunk|primary|secondary/.test(id)?"pri":"est";
        p["line-color"]=c[/casing/.test(id)?t+"B":t];p["line-width"]=largar(p["line-width"],t==="est"?1.15:1.3);
        if(/tunnel/.test(id))p["line-opacity"]=.55;
        l.layout={...l.layout,"line-join":"round"};
      }
    }
    else if(l.type==="symbol"){
      if(/name/.test(JSON.stringify(l.layout?.["text-field"]||"")))l.layout["text-field"]=["coalesce",["get","name:pt"],["get","name"]];
      if(/shield/.test(id))continue;
      Object.assign(p,{"text-color":/^(label|airport)/.test(id)||de==="water_name"||de==="waterway"?c.terra:c.letra,"text-halo-color":c.halo,"text-halo-width":1.6,"text-halo-blur":0});
      if(/highway-name-(minor|major)/.test(id)&&l.layout)l.layout["text-size"]=["interpolate",["linear"],["zoom"],13,12,17,16];
      if(de==="poi")p["icon-opacity"]=noite?.75:.9;
    }
  }
  return estilo;
}
