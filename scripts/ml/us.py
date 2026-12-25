"""Additional US-listed companies, including smaller issuers. Research only.
The current ticker map has survivor bias. No row here trains the return model.
Separate event labels use all issuers, identified by CIK, not the current list."""
from datetime import datetime,timezone
from panels import *
from bisect import bisect_left
DB=RAW.as_posix()
def rows(q):
    cur=db.execute(q)
    keys=[x[0] for x in cur.description]
    return [dict(zip(keys,r)) for r in cur.fetchall()]
def filings():
    db.execute(f"""create or replace temp table financial as select s.adsh,s.cik::int cik,s.name,s.sic::int sic,
        s.period,s.filed,s.countryba country,f.* exclude(adsh)
        from read_parquet('{DB}/sub*.parquet') s join '{DB}/pit-facts-v2.parquet' f using(adsh)
        where s.form='10-K' and s.filed<'20260401' and s.period<=s.filed""".replace("s.sic::int","try_cast(s.sic as int)"))
def share_pairs():
    out=RAW/'share-pairs.parquet'
    if out.exists():return
    db.execute(f"""copy (with hist as (
        select n.adsh, n.ddate, f.period, n.tag, try_cast(n.value as double) v
        from '{DB}/num*.parquet' n join financial f using(adsh)
        where n.qtrs='4' and n.uom='shares' and n.tag in
        ('WeightedAverageNumberOfDilutedSharesOutstanding','WeightedAverageNumberOfSharesOutstandingBasic')
        and coalesce(n.coreg,'')='' and coalesce(n.segments,'')='' and n.version like 'us-gaap/%'
        and try_cast(n.ddate as int) between (try_cast(f.period as int)-10200) and try_cast(f.period as int))
        select adsh, tag, max(v) filter(where ddate=period) as current_n,
        max(v) filter(where try_cast(ddate as int)<=try_cast(period as int)-9800) as previous_n
        from hist group by adsh,tag having current_n>10000 and previous_n>10000
        qualify row_number() over(partition by adsh order by tag)=1)
        to '{DB}/share-pairs.parquet' (format parquet)""")
def events():
    for s in json.loads((RAW/'filings-index.json').read_text()):
        path=RAW/('filing-'+s['path'][-13:])
        assert filehash(path)==s['lfs']['oid']
    share_pairs()
    db.execute(f"""create or replace temp table bankruptcy as
        select cik::int cik,min(replace(filingDate,'-','')) eventdate
        from '{DB}/filing-*.parquet' where form='8-K' and list_contains(string_split(items,','),'1.03')
        group by 1""")
    # Consecutive observations stop at the first recorded event. No reference to a current ticker here.
    q=f"""with annual as (
        select f.*,b.eventdate,p.current_n/p.previous_n-1 dilution, y
        from financial f cross join range(2012,2027) yr(y)
        left join bankruptcy b using(cik) left join '{DB}/share-pairs.parquet' p using(adsh)
        where try_cast(f.filed as int) between (y-1)*10000+401 and y*10000+331
          and f.country='US' and f.a>1000000 and f.r>1000000 and f.eq is not null and f.ni is not null
          and (b.eventdate is null or b.eventdate>=(y::varchar || '0401'))
          and (f.sic is not null and f.sic not between 6000 and 6799)
        qualify row_number() over(partition by f.cik,y order by f.filed desc, f.adsh desc)=1)
        select a.cik,a.y,a.adsh,a.filed,a.sic,a.r,a.eq,a.a,a.ca,a.cl,a.ni,a.cfo,a.cap,a.cash,
         a.st,a.nc,a.cur,a.lt,a.dilution,a.op,a.eventdate,b.dilution as next_dilution,
         b.filed as next_filed, b.period as next_period,a.period
        from annual a left join annual b on b.cik=a.cik and b.y=a.y+1 order by a.y,a.cik"""
    results=rows(q)
    with gzip.open(RAW/'us-events.json.gz','wt',encoding='utf8') as f:json.dump(results,f,separators=(',',':'),allow_nan=False)
    print('Event exposures',len(results),'events',sum(1 for r in results if r['eventdate'] and int(r['eventdate'])<(r['y']+1)*10000+401))
def primary_list():
    seen=set()
    for cik,name,ticker,ex in json.loads((RAW/'tickers.json').read_text())['data']:
        if ex not in ('NYSE','Nasdaq','NYSE American','NYSE MKT','AMEX') or not ticker or cik in seen:continue
        seen.add(cik)
        yield cik,ticker
def expanded():
    fs=defaultdict(list)
    for f in rows("select * from financial order by filed, adsh"):
        fs[f['cik']].append(f)
    sp=json.loads((RAW/'pit-history.json').read_text())
    yearmap={int(y):set(r['cik'] for r in p['rows']) for y,p in sp.items()}
    panel={y:cohort('USX',y,spydates[bisect_right(spydates,f'{y}-03-31')-1],sp[str(y)]['date']) for y in YEARS}
    def utc(t):return datetime.fromtimestamp(t,tz=timezone.utc)
    for cik,ticker in primary_list():
        path=RAW.parent/'prices'/(ticker+'.json')
        if not path.exists() or not fs[cik]:continue
        tape=json.loads(path.read_text())
        bymonth={utc(ts).year*12+utc(ts).month:i for i,ts in enumerate(tape['t'])}
        splits=[(utc(time).strftime('%Y%m%d'),r) for time,r in tape['splits'] if r>0 and any(abs(r*k-round(r*k))<.0001 for k in range(1,11))]
        def split(x):return math.prod(r for d,r in splits if d>x)
        for y,yr in panel.items():
            if cik in yearmap[y]:continue
            s=bymonth.get(y*12+3); b=bymonth.get(y*12+4)
            if s is None or b is None or not (tape['a'][b] and tape['a'][b]>0 and tape['c'][s]>0):continue
            cutoff=yr['signal'].replace('-','')
            docs={int(f['period'][:4]):f for f in fs[cik] if f['filed']<cutoff}
            fy=max(docs,default=0)
            if fy<y-2:continue
            reports=[]
            for k in range(6):
                f=docs.get(fy-k)
                if f:
                    f=f.copy()
                    ni=f['common'] if f['common']!=None else f['ni']
                    if not f['sh'] or f['sh']<10000:
                        f['sh']=ni/f['eps'] if ni and f['eps'] and abs(f['eps'])>=.1 and ni/f['eps']>10000 else None
                    if f['sh']:f['sh']*=split(f['filed'])/split(cutoff)
                reports.append(f)
            if not reports[0]['sh']:continue
            amt=[v*c/21 for v,c in zip(tape['v'][max(s-2,0):s+1],tape['c'][max(s-2,0):s+1]) if v and c and c>0 and v>0]
            low=min([c for c in tape['c'][max(s-11,0):s+1] if c>0],default=None)
            t={}
            for h in H:
                if y+h not in panel:continue
                j=bymonth.get((y+h)*12+4)
                t[h]=terminal(tape['a'][b],tape['a'][j] if j!=None else None,1,panel[y+h]['date'] if j!=None else None)
            yr['rows'].append(dict(cik=cik,ticker=ticker,price=tape['c'][s]*split(cutoff),liq=sum(amt)/len(amt) if len(amt)>=2 else None,
                                above=ratio(tape['c'][s],low),reports=reports,returns=t,country=reports[0]['country']))
    save('USX',panel)
if __name__=='__main__':
    filings()
    if '--events' in sys.argv or len(sys.argv)==1:events()
    if '--listings' in sys.argv or len(sys.argv)==1:expanded()
