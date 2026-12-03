import re,json
pages=open('/home/claude/binder.txt').read().split('\f')
# basic rates
basic=[];cur=None;sec='';group=''
for pi in range(0,71):
    for ln in pages[pi].split('\n'):
        s=ln.strip()
        if re.search(r'0\.1 HIRE CHARGES OF PLANT',s): sec='Plant'
        if re.search(r'0\.2 LABOUR',s) and pi>2: sec='Labour'
        if re.search(r'0\.3 MATERIAL',s) and pi>2: sec='Material'
        m=re.match(r'^\s{0,6}(\d{4}(?:\.\d+)?)\s+(.*)$',ln)
        if m: cur={'c':m.group(1),'d':[],'u':None,'r':None,'s':('Plant' if float(m.group(1))<100 else 'Labour' if float(m.group(1))<200 else 'Material'),'g':group,'pg':pi+1};basic.append(cur);s=m.group(2).strip()
        elif re.match(r'^(BASIC RATES|Code|No\.|₹|\d{1,3}$)',s) or not s: continue
        u=re.match(r'^(.*?)(?:\s{2,}|^)(\S+(?: \S+){0,3}?)\s+((?:\d[\d,]*\.\d{2})|NA)$',s)
        if cur and u and cur['r'] is None:
            cur['u']=u.group(2);cur['r']=None if u.group(3)=='NA' else float(u.group(3).replace(',',''));cur['na']=u.group(3)=='NA';cur['d'].append(u.group(1));
        elif cur and cur['r'] is None and not cur.get('na'): cur['d'].append(s)
        elif cur and cur['r'] is not None and len(cur['d'])<3 and ln.startswith(' '*9) and not m:
            if re.match(r'^[a-z(]',s): cur['d'].append(s)
            else: group=s;cur=None
        else:
            if not m: group=s;cur=None
