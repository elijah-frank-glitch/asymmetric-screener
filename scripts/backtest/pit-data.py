"""Fetch/cache the research panel. Run from the repo with Python 3.12, duckdb 1.4.3.
No code is downloaded or executed from the data providers. Only aggregates go to public/."""
import sys, os, json, subprocess
from pathlib import Path
from collections import defaultdict, Counter

root=Path(__file__).resolve().parents[2]
raw=root/'data/backtest/raw'
raw.mkdir(exist_ok=True,parents=True)
os.chdir(raw)
sys.path.insert(0,str(raw/'python'))
import duckdb
db=duckdb.connect()
db.execute("set threads=4; set memory_limit='2GB'")
def sql(q): return db.execute(q).fetchall()
def rows(q):
    r=db.execute(q)
    names=[c[0] for c in r.description]
    return [dict(zip(names,v)) for v in r.fetchall()]
hf='https://huggingface.co/datasets/syncster-data/economic-data/resolve/10990903244941e14a354db9882057f32968a2a7/sec/financial_statements'
gh='https://github.com/Johnbrick123/sp500-data/releases/download/snapshot-2026-12'
files={f'{kind}{y}q{q}.parquet':f'{hf}/{kind}/{y}q{q}.parquet' for y in range(2010,2027)
       for q in range(1,5 if y<2026 else 2) for kind in ['sub','num']}
files.update({f'{k}.parquet':f'{gh}/{k}.parquet' for k in ['prices','membership_intervals']})
for path,url in files.items():
    if not Path(path).is_file():
        if '--fetch' not in sys.argv: raise FileNotFoundError(path)
        subprocess.run(['curl','--retry','2','-fsSL',url,'-o',path+'.part'],check=True)
        os.replace(path+'.part',path)
def sources(prefix): return str([k for k in files if k.startswith(prefix)])
db.execute(f"""create temp table filings as select adsh, cik::int cik, name,
 try_cast(sic as int) sic, period, filed, upper(regexp_extract(instance,'^[a-zA-Z0-9.]+')) sym, form
 from read_parquet({sources('sub')}) where form in ('10-K','10-Q') and filed<'20260401'
 and regexp_matches(period,'^[0-9]{{8}}$') and filed >= period""")
tags={
'r':'Revenues RevenueFromContractWithCustomerExcludingAssessedTax SalesRevenueNet',
'gp':'GrossProfit','cost':'CostOfRevenue CostOfGoodsAndServicesSold','op':'OperatingIncomeLoss',
'ni':'NetIncomeLoss ProfitLoss','sh':'WeightedAverageNumberOfDilutedSharesOutstanding WeightedAverageNumberOfSharesOutstandingBasic',
'cfo':'NetCashProvidedByUsedInOperatingActivities','cap':'PaymentsToAcquirePropertyPlantAndEquipment',
'div':'PaymentsOfDividendsCommonStock PaymentsOfDividends','bb':'PaymentsForRepurchaseOfCommonStock',
'rd':'ResearchAndDevelopmentExpense','da':'DepreciationDepletionAndAmortization DepreciationAndAmortization',
'eps':'EarningsPerShareDiluted EarningsPerShareBasic','common':'NetIncomeLossAvailableToCommonStockholdersDiluted NetIncomeLossAvailableToCommonStockholdersBasic',
'eq':'StockholdersEquity StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest',
'a':'Assets','cash':'CashAndCashEquivalentsAtCarryingValue','lt':'LongTermDebt',
'nc':'LongTermDebtNoncurrent LongTermDebtAndCapitalLeaseObligations','cur':'LongTermDebtCurrent DebtCurrent',
'st':'ShortTermBorrowings','ca':'AssetsCurrent','cl':'LiabilitiesCurrent','re':'RetainedEarningsAccumulatedDeficit',
'lease':'OperatingLeaseLiability','leasec':'OperatingLeaseLiabilityCurrent','leasenc':'OperatingLeaseLiabilityNoncurrent'}
def pivot(k,ts):
    q=4 if list(tags).index(k)<list(tags).index('eq') else 0
    vals=[f"max(v) filter(where tag='{t}' and qtrs='{q}')" for t in ts.split()]
    return 'coalesce('+','.join(vals)+') as "'+k+'"'
facts=','.join(pivot(k,t) for k,t in tags.items())
alltags=','.join("'"+t+"'" for t in ' '.join(tags.values()).split())
cache=Path('pit-facts-v2.parquet')
if not cache.exists() or '--rebuild' in sys.argv:
    db.execute(f"""copy (with facts as (
    select n.adsh,n.tag,n.qtrs,try_cast(n.value as double) v
    from read_parquet({sources('num')}) n join filings s using(adsh)
    where s.form='10-K' and n.ddate=s.period and n.qtrs in ('0','4') and n.tag in ({alltags})
    and (n.uom=if(n.tag like 'WeightedAverage%','shares','USD') or (n.tag like 'EarningsPerShare%' and n.uom='USD/shares'))
    and coalesce(n.coreg,'')='' and coalesce(n.segments,'')='' and n.version like 'us-gaap/%')
    select adsh,{facts} from facts group by adsh) to 'pit-temp.parquet' (format parquet)""")
    os.replace('pit-temp.parquet',cache)
print('Original reports',sql("select count(*),count(r),count(sh) from 'pit-facts-v2.parquet'"))

