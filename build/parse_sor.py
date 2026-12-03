import re,json
pages=re.sub(r'(?m)^(\s*\d+\.\d+[A-Z]\.\d+)(?=[A-Z][a-z])',r'\1  ',open('/home/claude/sor.txt').read()).split('\f')
start=next(i for i,p in enumerate(pages) if re.search(r'SUB\s*HEAD\s*:\s*1\.0',p))
code_re=re.compile(r'^(\s{0,18})(\d{1,2}\.\d{1,3}\s?[A-Z]{0,2}(?:\.{1,2}\d{1,3}[A-Z]?)*)\.?(?=\s|$)(.*)$')
ur_re=re.compile(r'^(.*?)(?:\s{2,}|^)((?:per |each|cum|sqm|sq|m\b|metre|meter|kg|kilo|quintal|tonne|litre|100|1000|10\b|day|rm|running|set|cm|Job|job|point|pair|nos|no\b|one|hour|month|LS|trip|km|unit|plant|tree|bag|MT|ha|hectare|RM|Rm|Sqm|Cum|Each|Metre|Kg|Per|cubic|square)[^\s]*(?: [^\s]+){0,4}?)\s{1,}((?:(?:\d[\d,]*\.\d{1,2}|NA)\s{2,})*(?:\d[\d,]*\.\d{1,2}|NA))\s*$')
num2=re.compile(r'^(.*?)\s{2,}((?:\d[\d,]*\.\d{2}\s{2,})+\d[\d,]*\.\d{2})\s*$')
heads={};chap=0;items=[];cur=None;last=None
def key(c): return [int(re.match(r'\d+',x).group()) for x in c.split('.') if x]
for pi in range(start,len(pages)):
    p=pages[pi]
    m=re.search(r'SUB[\s-]*HEAD\s*(?:NO\.?)?\s*:?\s*(\d{1,2})\.0',p)
    if m and len(p.strip())<250:
        chap=int(m.group(1)); name=re.sub(r'.*?%s\.0'%chap,'',p[m.start():],flags=re.S)
        heads[chap]=' '.join(re.sub(r'\n\s*\d+\s*$','',name.rstrip()).split()).strip(' ()'); cur=None;last=None;continue
    hm=re.search(r'^\s*(\d{1,2})\.0\s*\(([^\n]*?)\)?\s*$',p.strip().split('\n')[0]) if p.strip() else None
    if hm and int(hm.group(1))!=chap and int(hm.group(1))>chap:
        chap=int(hm.group(1)); heads.setdefault(chap,hm.group(2));cur=None;last=None
    for ln in p.split('\n'):
        s=ln.strip()
        if not s or re.match(r'^\d{1,2}\.0\s*\(',s) or re.match(r'^CODE\b',s) or s in('₹','NO.') or re.match(r'^NO\.\s*₹?$',s) or re.match(r'^\d{1,3}$',s) or s.startswith('SUB HEAD'): continue
        if last and cur:
            p=cur['c'].split('.')
            if len(p)>=3 and p[-1].isdigit():
                nxt='.'.join(p[:-1]+[str(int(p[-1])+1)]); t=ln.lstrip()
                if t.startswith(nxt) and len(t)>len(nxt) and not t[len(nxt)].isspace() and (t[len(nxt)].isalpha() and t[len(nxt)].isupper() or re.match(r'\d{2,4}\s?(mm|x)',t[len(nxt):])):
                    ln=' '*8+nxt+'  '+t[len(nxt):]
        m=code_re.match(ln)
        if m:
            c=re.sub(r'\s','',m.group(2)).replace('..','.'); k=key(c)
            ok = k[0]==chap and (last is None or (k[1]>=last[1] and (k[1]<=last[1]+4 or (len(m.group(1))<=3 and k[1]<=last[1]+60 and re.match(r'\s{2,}[A-Z]',m.group(3))))))
            if ok and last and k[1]==last[1] and len(k)==2 and len(last)>2: ok=bool(re.search('[A-Z]',c))
            if ok:
                cur={'c':c,'d':[], 'u':None,'r':None,'ch':chap,'pg':pi+1,'closed':False};items.append(cur);last=k
                ln=' '*(len(m.group(1))+len(m.group(2)))+m.group(3); s=ln.strip()
                if not s: continue
        if cur is None: continue
        u=ur_re.match(ln.rstrip())
        def vals(t): return [None if x=='NA' else float(x.replace(',','')) for x in t.split()]
        n2=num2.match(ln.rstrip())
        if u and cur['r'] is None and len(u.group(2))<28:
            v=vals(u.group(3)); cur['u']=u.group(2).strip(); cur['r']=v[0] if v[0] is not None else 'NA'
            if len(v)>1: cur['multi']=v
            s=u.group(1).strip()
        elif n2 and cur['r'] is None:
            v=vals(n2.group(2)); cur['u']=None; cur['r']=v[0]; cur['multi']=v; s=n2.group(1).strip()
        if re.match(r'^(Note|NOTE)',s): cur['closed']=True
        if s and not cur['closed'] and not (s.isupper() and len(s)<70 and not m):
            cur['d'].append(' '.join(s.split()))
