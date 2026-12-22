/* Aspeto do mapa: parte do estilo "liberty" do OpenFreeMap e pinta-o de novo, limpo, para as estradas e o percurso saltarem à vista */
const CLARO={fundo:"#f8f3ea",zona:"#f1e9dc",verde:"#d5e8c8",agua:"#9fd8e0",est:"#ffffff",estB:"#dccfbd",pri:"#ffe9b8",priB:"#dfbf83",auto:"#ffc98f",autoB:"#d99a58",pe:"#efe5d6",letra:"#55483a",halo:"#fffaf2",terra:"#3b4a8c",fronteira:"#c9bba7",comboio:"#dfd5c7"};
const ESCURO={fundo:"#10152f",zona:"#151b3a",verde:"#15303a",agua:"#0f4a63",est:"#39447a",estB:"#0a0e22",pri:"#4d5a9c",priB:"#0a0e22",auto:"#7a6fc0",autoB:"#0a0e22",pe:"#232b55",letra:"#dfe5ff",halo:"#0d1229",terra:"#a9b8ff",fronteira:"#4b568a",comboio:"#2d3563"};
const FORA=/^(natural_earth|building-3d|road_area_pattern|landcover_wetland|park_outline)$|hatching/;
/* estradas mais largas do que no original, para se verem bem ao volante */
const largar=(w,k)=>Array.isArray(w)&&w[0]==="interpolate"?w.map((x,i)=>i>3&&i%2===0&&typeof x==="number"?x*k:x):w;
export function vestirMapa(_,estilo,noite,portas=true){
  const c=noite?ESCURO:CLARO;
  estilo.layers=estilo.layers.filter(l=>!FORA.test(l.id)&&(portas||!/^poi_r(7|20)$/.test(l.id)));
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
  /* números das portas, ao perto; ficam atrás dos nomes das ruas, que têm prioridade */
  const fonte=estilo.layers.find(l=>l["source-layer"]==="building")?.source, onde=estilo.layers.findIndex(l=>/^poi_/.test(l.id));
  if(portas&&fonte)estilo.layers.splice(onde<0?estilo.layers.length:onde,0,{id:"portas",type:"symbol",source:fonte,"source-layer":"housenumber",minzoom:16,
    layout:{"text-field":["get","housenumber"],"text-font":["Noto Sans Bold"],"text-size":["interpolate",["linear"],["zoom"],16,11,18,15],"text-padding":3},
    paint:{"text-color":noite?"#ffd98a":"#8a4b12","text-halo-color":c.halo,"text-halo-width":1.6}});
  return estilo;
}
