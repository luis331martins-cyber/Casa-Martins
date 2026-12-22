#!/usr/bin/env python3
"""Números das portas de Portugal para o GPS: docs/gps/portas/{x}/{y}.json (quadrados de zoom 13).
Dados: moradas do INE (CC BY 4.0), via OpenAddresses e Overture Maps.
Uso: pip install pyarrow; python3 ferramentas/portas.py 2026-12-16.0 docs/gps/portas [copia.parquet]"""
import collections,concurrent.futures as cf,io,json,math,os,re,sys,urllib.request
import pyarrow as pa,pyarrow.compute as pc,pyarrow.parquet as pq
VERSAO,SAIDA=sys.argv[1:3];COPIA=sys.argv[3] if len(sys.argv)>3 else 'portas.parquet'
B='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/';CAIXA=(-31.5,32.3,-6.1,42.2);Z=13

class Remoto(io.RawIOBase):
    """Ficheiro lido aos bocados, para não descarregar o mundo inteiro."""
    def __init__(s,k,n):s.k,s.n,s.p=k,n,0
    def seekable(s):return True
    def readable(s):return True
    def tell(s):return s.p
    def seek(s,o,w=0):s.p=o if w==0 else s.p+o if w==1 else s.n+o;return s.p
    def read(s,n=-1):
        if n<0:n=s.n-s.p
        if n==0 or s.p>=s.n:return b''
        for t in range(5):
            try:
                d=urllib.request.urlopen(urllib.request.Request(B+s.k,headers={'Range':f'bytes={s.p}-{min(s.p+n,s.n)-1}'}),timeout=60).read();s.p+=len(d);return d
            except OSError:
                if t==4:raise

def grupos(f):
    m=pq.ParquetFile(Remoto(*f)).metadata;c={m.schema.column(i).path:i for i in range(len(m.schema))};o=[]
    for g in range(m.num_row_groups):
        s=lambda n:m.row_group(g).column(c['bbox.'+n]).statistics
        if s('xmax').max>=CAIXA[0] and s('xmin').min<=CAIXA[2] and s('ymax').max>=CAIXA[1] and s('ymin').min<=CAIXA[3]:o.append((f,g))
    return o
def ler(a):
    f,g=a;t=pq.ParquetFile(Remoto(*f)).read_row_group(g,columns=['country','number','street','postcode','address_levels','bbox'])
    t=t.filter(pc.equal(t['country'],'PT'));x=t['bbox'].combine_chunks()
    terra=['/'.join((z or {}).get('value') or '' for z in (y or [])) for y in t['address_levels'].to_pylist()]
    return pa.table({'n':t['number'],'r':t['street'],'cp':t['postcode'],'l':pa.array(terra,pa.string()),'x':x.field('xmin'),'y':x.field('ymin')})
def descarregar():
    x=urllib.request.urlopen(B+f'?list-type=2&prefix=release/{VERSAO}/theme=addresses/',timeout=30).read().decode()
    F=[(k,int(z)) for k,z in re.findall(r'<Key>([^<]+)</Key>.*?<Size>(\d+)</Size>',x)]
    with cf.ThreadPoolExecutor(12) as e:pq.write_table(pa.concat_tables(e.map(ler,sum(e.map(grupos,F),[]))),COPIA)

TIPOS=dict(R='Rua',AV='Avenida',TV='Travessa',PCT='Praceta',ESTR='Estrada',LG='Largo',URB='Urbanização',BR='Bairro',CAM='Caminho',SIT='Sítio',PC='Praça',BC='Beco',QTA='Quinta',CC='Calçada',MTE='Monte',AL='Alameda',CSL='Casal',VR='Vereda',CAN='Canada',LOTEAM='Loteamento',AZ='Azinhaga',IMP='Impasse',ALDT='Aldeamento',VLA='Vila',LAD='Ladeira',PTO='Pátio',RAMP='Rampa',CPO='Campo',VL='Vila',ZN='Zona',HRD='Herdade',QLHA='Quelha',ROT='Rotunda',ESC='Escadas',PQ='Parque',ENT='Entroncamento',JRD='Jardim',TERR='Terreiro',ESCNH='Escadinhas',CCNH='Calçadinha',FTE='Fonte')
MIN={'de','da','do','das','dos','e','a','o','as','os','à','ao','em','no','na'};ABR={'DR':'Dr.','DRA':'Dra.','ENG':'Eng.','PROF':'Prof.','STA':'Santa','STO':'Santo','GEN':'Gen.','CEL':'Cel.','CAP':'Cap.','PE':'Padre','D':'D.','S':'S.','ALM':'Alm.','MAL':'Mal.'}
def bonito(t,tipo=False):
    o=[]
    for i,p in enumerate((t or '').split()):
        if tipo and i==0 and p in TIPOS:o.append(TIPOS[p])
        elif i and p.lower() in MIN:o.append(p.lower())
        elif p in ABR and not(tipo and i==0 and p=='S'):o.append(ABR[p])
        elif re.fullmatch(r'[IVX]{2,}|V|X|EN|EM|IC|IP|ER|CM',p):o.append(p)
        else:o.append('-'.join(q[:1]+q[1:].lower() for q in p.split('-')))
    return ' '.join(o)
