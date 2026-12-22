#!/usr/bin/env python3
"""Pesquisa e locais de Portugal para o Rumo.
  docs/gps/locais/{x}/{y}.json   quadrados de zoom 12: {t:[terras], l:[[nome, tipo, x, y, certeza, terra]]}, x e y de 0 a 4095
  docs/gps/nomes/{abc}.json      o que começa por essas letras: {t:[terras], l:["nome|tipo|terra|lon|lat|certeza"]}; tipo "" é uma rua, "y" uma localidade
  docs/gps/nomes/lista.json      as letras que existem; as que foram partidas (muito comuns) trazem ali só o mais importante
Dados: Overture Maps, places (Meta, Foursquare, Microsoft e outros; CDLA Permissive 2.0 e Apache 2.0); ruas do INE (CC BY 4.0);
parques, zonas industriais, fábricas e edifícios com nome do OpenStreetMap (ODbL), pelos temas base e buildings do Overture.
juntar.json: empresas que faltam nessas listas, com a morada pública (sítio aproximado).
  Também corrige: tira das listas o que tiver o mesmo nome a menos de uns 5 km. "porta" põe o número no mapa (portas.py).
Uso: locais.py lugares.parquet moradas.parquet docs/gps [osm.parquet ...]   (osm: n, c, x, y: nome, classe, sítio)
  lugares.parquet: n,c,q,m,l,cp,x,y,s (nome, tipo, certeza, morada, terra, código postal, sítio, estado); moradas.parquet: a cópia que portas.py faz"""
import collections,importlib.util,json,math,os,re,shutil,sys,unicodedata
import pyarrow.parquet as pq
LUG,MOR,SAI=sys.argv[1:4]
f=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'portas.py'),encoding='utf-8').read()
P={};exec(re.search(r"^TIPOS=.*?(?=^def numero)",f,re.S|re.M)[0],{'re':re},P);globals().update(P)
import re as _r
bonito.__globals__.update(P)
simples=lambda t:unicodedata.normalize('NFD',t or '').encode('ascii','ignore').decode().lower()
TIPO={}
for k,v in dict(
 r='restaurant fast_food_restaurant food_truck_stand food_court food_service food_and_drink',
 c='cafe coffee_shop casual_eatery smoothie_juice_bar non_alcoholic_beverage_venue',
 b='bar lounge dance_club nightlife_venue alcoholic_beverage_venue brewery winery distillery',
 s='food_and_beverage_store convenience_store superstore warehouse_club_store farmers_market market',
 l='fashion_and_apparel_store hardware_home_and_garden_store shopping electronics_store flowers_and_gifts_store arts_crafts_and_hobby_store sporting_goods_store personal_care_and_beauty_store books_music_and_video_store specialty_store animal_and_pet_store second_hand_store shopping_mall discount_store toys_and_games_store musical_instrument_and_pro_audio_store office_supply_store department_store',
 h='hotel lodging private_lodging bed_and_breakfast resort inn campground rv_park',
 f='pharmacy_and_drug_store',
 m='diagnostics_imaging_or_lab_service dental_clinic hospital health_care behavioral_or_mental_health_clinic physical_medicine_and_rehabilitation outpatient_care_facility vision_or_eye_care_clinic specialized_health_care medical_service primary_care_or_general_clinic surgery pediatric_clinic emergency_or_urgent_care_facility emergency_department specialized_medical_facility urgent_care_clinic reproductive_perinatal_and_womens_care',
 g='gas_station fueling_station natural_gas_utility_provider', k='ev_charging_station', p='parking parking_lot parking_garage',
 o='automotive_service auto_dealer vehicle_parts_store vehicle_dealer vehicle_service',
 e='place_of_learning specialty_school education college_university elementary_school preschool high_school middle_school campus_building tutoring_service educational_service',
 d='bank_or_credit_union atm',
 t='historic_site beach park arts_and_entertainment museum music_venue monument art_gallery stadium_arena library public_plaza cultural_center mountain theatre_venue movie_theater amusement_park castle fort garden zoo aquarium nature_reserve national_park lighthouse waterfall playground river lake forest bridge public_fountain sculpture_statue marina casino hot_springs',
 v='government_office community_and_government civic_organization fire_station police_station courthouse embassy public_utility community_center cemetery',
 i='christian_place_of_worship religious_organization muslim_place_of_worship place_of_worship buddhist_place_of_worship jewish_place_of_worship hindu_place_of_worship',
 q='gym sport_or_fitness_facility sport_league fitness_studio sports_and_recreation sport_or_recreation_club swimming_pool sport_field sport_team sport_court golf_course skate_park',
 a='train_station airport public_transit_facility_or_service air_transport_facility_or_service ferry_service taxi_or_ride_share_service').items():
    for x in v.split():TIPO[x]=k
