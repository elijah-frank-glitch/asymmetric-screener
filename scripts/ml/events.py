"""Conditional annual risk of first SEC item 1.03 and subsequent share expansion.
A missing comparable 10-K never labels a dilution non-event. US issuers only."""
from train import *
from sklearn.metrics import roc_auc_score,average_precision_score
def ratio(a,b):
    return a/b if a is not None and b and b>0 else np.nan
def vector(r):
    a=r['a']
    debt=r['lt'] if r['lt']!=None else (r['nc']+(r['cur'] or 0)+(r['st'] or 0) if r['nc']!=None else None)
    liq=(r['ca']-r['cl']) if r['ca']!=None and r['cl']!=None else None
    data=[np.log(a/1e6),r['eq']/a,r['ni']/a,ratio(r['op'],a),ratio(r['cfo'],a),ratio(r['cash'],a),
          ratio(liq,a),ratio(debt,a),r['r']/a,ratio(r['ni'],r['r']),ratio(r['cl'],a),
          r['dilution'] if r['dilution']!=None else np.nan,r['ni']<0,r['eq']<0,r['sic']//100 in (10,12,13,29),r['sic']//10==283]
    return np.clip(data,[-1,-2,-2,-2,-2,0,-2,0,0,-2,0,-1,0,0,0,0],[17,1,1,1,1,1,1,3,5,1,3,2,1,1,1,1])
def outcome(r,name):
    if r['y']>=2026:return np.nan
    until=(r['y']+1)*10000+401
    if name=='bankruptcy':
        if r['eventdate']:assert int(r['eventdate'])>=r['y']*10000+401
        return float(bool(r['eventdate'] and int(r['eventdate'])<until))
    if r['next_dilution']==None or not r['next_filed'] or not r['next_period'] or r['next_period']<=r['period']:return np.nan
    if int(r['next_period'])//10000!=int(r['period'])//10000+1:return np.nan
    assert r['y']*10000+401<=int(r['next_filed'])<until
    return float(r['next_dilution']>=.20)
def score(tests):
    a=np.array(tests)
    y,p,b=a[:,:3].T
    order=np.argsort(-p,kind='stable')
    k=max(1,len(y)//10)
    bounds=[0,.002,.005,.01,.02,.05,.1,.2,.4,1.01]
    bins=[]
    for lo,hi in zip(bounds,bounds[1:]):
        m=(p>=lo)&(p<hi)
        if m.sum():bins.append(dict(n=int(m.sum()),forecast=round8(p[m].mean()),observed=round8(y[m].mean())))
    return dict(n=len(y),events=int(y.sum()),observed=round8(y.mean()),forecast=round8(p.mean()),
        brier=round8(np.mean((p-y)**2)),base=round8(np.mean((b-y)**2)),auc=round8(roc_auc_score(y,p)),
        precisionRecall=round8(average_precision_score(y,p)),topDecile=round8(y[order[:k]].mean()),bins=bins)
def fit_events():
    records=json.load(gzip.open(RAW/'us-events.json.gz','rt'))
    x=np.array([vector(r) for r in records],dtype=float)
    years=np.array([r['y'] for r in records])
    assert all(r['filed']<str(r['y'])+'0401' for r in records)
    index=json.loads((RAW/'tickers.json').read_text())['data']
    tickers={}
    for cik,name,sym,ex in index:
        if ex not in ('Nasdaq','NYSE','NYSE American','NYSE MKT','AMEX') or not sym:continue
        if cik not in tickers:tickers[cik]=sym
    live={}
    examples=[]
    stats={'asOf':'2026-04-01','coverageTo':'2026-10-26','through':'2027-03-31'}
    for name in ('bankruptcy','dilution'):
        y=np.array([outcome(r,name) for r in records])
        tests=[]
        folds=[]
        for t in range(2014,2027):
            fit=(years+1<t)&np.isfinite(y)
            eval_mask=years==t
            test=eval_mask & (np.isfinite(y) if t<2026 else True)
            train=x[fit]
            median=np.nanmedian(train,axis=0)
            median=np.nan_to_num(median)
            data=unpack(train,median)
            scale=data.std(axis=0);scale[scale<1e-8]=1.
            X=matrix(train,median,data.mean(axis=0),scale)
            Xtest=matrix(x[test],median,data.mean(axis=0),scale)
            clf=LogisticRegression(C=.025,max_iter=500,tol=1e-7).fit(X,y[fit])
            pr=clf.predict_proba(Xtest)[:,1]
            b=(y[fit].sum()+1)/(fit.sum()+2)
            assert np.isfinite(pr).all() and max(years[fit])+1<t
            if t<2026:
                tests.extend([[z,q,b] for z,q in zip(y[test],pr)])
                examples.extend([[name,t,records[k]['cik'],records[k]['adsh'],records[k]['filed'],z,q,b] for k,z,q in zip(np.where(test)[0],y[test],pr)])
                folds.append(dict(year=t,through=int(max(years[fit]))+1,n=int(test.sum()),censored=int(eval_mask.sum()-test.sum()),
                                    events=int(y[test].sum()),forecast=round8(pr.mean())))
            else:
                for k,q in zip(np.where(test)[0],pr):
                    r=records[k]
                    sym=tickers.get(r['cik'])
                    if not sym:continue
                    item=live.setdefault(sym,dict(cik=r['cik'],filed=r['filed'],adsh=r['adsh'],reported=r['eventdate']))
                    assert item['cik']==r['cik']
                    item[name]=round8(q)
        stats[name]=dict(**score(tests),folds=folds,censored=sum(a['censored'] for a in folds))
        print(name,{k:v for k,v in stats[name].items() if k not in ('folds','bins')})
    save(PKG/'sec-risk.json',dict(stats=stats,issuers=live))
    import csv
    (ROOT/'data/audit').mkdir(exist_ok=True)
    with (ROOT/'data/audit/events.csv').open('w',encoding='utf8',newline='') as f:
        w=csv.writer(f,delimiter=';')
        w.writerow(['Evento','Cohorte','CIK','Informe','Conocido','Resultado','Pronóstico','Base'])
        w.writerows(examples)
    print('Annual estimates',len(live))
if __name__=='__main__':fit_events()
