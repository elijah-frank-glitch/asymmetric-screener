"""Research panels in USD. No raw data is distributed with the web application."""
from pathlib import Path
from collections import defaultdict, Counter
from bisect import bisect_right
import csv, gzip, io, json, math, sys, zipfile, hashlib, time
ROOT=Path(__file__).resolve().parents[2]
RAW=ROOT/'data/backtest/raw'
sys.path.insert(0,str(RAW/'python'))
import duckdb
import numpy as np

H=(1,3,5)
YEARS=range(2012,2027)
db=duckdb.connect()
db.execute("SET threads=4; SET memory_limit='2GB'")
def sql(query):
    return db.execute(query).fetchall()
def num(x):
    try:
        a=float(x)
        return a if math.isfinite(a) else None
    except (TypeError,ValueError):
        return None
def ratio(x,y,scale=1):
    return x/y*scale if num(x)!=None and y and y>0 else None
def growth(x,y,n=1):
    return 100*((x/y)**(1/n)-1) if x and x>0 and y and y>0 else None
def round5(x):
    return float('%.7g'%x) if num(x)!=None else None
def datestr(d):return str(d)[:10]
def filehash(f):
    with open(f,'rb') as source:return hashlib.file_digest(source,'sha256').hexdigest()
def save(name,years):
    with gzip.open(RAW/f'ml-{name}.json.gz','wt',encoding='utf8',compresslevel=4) as dest:
        json.dump(list(years.values()),dest,separators=(',',':'),allow_nan=False)
    print(name, 'periods',len(years),'records',sum(len(s['rows']) for s in years.values()),flush=True)
def common(m,r,profit,fcf,debt,cash,equity):
    return dict(mcap=m,revenue=r,ps=ratio(m,r),pe=ratio(m,profit),bm=ratio(equity,m),
        nm=ratio(profit,r,100),fcf_yield=ratio(fcf,m,100),fcf_m=ratio(fcf,r,100),
        net_cash=cash-debt if cash!=None and debt!=None else None,
        roe=ratio(profit,equity,100),roic=ratio(profit,equity+debt if equity!=None and debt!=None else None,100),
        de=ratio(debt,equity))
def emit(yr,sym,industry,vals,returns,**more):
    yr['rows'].append(dict(id=sym,industry=industry,vals={k:round5(x) for k,x in vals.items() if num(x)!=None},
                           returns=returns,**more))

def init_rates():
    with zipfile.ZipFile(RAW/'ecb-fx.zip') as z:
        rr=csv.DictReader(io.TextIOWrapper(z.open('eurofxref-hist.csv'),encoding='utf8'))
        fx={r['Date']:{k:float(r['USD'])/float(r[k]) for k in ['CNY','INR'] if num(r[k])} for r in rr if num(r['USD'])}
    spy={datestr(d):a for d,a in sql(f"""select date,adj_close from '{RAW.as_posix()}/prices.parquet' where ticker='SPY' and date>='2009-01-01'""")}
    return fx,sorted(fx),spy,sorted(spy)
fx,fxdates,spy,spydates=init_rates()
def usd(currency,day):
    # Previous ECB fixing, known before local markets open.
    if currency=='USD':return 1.
    k=bisect_right(fxdates,day)-1
    if fxdates[k]==day:k-=1
    assert k>=0 and fxdates[k]<day
    return fx[fxdates[k]][currency]
def market_close(day):
    key=spydates[bisect_right(spydates,day)-1]
    return spy[key]
def cohort(market,year,signal,date):
    assert signal<date
    return dict(market=market,year=year,signal=signal,date=date,spy=market_close(date),rows=[],screen={})
def terminal(a,b,rate,exit_day,missing=False):
    assert a>0
    # No look-ahead filter. The sensitivity test retains these names with an alternative recovery.
    if missing or not b or not b>0:return dict(m=0.,gap=True,date=exit_day)
    return dict(m=round5(b/a*rate),date=exit_day)

