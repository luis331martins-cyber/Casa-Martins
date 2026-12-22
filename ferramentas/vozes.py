#!/usr/bin/env python3
"""Grava as vozes do Rumo: docs/gps/vozes/{voz}-{ritmo}.bin
Cada ficheiro: 4 bytes com o tamanho do índice (little endian), o índice {frase:[início,tamanho]} em JSON, e os MP3 seguidos.
Vozes feitas por computador: Piper pt_PT-tugão (CC0) e Supertonic 3 (OpenRAIL-M; obriga a dizer que são feitas por computador).
Uso: vozes.py pasta_dos_modelos docs/gps/vozes voz [voz ...]
  pasta: tugao.onnx(.json) de huggingface.co/rhasspy/piper-voices; st/onnx e st/voice_styles de huggingface.co/Supertone/supertonic-3
  precisa de piper-tts, onnxruntime, numpy e ffmpeg"""
import json,os,struct,subprocess,sys,unicodedata
import numpy as np,onnxruntime as ort
VOZES={'rui':'tugao','ines':'F2','marta':'F4'}
RITMOS={'normal':1,'devagar':.85,'depressa':1.2}
U='zero um dois três quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezasseis dezassete dezoito dezanove'.split()
D='- - vinte trinta quarenta cinquenta sessenta setenta oitenta noventa'.split();C='- cento duzentos trezentos quatrocentos quinhentos seiscentos setecentos oitocentos novecentos'.split()
def num(n):
    if n<20:return U[n]
    if n<100:return D[n//10]+(' e '+U[n%10] if n%10 else '')
    return 'cem' if n==100 else C[n//100]+(' e '+num(n%100) if n%100 else '')
def km(k):return 'um quilómetro' if k==1 else (num(int(k))+(' vírgula cinco' if k%1 else '')+' quilómetros')
chave=lambda k:str(k).replace('.0','')+'km'
F={}
for m in range(50,901,50):F[f'd{m}']=f'Daqui a {num(m)} metros,';F[f'a{m}']=f'daqui a {num(m)} metros.'
for i in range(2,41):
    if i<7:F['d'+chave(i/2)]=f'Daqui a {km(i/2)},'
    F['a'+chave(i/2)]=f'daqui a {km(i/2)}.'
F.update({'vira-esq':'Vira à esquerda.','vira-dir':'Vira à direita.','leve-esq':'Segue ligeiramente à esquerda.','leve-dir':'Segue ligeiramente à direita.','tudo-esq':'Vira tudo à esquerda.','tudo-dir':'Vira tudo à direita.',
 'volta':'Faz inversão de marcha.','frente':'Segue em frente.','sai-esq':'Sai à esquerda.','sai-dir':'Sai à direita.','sai-frente':'Sai em frente.','mantem-esq':'Mantém-te à esquerda.','mantem-dir':'Mantém-te à direita.','entra':'Entra na via.','barco':'Apanha o barco.',
 'rotunda':'Sai da rotunda.','rotunda-frente':'Na rotunda, segue em frente.','rotunda-dir':'Na rotunda, sai à direita.','rotunda-esq':'Na rotunda, sai à esquerda.','rotunda-volta':'Na rotunda, volta para trás.',
 'partida':'Começa o percurso.','chegada':'Chegas ao destino.','chegaste':'Chegaste ao destino.','acaminho':'A caminho.','ligada':'Voz ligada.','atencao':'Atenção.',
 'policia':'Polícia','marcaram':'A tua família marcou polícia','radar':'Radar','media':'Radar de velocidade média','zona':'Zona de velocidade média.','perigo':'Perigo','buraco':'Buraco na estrada','lomba':'Lomba','obras':'Obras','escola':'Escola',
 'transito':'Trânsito','cortada':'Estrada cortada','demora':'Demora'})
for i,o in enumerate('primeira segunda terceira quarta quinta sexta sétima oitava'.split(),1):F[f'rotunda{i}']=f'Na rotunda, sai na {o} saída.'
for v in range(20,130,10):F[f'lim{v}']=f'O limite é {num(v)}.'
for m in range(1,60):F[f'mais{m}']='Mais '+('um minuto.' if m==1 else num(m)+' minutos.')
for p,n,l in(('A',54,'A'),('IC',37,'I C'),('IP',9,'I P'),('N',398,'Nacional')):
    for i in range(1,n+1):F[f'{p}{i}']=f'para {"o" if p in("IC","IP") else "a"} {l} {num(i)}.'

PASTA=sys.argv[1]
class Supertonic:
    def __init__(s,voz):
        o=ort.SessionOptions();o.intra_op_num_threads=max(1,(os.cpu_count() or 2)//2)
        s.m={n:ort.InferenceSession(f'{PASTA}/st/onnx/{n}.onnx',o) for n in('duration_predictor','text_encoder','vector_estimator','vocoder')}
        s.idx=json.load(open(f'{PASTA}/st/onnx/unicode_indexer.json'));c=json.load(open(f'{PASTA}/st/onnx/tts.json'));s.sr=c['ae']['sample_rate'];k=c['ttl']['chunk_compress_factor'];s.b=c['ae']['base_chunk_size']*k;s.ld=c['ttl']['latent_dim']*k
        d=json.load(open(f'{PASTA}/st/voice_styles/{voz}.json'));s.ttl,s.dp=[np.array(d[x]['data'],np.float32).reshape(d[x]['dims']) for x in('style_ttl','style_dp')]
    def __call__(s,t,semente):
        i=np.array([[s.idx[ord(c)] for c in '<pt>'+unicodedata.normalize('NFKD',t)+'</pt>']],np.int64);tm=np.ones((1,1,i.shape[1]),np.float32)
        d=float(s.m['duration_predictor'].run(None,dict(text_ids=i,style_dp=s.dp,text_mask=tm))[0][0]);e=s.m['text_encoder'].run(None,dict(text_ids=i,style_ttl=s.ttl,text_mask=tm))[0]
        n=int(np.ceil(d*s.sr/s.b));x=np.random.default_rng(semente).standard_normal((1,s.ld,n)).astype(np.float32);lm=np.ones((1,1,n),np.float32)
        for k in range(12):x=s.m['vector_estimator'].run(None,dict(noisy_latent=x,text_emb=e,style_ttl=s.ttl,latent_mask=lm,text_mask=tm,current_step=np.array([k],np.float32),total_step=np.array([12],np.float32)))[0]
        return s.m['vocoder'].run(None,dict(latent=x))[0].reshape(-1)[:int(d*s.sr)],s.sr
class Piper:
    def __init__(s):
        from piper import PiperVoice,SynthesisConfig
        s.v=PiperVoice.load(f'{PASTA}/tugao.onnx');s.c=SynthesisConfig(length_scale=1.08,noise_scale=.5,noise_w_scale=.333)
    def __call__(s,t,semente):
        c=list(s.v.synthesize(t,s.c));return np.concatenate([x.audio_float_array for x in c]),c[0].sample_rate
def apara(w,sr):
    """tira o silêncio das pontas e põe todas as frases com a mesma força"""
    n=int(.01*sr);e=np.sqrt(np.convolve(w**2,np.ones(n)/n,'same'));v=np.where(e>max(e.max()*.03,1e-4))[0]
    if not len(v):return w[:0]
    w=w[max(0,v[0]-int(.03*sr)):v[-1]+int(.06*sr)].copy();f=int(.008*sr);w[:f]*=np.linspace(0,1,f);w[-f:]*=np.linspace(1,0,f)
    w=w*.13/np.sqrt(np.mean(w**2));m=np.abs(w).max();return w*(.95/m if m>.95 else 1)
def mp3(a):
    w,sr,r=a;return subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(sr),'-ac','1','-i','-','-af',f'atempo={r}','-ar','24000','-b:a','32k','-map_metadata','-1','-write_xing','0','-f','mp3','-'],input=w.astype('<f4').tobytes(),stdout=subprocess.PIPE,check=True,timeout=15).stdout
def main():
    os.makedirs(sys.argv[2],exist_ok=True)
    for voz in sys.argv[3:]:
        f=Piper() if VOZES[voz]=='tugao' else Supertonic(VOZES[voz]);W={};M={};mau=[]
        for k,t in F.items():
            melhor=None
            for s in range(6):
                w,sr=f(t,s);w=apara(w,sr);d=len(w)/sr;esp=.37+len(t)*.031 if VOZES[voz]=="tugao" else .04+len(t)*.051;erro=abs(np.log(max(d,.01)/esp))
                if melhor is None or erro<melhor[0]:
                    # converte-se logo: há sons que bloqueiam o ffmpeg, e então tenta-se outra leitura da frase
                    try:m=[mp3((w,sr,x)) for x in RITMOS.values()]
                    except (subprocess.TimeoutExpired,subprocess.CalledProcessError) as x:print('não converteu:',k,s,type(x).__name__,flush=True);continue
                    melhor=(erro,len(w)/sr,m)
                if erro<.45:break
            if melhor is None:raise SystemExit(f'{voz}: nenhuma leitura de "{t}" serviu')
            W[k],M[k]=melhor[1:]
            if melhor[0]>=.45:mau.append((k,round(melhor[1],2)))
        for i,r in enumerate(RITMOS):
            ix={};p=0;B=[m[i] for m in M.values()]
            for k,m in zip(M,B):ix[k]=[p,len(m)];p+=len(m)
            j=json.dumps(ix,separators=(',',':')).encode();open(f'{sys.argv[2]}/{voz}-{r}.bin','wb').write(struct.pack('<I',len(j))+j+b''.join(B))
        print(voz,len(W),'frases;',round(sum(W.values())),'s;',p//1000,'KB; duração estranha:',mau,flush=True)
if __name__=='__main__':main()
