import json,re,os,openpyxl
S=json.load(open('sor_items.json'));B=json.load(open('basic.json'));A=json.load(open('an.json'));AN=A['a'];car=json.load(open('car.json'))
heads=json.load(open('sor.json'))['heads'];heads['1']='CARRIAGE OF MATERIALS';heads['26']='SNOW CLEARANCE BY MECHANICAL MEANS'
BM={b[0]:b for b in B}
def fix(c):
    c=c.replace('O','0').strip()
    return c
def kind(code):
    b=BM.get(code)
    if not b or b[4]!='Material': return None
    d=b[1].lower();u=(b[2] or '').lower()
    if code=='0367' or ('cement' in d and u=='tonne' and 'portland' in d): return ('cement',1)
    if code in('1005','1002','1003','1004') : return ('steel',0.1 if u=='quintal' else 1)
    if 'brick' in d and ('1000' in u or 'thousand' in u):
        return ('tile',1000) if 'tile' in d else ('brick',1000)
    if u=='cum':
        if 'brick' in d: return None
        if re.search(r'\bsand\b',d) and 'sandstone' not in d and 'sand stone' not in d: return ('sand',1)
        if re.search(r'soling stone|stone boulder|stone for (masonry|pitching)|through stone|bond stone',d): return ('stone',1)
        if re.search(r'aggregate|chippings|grit|ballast',d):
            n=[int(x) for x in re.findall(r'(\d+)\s*mm',d)]
            return ('agg40',1) if n and min(n)>=40 else ('agg',1)
    return None
def divisor(v):
    for t in v['tail']:
        m=re.match(r'^Cost (?:of|for|per)\s*(\d[\d.,]*)?\s*',t)
        if m: return float(m.group(1).replace(',','').rstrip('.')) if m.group(1) else 1.0
    m=re.match(r'^(\d+\.?\d*)',v['for'] or '')
    return float(m.group(1)) if m else 1.0
memo={}
def cons(code,depth=0):
    if code in memo: return memo[code]
    if code not in AN or depth>6: return None
    v=AN[code][0];d=divisor(v) or 1;out={}
    memo[code]={}
    for r in v['rows']:
        if r[0]=='#' or len(r)<6: continue
        c,desc,unit,q=r[0],r[1],r[2],r[3]
        sub=None
        m=re.search(r'item\s*(?:no\.?|number)\s*:?\s*(\d{1,2}\.\d+[A-Z]?(?:\.\d+)*)',desc,re.I)
        if m: sub=m.group(1)
        elif re.match(r'^\d{1,2}\.\d+[A-Z]?(?:\.\d+)*$',c): sub=c
        if sub and sub!=code:
            s=cons(sub,depth+1)
            if s:
                for k,x in s.items(): out[k]=out.get(k,0)+x*q/d
            continue
        k=kind(fix(c))
        if k: out[k[0]]=out.get(k[0],0)+q*k[1]/d
    memo[code]={k:round(x,6) for k,x in out.items()};return memo[code]
# dedupe codes
seen={};items=[]
for o in S:
    c=o[0];seen[c]=seen.get(c,0)+1
    if seen[c]>1: c=c+' (%d)'%seen[c]
    base=o[0].split(' [')[0]
    desc=re.sub(r'\s+',' ',o[1]).strip()
    unit=o[2] or 'each'
    items.append([c,desc,unit,o[3],o[4],o[5],cons(base) or 0, 1 if base in AN else 0])
os.makedirs('../docs/data',exist_ok=True)
def w(n,obj): open('../docs/data/'+n,'w').write(json.dumps(obj,separators=(',',':'),ensure_ascii=False))
UN={'Sqm':'sqm','Kg':'kg','kg.':'kg','Cum':'cum','cum.':'cum','meter':'m','Metre':'m','metre':'m'}
def tidy(t):
    t=re.sub(r'Description\s+Unit\s+Rate for a lead upto.*?cutting edge m from cutting edge','',t)
    t=re.sub(r'Rate for thickness of (.*?)shutters? in mm per sqm',r'\1shutters',t)
    for pat in (r'Rate per sqm \(Part I\)',r'Rate per cum( Quarry Nallah)?',r'Quarry Nallah',r'\b35\s?mm 30\s?mm\b',r'\bsqm \d{3}\.\d\d\b'):
        t=re.sub(pat,'',t)
    return re.sub(r'\s{2,}',' ',t).strip()
for it in items:
    it[1]=tidy(it[1]); it[2]=UN.get(it[2],it[2])
    if 'all lead' in it[1].lower(): it[6]=0
w('sor.json',{'heads':heads,'items':items})
w('basic.json',[b[:6]+([list(kind(b[0]))] if kind(b[0]) else []) for b in B])
an={}
for c,vs in AN.items():
    an[c]=[{'f':v['for'],'r':v['rows'],'t':v['tail'],'s':v['say'],'p':v['pg'],'q':divisor(v)} for v in vs[:3]]