# Selection uses March filings and the closing auction on the last session in April.
db.execute("""create temp table calendar as select year(date) y,max(date) d,list(date order by date desc)[2] as signal from 'prices.parquet'
where ticker='SPY' and month(date)=4 and year(date) between 2012 and 2026 group by 1;
create temp table universe as select y,d,signal,ticker,start,"end" stop from calendar c
join 'membership_intervals.parquet' i on c.d>=i.start and (i."end" is null or c.d<i."end");
create temp table bars as select date,ticker,source,close,volume,adj_close,stock_splits,
 avg(close*volume) over w as traded, min(adj_close) over w2 as low,
 product(if(stock_splits>0,stock_splits,1)) over(partition by ticker order by date rows between 1 following and unbounded following) as adj
 from 'prices.parquet' where date>='2010-01-01' window
 w as (partition by ticker order by date rows between 62 preceding and current row),
 w2 as (partition by ticker order by date rows between 251 preceding and current row)""")
prices=rows("""select u.*,entry.adj_close px,p.source,p.traded,p.adj_close/p.low as above,
 p.close*if(p.source='yahoo',coalesce(p.adj,1),1) as price
 from universe u left join bars p on p.ticker=u.ticker and p.date=u.signal and u.start<=u.signal
 left join bars entry on entry.ticker=u.ticker and entry.date=u.d order by y,u.ticker""")
splits=defaultdict(list)
for t,d,r in sql("select ticker,strftime(date,'%Y%m%d'),stock_splits from bars where stock_splits>0 and stock_splits!=1"):
    if any(abs(r*m-round(r*m))<1e-5 for m in range(1,11)):
        splits[t].append((d,r))
annual=defaultdict(list)
for r in rows("""select * from filings join 'pit-facts-v2.parquet' using(adsh) where form='10-K' order by filed, adsh"""):
    annual[r['cik']].append(r)
symbols=defaultdict(list)
for sym,cik,day in sql("select sym,cik,filed from filings order by filed"):
    symbols[sym].append((cik,day))
outcomes={}
# Exit convention: sell at last index close and hold USD at zero interest.
# Two bank suspensions were not tradable at the stated removal close.
for r in rows("""with ends as (
 select u.ticker,u.y,h.h,c.d maturity,u.stop<=c.d as early,
 case when u.stop is null or u.stop>c.d then c.d
 when u.ticker in ('SBNY','SIVB') and year(stop)=2023 then '2023-03-28'::date
 else (select max(date) from bars where ticker='SPY' and date<u.stop) end as liquidation
 from universe u cross join (values(1),(3),(5),(10)) h(h) join calendar c on c.y=u.y+h.h)
 select e.*,b.adj_close,b.date as observed from ends e asof left join bars b on e.ticker=b.ticker and e.liquidation>=b.date"""):
    outcomes[r['ticker'],r['y'],r['h']]=r
spy=dict(sql("select y,adj_close from calendar join bars on d=date where ticker='SPY'"))
aliases={'GOOGL':'GOOG','BRK-B':'BRKB','BF-B':'BFB','FOXA':'FOX','NWSA':'NWS','UA':'UAA'}
manual=Path(root/'scripts/backtest/pit-aliases.json')
alias=json.loads(manual.read_text()) if manual.exists() else {}
def identity(t,y,cut):
    if t in alias:
        for a,b,cik in alias[t]:
            if a<=y<=b:return cik
    sym=t.split('-')[0]
    for s in dict.fromkeys([aliases.get(t,t),sym]):
        candidates=Counter(cik for cik,d in symbols[s] if str(y-2)+'0401'<=d<cut)
        if len(candidates)==1:return next(iter(candidates))
    return None
def ratio(t,a,b):
    factor=1
    for day,r in splits[t]:
        if a<day<=b: factor*=r
    return factor
panel={}
for p in prices:
    y,t=p['y'],p['ticker']
    cut=f'{y}0401'
    cik=identity(t,y,cut)
    row={'ticker':t,'cik':cik,'price':p['price'],'liq':p['traded'],'above':p['above'],'source':p['source'],'returns':{}}
    for h in [1,3,5,10]:
        o=outcomes.get((t,y,h))
        if o:
            row['returns'][h]={'early':bool(o['early']),'date':str(o['observed'])[:10],'gap':(o['liquidation']-o['observed']).days,
                'm':o['adj_close']/p['px'] if o['adj_close'] is not None and p['px'] and (o['liquidation']-o['observed']).days <= (10 if o['early'] else 0) else None}
    reports={}
    for f in annual[cik]:
        if f['filed']<cut:
            reports[int(f['period'][:4])]=f
    history=[]
    if reports:
        fy=max(reports)
        for k in [0,1,2,3,4,5]:
            f=reports.get(fy-k)
            if f:
                f=dict(f)
                if not f['sh'] or f['sh']<10000:
                    ni=f['common'] if f['common'] is not None else f['ni']
                    f['sh']=ni/f['eps'] if ni and f['eps'] and abs(f['eps'])>=.1 and ni/f['eps']>10000 else None
                    f['implied']=True
                if f['sh']: f['sh']*=ratio(t,f['filed'],str(p['signal'].date()).replace('-',''))
            history.append(f)
        if fy < y-2: history=[]
    row['reports']=history
    yr=panel.setdefault(y,{'date':str(p['d'].date()),'signal':str(p['signal'].date()),'spy':spy[y],'rows':[]})
    yr['rows'].append(row)
Path('pit-history.json').write_text(json.dumps(panel,separators=(',',':')),encoding='utf8')
print('year members linked reports exits in 1y')
for y,yr in panel.items():
    a=yr['rows']
    print(y,len(a),sum(bool(r['cik']) for r in a),sum(bool(r['reports']) for r in a),sum(r['returns'].get(1,{}).get('early',0) for r in a))
print('missing exits',[(r['ticker'],h,m['date']) for yr in panel.values() for r in yr['rows'] for h,m in r['returns'].items() if m['m'] is None][:12])
print('unmapped', ' '.join(sorted(set(r['ticker'] for yr in panel.values() for r in yr['rows'] if not r['cik']))))