def china():
    manifest=json.loads((RAW/'manifest.json').read_text())
    assert filehash(RAW/'cn_data.zip')==manifest['archive']['sha256']
    z=zipfile.ZipFile(RAW/'cn_data.zip')
    def lines(name):return z.read('cn_data/'+name).decode().splitlines()
    dates=lines('calendars/day.txt')
    idx={y:max(i for i,d in enumerate(dates) if d.startswith(str(y)+'-05')) for y in YEARS}
    yindex={y:max(i for i,d in enumerate(dates) if d.startswith(str(y)+'-12')) for y in range(2010,2026)}
    groups=defaultdict(list)
    st=defaultdict(list)
    for f in z.namelist():
        if not (f.startswith('cn_data/industry/') and f.endswith('.txt')):continue
        code=f.rsplit('/',1)[1][:6]
        for l in z.read(f).decode().splitlines():
            t,start,end=l.split()
            groups[t].append((start,end,code))
    for l in lines('instruments/st.txt'):
        t,start,end=l.split()
        st[t].append((start,end))
    names={'801780':'Major Banks','801790':'Financial Conglomerates','801040':'Steel','801050':'Other Metals/Minerals',
           '801950':'Coal','801960':'Oil Refining/Marketing','801750':'Computer Peripherals','801030':'Chemicals: Major Diversified'}
    panel={y:cohort('CN',y,dates[i-1],dates[i]) for y,i in idx.items()}
    fields={int(k):v['name'] for k,v in manifest['fields'].items()}
    use='bps or_yoy ebit ebitda fcff netdebt revenue_ps grossprofit_margin netprofit_margin gross_margin roe roe_dt eps roic op_income op_of_gr interestdebt rd_exp roa assets_yoy'.split()
    keys=[k for k,v in fields.items() if v in use]
    files=set(z.namelist())
    fmt=[('field','<u4'),('published','<u4'),('period','<u4'),('value','<f8'),('prev','<i8')]
    def daily(sym,k):
        a=np.frombuffer(z.read(f'cn_data/features/{sym}/{k}.day.bin'),dtype='<f4')
        start=int(a[0]); b=np.full(len(dates),np.nan)
        assert 0<=start<len(dates) and start+len(a)-1<=len(dates)
        b[start:start+len(a)-1]=a[1:]
        return b
    for l in lines('instruments/all.txt'):
        sym,start,end=l.split()
        if start>'2026-05-31': continue
        fin=f'cn_data/financial/{sym}/pit.data'
        if fin not in files or f'cn_data/features/{sym}/close.day.bin' not in files:continue
        b=z.read(fin)
        assert b[:7]==b'QLPITD2' and (len(b)-72)%28==0
        facts=np.frombuffer(b,dtype=fmt,offset=72)
        facts=facts[(facts['period']%100==4)&np.isin(facts['field'],keys)]
        facts=facts[np.argsort(facts['published'],kind='stable')]
        if not len(facts):continue
        close,factor,mv,vol=[daily(sym,k) for k in ['close','factor','total_mv','volume']]
        adj=close*factor
        usd_volume=vol*100*close
        fy=defaultdict(dict); fi=0
        for year,yr in panel.items():
            d=idx[year]; j=d-1; day=dates[j]
            if day<start or day>end or not (adj[j]>0 and adj[d]>0 and vol[j]>0 and vol[d]>0 and mv[j]>0):continue
            yr['screen']['quoted']=yr['screen'].get('quoted',0)+1
            if any(a<=day<=b for a,b in st[sym]):continue
            sec=max(((a,k) for a,b,k in groups[sym] if a<=day<=b),default=(None,None))[1]
            # Do not use today's industry when history is absent.
            if sec is None:continue
            cutoff=int(day.replace('-',''))
            while fi<len(facts) and facts[fi]['published']<cutoff:
                rec=facts[fi]; fi+=1
                f=fy[int(rec['period'])//100]
                f[fields[rec['field']]]=num(rec['value'])
                f['filed']=int(rec['published'])
            f=fy.get(year-1)
            if not f:continue
            spot=usd('CNY',day); m=mv[j]*1e4*spot
            def revenue(key):
                vals=fy.get(key,{})
                gp=vals.get('gross_margin'); gm=vals.get('grossprofit_margin')
                # Gross profit is an absolute figure, margin a percentage.
                if gp and gm and .2<gm<=100 and gp>0:return 100*gp/gm
                e=yindex.get(key)
                if e and close[e]>0 and mv[e]>0 and vals.get('revenue_ps'):
                    return vals['revenue_ps']*mv[e]*1e4/close[e]
                return None
            r=revenue(year-1)
            if not (r and r>1e5 and m>0):continue
            debt,fcff=f.get('netdebt'),f.get('fcff')
            def money(k):return f[k]*spot if f.get(k)!=None else None
            nm=f.get('netprofit_margin')
            ep=yindex[year-1]
            if not (close[ep]>0 and mv[ep]>0):continue
            eq=money('bps')*mv[ep]*1e4/close[ep] if money('bps')!=None else None
            v=common(m,r*spot,r*spot*nm/100 if nm!=None else None,money('fcff'),money('interestdebt'),None,eq)
            liq=usd_volume[j-62:j+1]; valid=liq[np.isfinite(liq)&(liq>0)]
            lo=adj[max(0,j-251):j+1]; minimum=np.nanmin(lo)
            v.update(liq_usd=float(np.mean(valid))*spot if len(valid)>=20 else None,off_low=growth(adj[j],minimum),
                     gm=f.get('grossprofit_margin'),roic=f.get('roic'),rev_g=f.get('or_yoy'),rev_cagr5=growth(r,revenue(year-6),5),
                     net_cash=-debt*spot if debt!=None else None,roe=f.get('roe'),roa=f.get('roa'),om=f.get('op_of_gr'),
                     rd_rev=ratio(f.get('rd_exp'),r,100),ebitda_m=ratio(f.get('ebitda'),r,100))
            v['rule40']=v['fcf_m']+v['rev_g'] if v['fcf_m']!=None and v['rev_g']!=None else None
            ret={}
            for h in H:
                if year+h not in idx:continue
                q=idx[year+h]; p=q
                while p>=q-10 and not (adj[p]>0 and vol[p]>0):p-=1
                ret[h]=terminal(adj[d],adj[p],usd('CNY',dates[p])/usd('CNY',dates[d]),dates[p] if p>=q-10 else None,p<q-10)
            emit(yr,sym,names.get(sec,'SW '+sec),v,ret,filed=str(f['filed']),country='CN')
    save('CN',panel)

def india():
    # External validation only. Conservative delay since source provides fiscal labels but not release dates.
    statements={}
    with gzip.open(RAW/'fin_core_wide.csv.gz','rt',encoding='utf-8-sig') as stream:
        for x in csv.DictReader(stream):
            if x['period_type']!='fiscal' or x['sector_format']!='nonfinancial' or x['qc_flags']:continue
            if 'incomplete' in x['checks'] or 'bs_balances' not in x['checks']:continue
            key=(x['symbol'],int(x['fy_end_year']),x['basis'])
            statements[key]={k:num(v) for k,v in x.items()}
    # Aggregate to last tradable session of March/October. The last October
    # close executes the prior session's signal. No raw price leaves the workspace.
    ds=RAW.as_posix()
    hist=sql(f"""with m as (select distinct date d from '{ds}/nse20*.parquet'
      where month(date) in (3,10)), cutoff as (select d,year(d) y,month(d) mm,
      row_number() over(partition by year(d),month(d) order by d desc) pos from m)
      select y,mm,d,pos from cutoff where pos<=2 order by d""")
    day={(y,m,n):datestr(d) for y,m,d,n in hist}
    panel={y:cohort('IN',y,day[y,10,2],day[y,10,1]) for y in YEARS}
    q=sql(f"""with ranked as (select date,symbol,isin,close,adj_close,
          avg(turnover) over(partition by symbol order by date rows between 62 preceding and current row) liq,
          min(adj_close) over(partition by symbol order by date rows between 251 preceding and current row) low,
          row_number() over(partition by symbol,year(date),month(date) order by date desc) pos
          from '{ds}/nse20*.parquet' where series in ('EQ','BE','BZ') and close>0 and volume>0)
      select * from ranked where month(date) in (3,10) and pos<=2""")
    bars={(s,d.year,d.month,i):(datestr(d),isin,c,a,l,low) for d,s,isin,c,a,l,low,i in q}
    for (sym,y,basis),x in sorted(statements.items()):
        if y not in panel:continue
        yr=panel[y]
        prior=bars.get((sym,y,3,1)); sig=bars.get((sym,y,10,2)); ent=bars.get((sym,y,10,1))
        if not prior or not sig or not ent:continue
        if sig[0]!=yr['signal'] or ent[0]!=yr['date'] or not prior[1] or sig[1]!=ent[1] or prior[1]!=sig[1]:continue
        if not all(v[3] and v[3]>0 for v in (prior,sig,ent)):continue
        if abs((prior[3]/prior[2])/(sig[3]/sig[2])-1)>.10:continue
        if sym in yr.get('seen',set()):continue
        eps=x['eps_diluted'] or x['eps_basic']
        ni=x['pat_attributable_owners'] or x['profit_for_year']
        r=x['revenue_from_operations']; eq=x['total_equity'] or x['equity_attributable_owners']
        if eq is None and x['equity_share_capital'] and x['other_equity']!=None:
            eq=x['equity_share_capital']+x['other_equity']
        if not (eps and ni and ni/eps>0 and r and r>0 and eq and eq>0):continue
        cr=usd('INR',sig[0])*1e7 # financial source uses crore INR
        m=ni/eps*cr*sig[2]
        if m/(r*cr)<.01 or m/(r*cr)>200 or ni*cr>m:continue
        cfo=x['cfo']; cap=x['capex']
        fcf=cfo-abs(cap) if cfo!=None and cap!=None else None
        debt=[i for i in (x['non_current_borrowings'],x['current_borrowings']) if i!=None]
        cash=x['cash_and_equivalents']
        v=common(m,r*cr,ni*cr,fcf*cr if fcf!=None else None,sum(debt)*cr if debt else None,cash*cr if cash!=None else None,eq*cr)
        def previous(n):return statements.get((sym,y-n,basis),{}).get('revenue_from_operations')
        cost=[x[k] for k in ['cost_of_materials','purchases_stock_in_trade','changes_in_inventories']]
        gp=100*(1-sum(k or 0 for k in cost)/r) if cost[0]!=None else None
        v.update(liq_usd=sig[4]*cr/1e7,off_low=growth(sig[3],sig[5]),rev_g=growth(r,previous(1)),
                 rev_cagr5=growth(r,previous(5),5),gm=gp if gp and 0<gp<97 else None,roa=ratio(ni,x['total_assets'],100),
                 div_yield=100*abs(x['dividends_paid'] or 0)*cr/m)
        ret={}
        for h in H:
            if y+h not in panel:continue
            end=bars.get((sym,y+h,10,1))
            if not end or not end[1] or end[1][:9]!=ent[1][:9] or end[0]!=panel[y+h]['date']:
                ret[h]=dict(m=0.,gap=True,date=None);continue
            ret[h]=terminal(ent[3],end[3],usd('INR',end[0])/usd('INR',ent[0]),end[0])
        yr.setdefault('seen',set()).add(sym)
        emit(yr,sym,'NSE Nonfinancial',v,ret,country='IN',basis=basis,fy=y)
    for y in panel.values():y.pop('seen',None)
    save('IN',panel)

if __name__=='__main__':
    if '--china' in sys.argv or len(sys.argv)==1:china()
    if '--india' in sys.argv or len(sys.argv)==1:india()