# carriage
car=[];ct=None;buf=None
for pi in range(start,start+8):
    for ln in pages[pi].split('\n'):
        m=re.match(r'^\s{0,3}(1\.[12]\.\d+[A-Z]?(?:\.\d+)?)\s+(.*)$',ln)
        if m: buf={'c':m.group(1),'t':[],'n':[],'pg':pi+1};car.append(buf);rest=m.group(2)
        elif buf and not re.match(r'^\s*\d{2,3}\s*$',ln) and not re.search(r'1\s+2\s+3\s+4|1\.[0-9] By|S\.No|CARRIAGE OF',ln): rest=ln
        else: continue
        rest=rest[:150] if not m else rest
        nums=re.findall(r'(?<![\w.])\d+\.\d{2}(?!\d|\s*mm|\s*km)',rest);buf['n']+=nums;buf['t'].append(rest)
json.dump(car,open('car.json','w'))
# compose
byc={}
for it in items: byc.setdefault(it['c'],it)
def parents(c):
    parts=c.split('.')
    return ['.'.join(parts[:i]) for i in range(2,len(parts))]
out=[]
for it in items:
    own=' '.join(it['d']).strip()
    if it['r'] is None: continue
    ps=[' '.join(byc[p]['d']).strip() for p in parents(it['c']) if p in byc]
    full=' — '.join([x for x in ps+[own] if x])
    unit=it['u']
    if it['c']=='5.9.16': pass
    out.append([it['c'],full,unit,None if it['r']=='NA' else it['r'],it['ch'],it['pg']]+([it['multi']] if 'multi' in it else []))
json.dump({'heads':heads,'items':out},open('sor.json','w'))
print(len(items),len(out),heads)
from collections import Counter
print(Counter(o[4] for o in out)); print(Counter(o[2] for o in out).most_common(50))

# ---- post-process: column labels, carriage, known printing slips
LAB={'2.8':['lead 1 m','lead 25 m','lead 50 m'],'2.13':['manual','mechanical'],'7.1':['Quarry stone','Nallah stone'],'7.2':['Quarry stone','Nallah stone'],'7.3':['Quarry stone','Nallah stone'],
'8.2.2':['16 mm','18 mm'],'8.10':['16 mm','18 mm'],'8.30':['18 mm','25 mm'],'9.6':['35 mm','30 mm'],'9.10':['35 mm','30 mm'],'9.19':['12 mm','18 mm'],'9.20':['18 mm','25 mm'],'9.21':['35 mm','30 mm'],'9.22':['35 mm','30 mm'],'9.28':['35 mm','30 mm'],'9':['35 mm','30 mm'],
'12.38':['12 mm','18 mm'],'12.49':['3 mm','4.5 mm'],'19.4.1':['Light class','Medium class'],'19.6':['Light class','Medium class'],'19.13':['Horizontal','Vertical'],'21.1':['M-25','M-30','M-35'],'21.2.1':['M-25','M-30','M-35'],'21.2.2':['M-25','M-30','M-35'],'21.3':['M-25','M-30','M-35'],'21.4':['M-25','M-30','M-35'],'21.5':['M-25','M-30','M-35']}
d=json.load(open('sor.json'));res=[]
for o in d['items']:
    if o[4]==1: continue
    if len(o)>6:
        lab=LAB.get(o[0].rsplit('.',1)[0])
        for i,v in enumerate(o[6]):
            l=lab[i] if lab and i<len(lab) else 'col %d'%(i+1)
            if v is None: continue
            res.append([o[0]+' ['+l+']',o[1]+' ('+l+')',o[2] or ('meter' if o[4] in(19,21) else 'sqm' if o[4] in(8,9,12) else 'cum' if o[4]==7 else 'each'),v,o[4],o[5]])
    else: res.append(o)
# 5.9.16 sub-items are misprinted as 5.16.1.x in the book
res=[o for o in res if o[0]!='5.9.16']
pre='Centering and shuttering including strutting, propping etc. and removal of form for edges of slabs and breaks in floors and walls'
res+= [['5.9.16.1',pre+' — under 20 cm wide','meter',262.2,5,0],['5.9.16.2',pre+' — above 20 cm wide','sqm',1145.1,5,0]]
# carriage 1.1 (mechanical) and 1.2 (manual)
names={}
for c in json.load(open('car.json')):
    n=c['n']
    if c['c']=='1.1.16.1': n=n[1:]
    t=c['t'][0]
    nm=re.split(r'\s{2,}(?:cum|tonne|100\s?m|1000|qtls)\b|\s{3,}',t.strip())[0]
    full=' '.join(' '.join(c['t']).split())
    extra=re.sub(r'\d+\.\d{2}','',full)
    c['nm']=nm; names[c['c']]=nm
json.dump(res,open('sor_items.json','w'))
d=json.load(open('sor_items.json'))
d=[o if not o[0].startswith('2.8.') else o[:2]+['cum']+o[3:] for o in d]
i=next(i for i,o in enumerate(d) if o[0]=='2.11')
d[i][1]=d[i][1].split(' 2.11(a)')[0]
d[i][1]='Filling available excavated earth (excluding rock) in trenches, plinth, sides of foundations etc. in layers not exceeding 20 cm in depth, consolidating each deposited layer by ramming and watering, lead upto 50 m and lift upto 1.5 m.'
d.insert(i+1,['2.11(a)','Excavating, supplying and filling of local earth (including royalty) by mechanical transport upto a lead of 5 km also including ramming and watering of the earth in layers not exceeding 20 cm in trenches, plinth, sides of foundation etc. complete.','cum',276.6,2,d[i][5]])
json.dump(d,open('sor_items.json','w'))
