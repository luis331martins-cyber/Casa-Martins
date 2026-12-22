#!/usr/bin/env python3
"""Atualiza sozinho os locais, as ruas e as portas do Rumo com a versão mais recente do Overture Maps (sai uma por mês).
Corre todas as semanas em .github/workflows/locais.yml; se não houver versão nova, não faz nada.
A lista nova só substitui a antiga se estiver completa. docs/gps/lista.json diz a versão e quantos há de cada.
Uso: pip install pyarrow; python3 ferramentas/atualizar.py docs/gps [--forcar]"""
import concurrent.futures as cf,datetime,glob,io,json,os,re,shutil,subprocess,sys,tempfile,time,urllib.request
import pyarrow as pa,pyarrow.compute as pc,pyarrow.parquet as pq
AQUI=os.path.dirname(os.path.abspath(__file__));B='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/'
# continente, Açores e Madeira
CAIXAS=[(-9.6,36.9,-6.1,42.2),(-31.4,36.8,-24.9,39.8),(-17.4,32.3,-15.8,33.2)]
MINIMO=.9   # menos do que isto da lista anterior: alguma coisa correu mal

def abre(u,**k):
    for t in range(5):
        try:return urllib.request.urlopen(urllib.request.Request(u,**k),timeout=60).read()
        except OSError:
            if t==4:raise
            time.sleep(2**t)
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
        d=abre(B+s.k,headers={'Range':f'bytes={s.p}-{min(s.p+n,s.n)-1}'});s.p+=len(d);return d

def recente():
    v=re.findall(r'<Prefix>release/(\d{4}-\d\d-\d\d\.\d+)/</Prefix>',abre(B+'?list-type=2&prefix=release/&delimiter=/').decode())
    return max(v,key=lambda x:(x[:10],int(x[11:])))
def ficheiros(versao,tema):
    F=[];mais=''
    while True:
        x=abre(B+f'?list-type=2&prefix=release/{versao}/theme={tema}/{mais}').decode()
        F+=[(k,int(z)) for k,z in re.findall(r'<Key>([^<]+\.parquet)</Key>.*?<Size>(\d+)</Size>',x)]
        m=re.search(r'<NextContinuationToken>([^<]+)<',x)
        if not m:break
        mais='&continuation-token='+urllib.request.quote(m[1],safe='')
    if not F:raise SystemExit(f'O tema {tema} não tem ficheiros nesta versão.')
    return F
def grupos(f):
    m=pq.ParquetFile(Remoto(*f)).metadata;c={m.schema.column(i).path:i for i in range(len(m.schema))};o=[]
    for g in range(m.num_row_groups):
        s=lambda n:m.row_group(g).column(c['bbox.'+n]).statistics
        if any(s('xmax').max>=b[0] and s('xmin').min<=b[2] and s('ymax').max>=b[1] and s('ymin').min<=b[3] for b in CAIXAS):o.append((f,m,g))
    return o
def dentro(t):
    x=t['bbox'].combine_chunks();m=None
    for b in CAIXAS:
        k=pc.and_(pc.and_(pc.greater(x.field('xmin'),b[0]),pc.less(x.field('xmax'),b[2])),pc.and_(pc.greater(x.field('ymin'),b[1]),pc.less(x.field('ymax'),b[3])));m=k if m is None else pc.or_(m,k)
    return t.filter(m)
def ler(a,colunas):
    f,m,g=a;p=pq.ParquetFile(Remoto(*f),metadata=m);ha=set(p.schema_arrow.names)
    return p.read_row_group(g,columns=[x for x in colunas if x.split('.')[0] in ha])
def lugares(a):
    o=[]
    for r in dentro(ler(a,['names.primary','categories','basic_category','confidence','addresses','bbox','operating_status'])).to_pylist():
        m=(r['addresses'] or [{}])[0] or {}
        if m.get('country')!='PT':continue
        o.append(dict(n=(r['names'] or {}).get('primary'),c=(r.get('categories') or {}).get('primary') or r.get('basic_category'),q=r['confidence'],m=m.get('freeform'),l=m.get('locality'),cp=m.get('postcode'),x=r['bbox']['xmin'],y=r['bbox']['ymin'],s=r.get('operating_status')))
    return o
