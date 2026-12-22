#!/usr/bin/env python3
"""Cria docs/gps/radares.json com os radares fixos oficiais (SINCRO), publicados pela ANSR em https://radaresavista.pt
Uso: radares.py lista.txt mapa.json saida.json
  lista.txt: pdftotext -layout do PDF "Locais de Controlo de Velocidade" (manda nos limites)
  mapa.json: wp-content/themes/ansr-radares/dataTest.json (dá as coordenadas)"""
import json, re, sys
num=lambda t:round(float(t.replace(',','.')),1)
limpa=lambda e:re.sub(r'\W','',e).upper()
pdf=[]
for l in open(sys.argv[1],encoding='utf-8'):
    if 'nstalado' not in l or 'Não instalado' in l:continue
    m=re.search(r'\s((?:A|IC|IP|EN)\d+(?:-\d+)*)\s{2,}(\d+[,.]\d+)\s+(?:([_-]|\d+[,.]\d+)\s+)?(C/D|C|D)\s+([\w-]+)\s+(VI|VM)\s+\d.*?\s(\d{2,3})\s+[Ii]nstalado',l)
    if m:pdf.append(dict(e=m[1],k=num(m[2]),f=num(m[3]) if m[3] and m[3] not in '_-' else None,s=m[5],t=m[6],v=int(m[7]),l=l.split()))
    else:print('linha por ler:',l.strip()[:200])
pontos=[]
for x in json.loads(open(sys.argv[2],encoding='utf-8-sig').read()):
    la,lo=[float(v) for v in re.findall(r'-?\d+\.\d+',x['Coordenada'])]
    pontos.append(dict(e=x['Estrada'],k=num(x['Km Inicial']),s=x['Sentido'],p=[round(lo,6),round(la,6)],v=int(x['Velocidade'])))
saida=[];usados=set()
for r in pdf:
    c=[i for i,p in enumerate(pontos) if i not in usados and limpa(p['e'])==limpa(r['e']) and abs(p['k']-r['k'])<.45]
    c.sort(key=lambda i:(pontos[i]['s']!=r['s'],abs(pontos[i]['k']-r['k'])))
    if not c:print('sem coordenadas:',' '.join(r['l']));continue
    p=pontos[c[0]];usados.add(c[0])
    if p['v']!=r['v']:print('limite mudou',r['e'],r['k'],p['v'],'->',r['v'])
    o=dict(p=p['p'],v=r['v'],e=r['e'])
    if r['s']!='Ambos':o['s']=r['s']
    if r['t']=='VM':o['m']=round(abs(r['f']-r['k'])*1000)
    saida.append(o)
for i,p in enumerate(pontos):
    if i not in usados:print('só no mapa:',p)
json.dump(saida,open(sys.argv[3],'w'),ensure_ascii=False,separators=(',',':'))
print(len(pdf),'no PDF,',len(saida),'com coordenadas')
