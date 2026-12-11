"""Gegenprüfung lqfp48-pins.json gegen Datenblatt-Tabelle 12 (maschinell extrahiert, pdfplumber)."""
import pdfplumber,json,re
import pathlib
d=json.load(open(pathlib.Path(__file__).resolve().parent.parent/'test/fixtures/lqfp48-pins.json'))
pdf=pdfplumber.open((__import__('sys').argv[1] if len(__import__('sys').argv)>1 else '/mnt/user-data/uploads/DS_stm32c031c6-1.pdf'))
rows=[]
for pg in range(30,34):
    for t in pdf.pages[pg].extract_tables():
        for r in t:
            if r and len(r)>=12 and r[5] and r[6]: rows.append(r)
# Spalten: TSSOP20,UFQFPN28,UFQFPN32,LQFP32,LQFP48,UFQFPN48,name,type,io,note,AF,additional
by={}
for r in rows:
    if r[4] and r[4].strip().isdigit():
        by[int(r[4])]=r
def names(s): return set(x.strip() for x in re.split(r',\s*',(s or '').replace('\n',' ')) if x.strip() and x.strip()!='-')
bad=0
for p in d['pins']:
    r=by.get(p['pin'])
    if not r: print('keine Zeile',p); bad+=1; continue
    nm=r[6].replace('\n','')
    if p['name'] not in nm.replace(' ',''): print('Name',p['name'],nm); bad+=1
    if r[8].replace('\n','')!=p['io'] and not (p['name']=='PF2'): print('IO',p['name'],r[8],p['io']); bad+=1
    mine=set(a for a in p['af'] if a)
    ds=names(r[10])
    if mine!=ds: print('AF-Abweichung',p['name'],'nur eigene:',mine-ds,'nur DS:',ds-mine); bad+=1
    ad=names(r[11]); 
    if set(p['additional'])!=ad: print('Zusatz',p['name'],set(p['additional']),ad)
print('Pins geprüft:',len(d['pins']),'Abweichungen:',bad)