w('analysis.json',{'a':an,'d':A['d']})
# carriage
C=[]
for c in car:
    n=c['n']
    if c['c']=='1.1.16.1': n=n[1:]
    if not n: continue
    nm=re.split(r'\s{2,}(?:cum|tonne|100\s?m|1000|qtls)\b|\s{3,}',c['t'][0].strip())[0]
    C.append([c['c'],nm,[float(x) for x in n[:8 if c['c'].startswith('1.1') else 2]]])
FULL={'1.1.1':'Lime, moorum, building rubbish','1.1.2':'Earth','1.1.3':'Manure or sludge','1.1.4':'Excavated rock','1.1.5':'Sand, stone aggregate below 40 mm','1.1.6':'Stone aggregate 40 mm and above','1.1.7':'Soling stone','1.1.8':'Bricks','1.1.9':'Brick tiles','1.1.10':'Cement, stone blocks, GI/CI/AC/SS & CC pipes below 100 mm, heavy materials','1.1.10A':'Crates','1.1.11':'Steel / CGI sheets','1.1.12':'Timber','1.1.13':'Tar bitumen','1.1.14':'Solvent','1.1.15':'Steam coal'}
UNIT={'1.1.8':'1000 nos','1.1.9':'1000 nos','1.1.10':'tonne','1.1.10A':'tonne','1.1.11':'tonne','1.1.12':'cum','1.1.13':'tonne','1.1.14':'quintal','1.1.15':'tonne'}
for x in C:
    if x[0] in FULL: x[1]=FULL[x[0]]
    x.append(UNIT.get(x[0],'cum' if x[0] in FULL or x[0].startswith('1.2') else '100 m'))
w('carriage.json',C)
# market + NAMC analyses
wb=openpyxl.load_workbook('/mnt/user-data/uploads/274c7b43-NAMC_Final_Compiled.xlsx',data_only=True)
ws=wb['MARKET RATE ANALYSIS'];M=[];starts=[r for r in range(29,ws.max_row+1) if str(ws.cell(r,1).value or '').startswith('MR-') and ':' in str(ws.cell(r,1).value)]
for i,r0 in enumerate(starts):
    end=starts[i+1] if i+1<len(starts) else ws.max_row+1
    code,desc=str(ws.cell(r0,1).value).split(':',1);q=[];steps=[];rate=None;unit=None
    for r in range(r0+2,end):
        a,b=ws.cell(r,1).value,ws.cell(r,2).value;g=ws.cell(r,7).value
        if isinstance(a,(int,float)): q.append([b,ws.cell(r,3).value,ws.cell(r,4).value,ws.cell(r,5).value,ws.cell(r,6).value,round(g or 0,2)])
        elif b:
            if str(b).startswith('Rate per'): rate=g;unit=re.sub(r'Rate per\s*|\s*-\s*Say','',b).strip()
            else: steps.append([b,round(g,2) if isinstance(g,(int,float)) else g])
    M.append({'c':code.strip(),'d':desc.strip(),'u':unit,'r':rate,'q':q,'s':steps,'src':'earlier compiled estimate, market rate analysis'})
for m in M:
    if m['r'] is None: m['r']=m['s'][-1][1]; m['u']='each'
w('market.json',M)
ws=wb['Rate Analysis'];R=[];cur=None
for r in range(1,ws.max_row+1):
    a=ws.cell(r,1).value
    if str(a or '').startswith('RA-'):
        code,desc=str(a).split(':',1);cur={'c':code,'d':desc.strip(),'rows':[],'r':None};R.append(cur);continue
    if cur:
        g=ws.cell(r,7).value;b=ws.cell(r,2).value
        if isinstance(g,(int,float)) and b and str(b).startswith('Rate'): cur['r']=g;cur['u']=re.sub(r'Rate per (unit \(.*?\)|)\s*|\s*-\s*Say','',b).strip() or None
        elif ws.cell(r,4).value not in(None,'Qty.') and isinstance(ws.cell(r,5).value,(int,float)):
            cur['rows'].append([str(a or ''),b,ws.cell(r,3).value,ws.cell(r,4).value,ws.cell(r,5).value])
for a in R: a['u']=a['u'] or {'RA-1':'cum','RA-2':'sqm'}.get(a['c'],'each')
w('namc_ra.json',R)
print(len(items),sum(1 for i in items if i[6]),len(M),[(m['c'],m['u'],m['r']) for m in M][:4],[(x['c'],x['r'],x.get('u')) for x in R])
I={i[0]:i for i in items}
for c in ['4.4.8','6.1.5','7.1.1 [Quarry stone]','5.3.1','5.34.2','13.1.1','11.52.2','4.5.3','7.3.1 [Quarry stone]','6.15.1','5.22.6','16.83','16.82.1','31.70','4.17','4.24','12.1.5','9.1.6']: print(c,I[c][6])