def numero(n):
    n=re.sub(r'\s+',' ',(n or '').strip().upper());n=re.sub(r'^N[.ºO°]* ?(?=\d)','',n)
    if m:=re.fullmatch(r'(\d{1,5})[ -]?([A-Z]?)',n):return m[1]+m[2]
    if m:=re.fullmatch(r'(\d{1,5})(?: ?[-/] ?| E | )(\d{1,5})',n):return f'{m[1]}-{m[2]}'
    if m:=re.match(r'(\d{1,5}[A-Z]?)\b',n):return m[1]
    if m:=re.fullmatch(r'(?:LOTE?|LT) ?(\w{1,4})',n):return 'Lt '+m[1]
    return n if re.fullmatch(r'[A-Z]{1,2} ?\d{0,3}',n) and n not in('SN','S N') else ''

def main():
    if not os.path.exists(COPIA):descarregar()
    t=pq.read_table(COPIA,columns=['n','r','cp','l','x','y']).to_pydict()
    # números que faltam nos dados oficiais: "porta" em juntar.json
    for a in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'juntar.json'),encoding='utf-8')):
        if 'porta' in a:
            for k,v in zip(('n','r','cp','l','x','y'),(*a['porta'],a['x'],a['y'])):t[k].append(v)
    # "GONDAR AMT": o código de três letras do concelho não faz parte do nome
    fim=collections.defaultdict(set)
    for l in set(t['l']):
        if m:=re.fullmatch(r'(.+) ([A-Z]{3})',l or ''):fim[m[2]].add(m[1])
    cod={k for k,v in fim.items() if len(v)>=3}-{'BOA','MAR','RIO','SUL','REI','SOL','LUZ','BOM','CÃO','RÉS','VAL','SOR'}
    lugar={l:bonito(re.sub(r' (\w{3})$',lambda m:'' if m[1] in cod else m[0],l or '')) for l in set(t['l'])};rua={r:bonito(r,True) for r in set(t['r'])};num={n:numero(n) for n in set(t['n'])}
    # as casas sem número também contam (""), se não houver outra porta a uns 10 m: na app, ficam com uma bolinha para lhes pôr o número
    ha={(round(x,4),round(y,4)) for n,x,y in zip(t['n'],t['x'],t['y']) if num[n]}
    C=collections.defaultdict(lambda:collections.defaultdict(set));q=2**Z
    for n,r,cp,l,x,y in zip(*(t[k] for k in('n','r','cp','l','x','y'))):
        n=num[n]
        if not n:
            k=(round(x,4),round(y,4))
            if k in ha:continue
            ha.add(k)
        px=(x+180)/360*q;py=(1-math.asinh(math.tan(math.radians(y)))/math.pi)/2*q
        C[int(px),int(py)][rua[r],cp or '',lugar[l]].add((n,int(px%1*4096),int(py%1*4096)))
    tot=pt=maior=0
    for (cx,cy),ruas in C.items():
        saida=[]
        for r,v in sorted(ruas.items()):
            a=[*r];ax=ay=0
            for n,x,y in sorted(v,key=lambda k:(int((re.search(r'\d+',k[0]) or [0])[0]),k)):a+=[int(n) if n.isdigit() else n,x-ax,y-ay];ax,ay=x,y;pt+=1
            saida.append(a)
        d=json.dumps(saida,ensure_ascii=False,separators=(',',':'));os.makedirs(f'{SAIDA}/{cx}',exist_ok=True);open(f'{SAIDA}/{cx}/{cy}.json','w').write(d);tot+=len(d.encode());maior=max(maior,len(d.encode()))
    print(len(C),'quadrados;',pt,'portas;',tot//1000000,'MB; o maior tem',maior//1000,'KB; códigos',len(cod),sorted(cod)[:400])
main()