def osm(a):
    t=ler(a,['names.primary','bbox','class']);t=t.filter(pc.is_valid(pc.struct_field(t['names'],'primary')))
    if not len(t):return []
    return [dict(n=r['names']['primary'],c=r.get('class'),x=(r['bbox']['xmin']+r['bbox']['xmax'])/2,y=(r['bbox']['ymin']+r['bbox']['ymax'])/2) for r in dentro(t).to_pylist()]
def descarregar(versao,tema,le,saida):
    t0=time.time()
    with cf.ThreadPoolExecutor(16) as e:G=[y for x in e.map(grupos,ficheiros(versao,tema)) for y in x]
    with cf.ThreadPoolExecutor(10) as e:R=[y for x in e.map(lambda a:le(a),G) for y in x]
    if not R:raise SystemExit(f'O tema {tema} veio vazio.')
    # sempre pela mesma ordem, para só mudarem os ficheiros com novidades
    R.sort(key=lambda r:(r['n'] or '',r['x'],r['y']))
    pq.write_table(pa.Table.from_pylist(R),saida);print(tema,len(R),round(time.time()-t0),'s',flush=True)
def corre(*a):subprocess.run([sys.executable,*a],check=True)
def conta(d):
    c=dict(locais=0,comtipo=0,ruas=0,portas=0)
    for f in glob.glob(d+'/locais/*/*.json'):
        for l in json.load(open(f,encoding='utf-8'))['l']:c['locais']+=1;c['comtipo']+=l[1]!='z'
    for f in glob.glob(d+'/portas/*/*.json'):
        for r in json.load(open(f,encoding='utf-8')):c['ruas']+=1;c['portas']+=(len(r)-3)//3
    return c
def main():
    destino=sys.argv[1];marca=destino+'/lista.json'
    antes=json.load(open(marca)) if os.path.exists(marca) else {'versao':'',**conta(destino)}
    v=recente();print('Versão do Rumo:',antes['versao'] or '?','| mais recente:',v,flush=True)
    if v<=antes['versao'] and '--forcar' not in sys.argv:return print('Já está atualizado.')
    with tempfile.TemporaryDirectory(dir=os.environ.get('RUNNER_TEMP')) as T:
        N=T+'/novo';os.makedirs(N+'/portas');bruto=[T+'/'+x+'.parquet' for x in('lugares','moradas','uso','infra','edificios')]
        # em processos separados, porque cada tema gasta muita memória e processador
        P=[subprocess.Popen([sys.executable,os.path.abspath(__file__),'--tema',v,*x]) for x in(('places','lugares',bruto[0]),('base/type=land_use','osm',bruto[2]),('base/type=infrastructure','osm',bruto[3]),('buildings/type=building','osm',bruto[4]))]
        corre(AQUI+'/portas.py',v,N+'/portas',bruto[1])
        if any([p.wait() for p in P]):raise SystemExit('Falhou a descarga de um dos temas; fica a lista antiga.')
        corre(AQUI+'/locais.py',bruto[0],bruto[1],N,*bruto[2:])
        agora=conta(N);print('antes',antes,'\nagora',agora,flush=True)
        for k,n in agora.items():
            if n<antes[k]*MINIMO:raise SystemExit(f'A lista nova tem poucos {k}: {n} em vez de {antes[k]}. Fica a antiga.')
        for d in('locais','nomes','portas'):shutil.rmtree(f'{destino}/{d}');shutil.move(f'{N}/{d}',f'{destino}/{d}')
        json.dump({'versao':v,'dia':v[:10],**agora},open(marca,'w'));print('Atualizado para',v)
if __name__=='__main__':
    if sys.argv[1]=='--tema':descarregar(sys.argv[2],sys.argv[3],{'lugares':lugares,'osm':osm}[sys.argv[4]],sys.argv[5])
    else:main()