B=[[b['c'],' '.join(' '.join(b['d']).split()),b['u'],b['r'],b['s'],b['pg']] for b in basic if b['r'] is not None]
# analyses
code_re=re.compile(r'^\s{0,3}(\d{1,2}\.\d{1,3}\s?[A-Z]{0,2}(?:\.{1,2}\d{1,3}[A-Z]?)*)\.?(?:\s{1,}(.*))?$')
num=r'-?\d[\d,]*\.?\d*'
row_re=re.compile(r'^\s*(\S+)?\s{2,}(.*?)\s{2,}((?:per )?[A-Za-z0-9.]+(?: ?[A-Za-z]+\.?)?)\s+(%s)\s+(%s)\s+(%s)\s*(?:\(?[A-Z]\)?)?$'%(num,num,num))
A=[];desc={};code=None;block=None;intable=False;buf=[];pend=None
def f(x): return float(x.replace(',',''))
for pi in range(81,len(pages)):
    for ln in pages[pi].split('\n'):
        ln=re.sub(r'^(\s*\d{4})\s?\(\s*([A-Za-z])\s*\)\s*',r'\1(\2)   ',ln)
        ln=re.sub(r'^O018 c ','0018(C)  ',ln)
        ln=re.sub(r'(Mortars?)\s(cum\s+[\d.]+\s)',r'\1    \2',ln)
        ln=re.sub(r'(?<=\S) (day|cum|sqm|tonne|quintal|kg|each|metre)(\s{2,}-?[\d.]+\s{2,}[\d,.]+\s{2,}-?[\d,.]+(\s*[A-Z])?\s*)$',r'    \1\2',ln)
        s=ln.strip()
        if not s: continue
        if re.match(r'^Item No',s) or s=='code': continue
        if re.match(r'^(?:[Cc]ode\s+)?Description\b.*Qty',s) or re.match(r'^Code\b.*Qty',s) or re.match(r'^Code\s+Description',s):
            if not intable: block={'c':code,'for':'','rows':[],'say':None,'pg':pi+1,'tail':[]};A.append(block);intable=True;pend=None
            continue
        m=code_re.match(ln)
        if m and not (intable and (row_re.match(ln) or not any(t.startswith('Cost') for t in block['tail']) or '(As per' in s)):
            code=re.sub(r'\s','',m.group(1)).replace('..','.');desc.setdefault(code,[]);buf=desc[code]
            if m.group(2): buf.append(' '.join(m.group(2).split()))
            intable=False;continue
        if intable:
            y=re.match(r'^Say\s+(%s)'%num,s) or re.search(r'\bSay\s+(%s)\s*$'%num,s)
            if y and any(t.startswith('Cost') for t in block['tail']): block['say']=f(y.group(1));intable=False;buf=None;continue
            if re.match(r'^Details? of (cost|labour)',s,re.I): block['for']=re.sub(r'^.*?for\s*','',s).strip(' .:');continue
            if re.match(r'^(?:Total )?Say$',s): continue
            if re.match(r'^%s$'%r'\d[\d,]*\.\d{2}',s) and any(t.startswith('Cost') for t in block['tail']): block['say']=f(s);intable=False;buf=None;continue
            if re.match(r'^(TOTAL|Total|Add |Cost |Less )',s): block['tail'].append(' '.join(s.split()));continue
            r=row_re.match(ln)
            if r:
                rc,rd=r.group(1) or '',' '.join(r.group(2).split())
                if rc and not re.match(r'^\d',rc): rd,rc=rc+' '+rd,''
                if pend and not rc: rc,rd=pend[0],' '.join(pend[1]+[rd])
                pend=None
                block['rows'].append([rc,rd,r.group(3),f(r.group(4)),f(r.group(5)),f(r.group(6))]);continue
            pm=re.match(r'^(\d{4}(?:\.\d+)?|\d{1,2}(?:\.\d+[A-Z]?)+)\s+([A-Za-z(].*)$',s)
            if pm: pend=[pm.group(1),[' '.join(pm.group(2).split())]];continue
            if re.match(r'^(ANALYSIS OF|BUILDING WORK|\d{1,4}$|\d{1,2}\.0 )',s): continue
            if re.search(r':\s*$|^(Materials?|Labour|MATERIALS?|LABOUR)',s): block['rows'].append(['#',s.rstrip(':')]);pend=None
            elif pend and len(pend[1])<6: pend[1].append(' '.join(s.split()))
            continue
        if buf is not None and not re.match(r'^(ANALYSIS OF|BUILDING WORK|\d{1,4}$|\d{1,2}\.0 )',s): buf.append(' '.join(s.split()))
def full(c):
    p=c.split('.');return ' — '.join(' '.join(desc[k]) for k in ['.'.join(p[:i]) for i in range(2,len(p)+1)] if desc.get(k))
AN={}
for b in A:
    if not b['c'] or not b['rows']: continue
    say=b['say']
    if say is None:
        c=[t for t in b['tail'] if t.startswith('Cost')]
        m=re.search(r'(%s)\s*$'%num,c[-1]) if c else None
        say=f(m.group(1)) if m else None
    per=[t for t in b['tail'] if t.startswith('Cost of')]
    AN.setdefault(b['c'],[]).append({'for':b['for'],'rows':b['rows'],'tail':b['tail'],'say':say,'pg':b['pg']})
json.dump(B,open('basic.json','w'))
json.dump({'a':AN,'d':{c:full(c) for c in AN}},open('an.json','w'))
S=json.load(open('sor_items.json'));n=ok=0;bad=[]
for o in S:
    k=o[0].split(' [')[0]
    if k in AN:
        n+=1
        if any(v['say'] and abs(v['say']-o[3])<0.11 for v in AN[k]): ok+=1
        else: bad.append((o[0],o[3],[v['say'] for v in AN[k]][:3]))
print('basic',len(B),'analyses',len(AN),'sor',len(S),'with analysis',n,'say matches',ok)
print(bad[:25])
import collections;print(collections.Counter(b[4] for b in B))
for c in ['0114','0123','1236','0983','0367','0982','0295']:
    print([b for b in B if b[0]==c])