# classes do OpenStreetMap: letra do tipo; as que não estão aqui ficam de fora
OSM={}
for k,v in dict(z='industrial commercial works construction warehouse office manufacture farmyard vineyard quarry residential fence institutional brownfield plant_nursery service landfill port',
 l='retail kiosk',s='supermarket',e='school kindergarten university college',t='park garden stadium nature_reserve plaza pedestrian viewpoint zoo theme_park library monastery castle museum civic pavilion marina village_green recreation_ground',
 v='cemetery grave_yard public government fire_station military post_office',m='hospital clinic',h='camp_site hotel resort',i='chapel church religious cathedral mosque temple',q='pitch golf_course sports_centre sports_hall track',
 p='parking',a='railway_station railway_halt train_station bus_station ferry_terminal airport international_airport regional_airport municipal_airport airstrip',g='fuel').items():
    for x in v.split():OSM[x]=k
VAZIAS=set('de da do das dos e a o as os em no na the of and lda ld sa unipessoal limitada sociedade portugal r'.split())
GERAIS=set('restaurante cafe bar hotel pastelaria farmacia loja escola clinica centro casa associacao grupo rua avenida travessa praceta estrada largo urbanizacao bairro caminho sitio praca beco quinta calcada monte alameda casal vereda canada azinhaga impasse vila'.split())
def palavras(n):
    w=[x for x in re.split(r'[^a-z0-9]+',simples(re.sub(r"(?<=\b\w)\.(?=\w\b)",'',n))) if x and x not in VAZIAS]
    b=[x for x in w if x not in GERAIS and (len(x)>1)]
    return list(dict.fromkeys(b or w))[:5]
def main():
    C=collections.defaultdict(list);E=[];vistos=set();q=2**12
    def mete(n,t,l,x,y,c):E.append((n,t,l,x,y,c))
    juntar=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'juntar.json'),encoding='utf-8'))
    nosso=[(simples(a['n']),a['x'],a['y']) for a in juntar]
    lista=[r for r in pq.read_table(LUG).to_pylist() if not any(simples(re.sub(r'\s+',' ',r['n'] or '').strip())==n and abs(r['x']-x)<.06 and abs(r['y']-y)<.05 for n,x,y in nosso)]
    for r in sorted(lista+[{**a,'s':None} for a in juntar],key=lambda r:(-(r['q'] or 0),r['n'] or '',r['x'],r['y'])):
        n=re.sub(r'\s+',' ',(r['n'] or '').replace('|',' ')).strip()[:60];c=int((r['q'] or 0)*10)
        if not n or c<2 or r['s']=='permanently_closed' or not re.search(r'\w',n):continue
        k=(simples(n),round(r['x'],3),round(r['y'],3))
        if any((k[0],round(k[1]+a/1000,3),round(k[2]+b/1000,3)) in vistos for a in(-1,0,1) for b in(-1,0,1)):continue
        vistos.add(k);t=TIPO.get(r['c'],'z');terra=(r['l'] if 'cp' not in r else '') or re.sub(r'^\d{4}(-\d{3})?\s*','',(r['l'] or '').split(',')[0].replace('|',' ').strip())[:40]
        mete(n,t,terra,r['x'],r['y'],c)
        px=(r['x']+180)/360*q;py=(1-math.asinh(math.tan(math.radians(r['y'])))/math.pi)/2*q
        if c>=4:C[int(px),int(py)].append([n,t,int(px%1*4096),int(py%1*4096),c,terra])
    t=pq.read_table(MOR,columns=['r','cp','l','x','y']).to_pydict();R={}
    fim=collections.defaultdict(set)
    for l in set(t['l']):
        if m:=re.fullmatch(r'(.+) ([A-Z]{3})',l or ''):fim[m[2]].add(m[1])
    cod={k for k,v in fim.items() if len(v)>=3}-{'BOA','MAR','RIO','SUL','REI','SOL','LUZ','BOM','CÃO','RÉS','VAL','SOR'}
    limpa=lambda l:bonito(re.sub(r' (\w{3})$',lambda m:'' if m[1] in cod else m[0],l or ''))
    # do OpenStreetMap só entra o que tem moradas portuguesas perto; a terra é a dessas moradas
    M={}
    for l,x,y in zip(t['l'],t['x'],t['y']):
        if l:M.setdefault((round(x*100),round(y*100)),l)
    perto=sorted(((a,b) for a in range(-4,5) for b in range(-4,5)),key=lambda k:k[0]**2+k[1]**2)
    for f in sys.argv[4:]:
        for r in pq.read_table(f).to_pylist():
            n=re.sub(r'\s+',' ',(r['n'] or '').replace('|',' ')).strip()[:60];c=r['c']
            if len(re.sub(r'[\W\d_]','',n))<4 or c and c not in OSM:continue
            X,Y=round(r['x']*100),round(r['y']*100);l=next((M[X+a,Y+b] for a,b in perto if (X+a,Y+b) in M),None)
            if not l:continue
            s=simples(n);k=(s,round(r['x'],3),round(r['y'],3))
            if any((s,round(k[1]+a/1000,3),round(k[2]+b/1000,3)) in vistos for a in(-2,-1,0,1,2) for b in(-2,-1,0,1,2)):continue
            vistos.add(k);tp=OSM.get(c,'z');terra=limpa(l)
            mete(n,tp,terra,r['x'],r['y'],6)
            px=(r['x']+180)/360*q;py=(1-math.asinh(math.tan(math.radians(r['y'])))/math.pi)/2*q
            C[int(px),int(py)].append([n,tp,int(px%1*4096),int(py%1*4096),5,terra])
    nl=len(E)
    for r,cp,l,x,y in zip(*(t[k] for k in('r','cp','l','x','y'))):
        if r:
            a=R.setdefault((r,l),[0,0,0,(cp or '')[:4]]);a[0]+=x;a[1]+=y;a[2]+=1
    G=collections.defaultdict(list)
    for (r,l),(x,y,k,cp) in R.items():G[r,re.sub(r' (\w{3})$',lambda m:'' if m[1] in cod else m[0],l or '')].append((x/k,y/k,k))
    for (r,l),v in G.items():
        x,y,k=max(v,key=lambda a:a[2]);mete(bonito(r,True).replace('|',' '),'',bonito(l),x,y,min(9,2+int(math.log2(k))))
    # localidades: o meio das moradas de cada uma
    Z=collections.defaultdict(lambda:[0,0,0])
    for (r,l),v in G.items():
        for x,y,k in v:a=Z[l];a[0]+=x*k;a[1]+=y*k;a[2]+=k
    for l,(x,y,k) in Z.items():
        if l and k>=15:mete(bonito(l).replace('|',' '),'y','',x/k,y/k,min(10,3+int(math.log10(k)*1.6)))
    for d in('locais','nomes'):shutil.rmtree(f'{SAI}/{d}',ignore_errors=True)
    tot=0
    def grava(p,o):
        nonlocal tot
        os.makedirs(os.path.dirname(p),exist_ok=True);s=json.dumps(o,ensure_ascii=False,separators=(',',':'));open(p,'w',encoding='utf-8').write(s);tot+=len(s.encode());return len(s)
    for (x,y),v in C.items():
        T={}
        for a in v:a[5]=T.setdefault(a[5],len(T))
        grava(f'{SAI}/locais/{x}/{y}.json',{'t':list(T),'l':v})
    a=tot;I=collections.defaultdict(list)
    for i,(n,*_) in enumerate(E):
        for w in palavras(n):I[w[:3]].append((w,i))
    lista={};maior=0
    def folha(p,l):
        nonlocal maior
        ids=list(dict.fromkeys(i for w,i in sorted(l,key=lambda k:(k[0]!=p,-E[k[1]][5],E[k[1]][0],E[k[1]][3],E[k[1]][4]))))
        partida=len(ids)>6000 and len(p)<7
        if partida:
            F=collections.defaultdict(list)
            for w,i in l:
                if len(w)>len(p):F[w[:len(p)+1]].append((w,i))
            for k,v in F.items():folha(k,v)
            exatas=sum(w==p for w,i in l);ids=ids[:max(1500,min(exatas,12000))]
        terras={};L=[]
        for i in ids:
            n,t,l2,x,y,c=E[i];L.append(f'{n}|{t}|{terras.setdefault(l2,len(terras))}|{x:.5f}|{y:.5f}|{c}')
        maior=max(maior,grava(f'{SAI}/nomes/{p}.json',{'t':list(terras),'l':L}));lista[p]=1 if partida else 0
    for p,l in I.items():folha(p,l)
    grava(f'{SAI}/nomes/lista.json',lista)
    print(nl,'locais;',len(E)-nl,'ruas;',len(C),'quadrados',a//10**6,'MB;',len(lista),'ficheiros de nomes',(tot-a)//10**6,'MB; o maior',maior//1000,'KB')
main()
