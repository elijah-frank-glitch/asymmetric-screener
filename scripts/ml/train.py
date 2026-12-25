"""Walk-forward ordinals with portable inference. No securities or prices in release models."""
from pathlib import Path
import sys,os,json,hashlib,gzip
ROOT=Path(__file__).resolve().parents[2]
RAW=ROOT/'data/backtest/raw'
PKG=Path(__file__).parent
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['OMP_NUM_THREADS']='1'
os.environ['MKL_NUM_THREADS']='1'
sys.path.insert(0,str(RAW/'mlpkgs'))
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import ExtraTreesClassifier
import sklearn
SEED=721319
def save(path,obj):
    path.write_text(json.dumps(obj,separators=(',',':'),allow_nan=False,ensure_ascii=False)+'\n',encoding='utf8')
def round8(x):return float('%.9g'%x)
def vec(x):return [round8(y) for y in x]
def weights(groups):
    # Equal mass per training year and market, even as the number of listings varies.
    _,idx,counts=np.unique(groups,return_inverse=True,return_counts=True)
    return 300./counts[idx]
def unpack(x,median):
    missing=~np.isfinite(x)
    return np.column_stack([np.where(missing,median,x),missing.astype(float)])
def matrix(x,median,mu,scale):
    return np.clip((unpack(x,median)-mu)/scale,-5,5)
def dense(arr,classes):
    a=np.zeros((*arr.shape[:-1],6))
    a[...,classes]=arr
    return a
def tree(model):
    t=model.tree_
    out=[]
    for i in range(t.node_count):
        if t.children_left[i]<0:
            p=t.value[i,0]
            out.append(vec(p/p.sum()))
        else:
            out.append([int(t.feature[i]),float(t.threshold[i]),int(t.children_left[i]),int(t.children_right[i])])
    return out
class Ensemble:
    def __init__(self,x,y,w):
        self.median=np.array([np.nanmedian(v) if np.isfinite(v).any() else 0. for v in x.T])
        data=unpack(x,self.median)
        self.mu=np.average(data,axis=0,weights=w)
        self.scale=np.sqrt(np.average((data-self.mu)**2,axis=0,weights=w))
        self.scale[self.scale<1e-8]=1.
        X=matrix(x,self.median,self.mu,self.scale)
        self.log=LogisticRegression(C=.04,max_iter=500,tol=1e-7,solver='lbfgs').fit(X,y,sample_weight=w)
        self.etc=ExtraTreesClassifier(n_estimators=64,random_state=SEED,max_depth=5,min_samples_leaf=.008,
                    max_features=.6,criterion='gini',n_jobs=2).fit(X,y,sample_weight=w)
        self.classes=self.log.classes_
        assert np.array_equal(self.classes,self.etc.classes_) and len(self.classes)>2
        self.prior=(np.bincount(y,weights=w,minlength=6)+1)/(w.sum()+6.)
        self.mix=min(.92,w.sum()/(w.sum()+150.))
    def predict(self,x):
        X=matrix(x,self.median,self.mu,self.scale)
        logp=dense(self.log.predict_proba(X),self.classes)
        forest=dense(self.etc.predict_proba(X),self.classes)
        prob=self.mix*.5*(logp+forest)+(1-self.mix)*self.prior
        assert np.allclose(prob.sum(axis=1),1.) and np.min(prob)>0
        gap=np.abs(np.cumsum(logp-forest,axis=1)[:,[2,3,4,1,0]])*self.mix
        return prob,gap
    def serialize(self):
        return dict(median=self.median.tolist(),mu=self.mu.tolist(),scale=self.scale.tolist(),
            classes=self.classes.tolist(),prior=vec(self.prior),mix=self.mix,
            beta=[vec(x) for x in self.log.coef_],bias=vec(self.log.intercept_),
            trees=[tree(est) for est in self.etc.estimators_])
def fit():
    with gzip.open(RAW/'ml-input.json.gz','rt',encoding='utf8') as f:
        raw=json.load(f)
    samples=raw['periods']
    model={'version':'ml-2026.12.1','through':2026,'seed':SEED,'sklearn':sklearn.__version__,
           'variables':raw['variables'],'rawHashes':raw['rawHashes'],'models':{}}
    replay={'folds':[],'rawHashes':raw['rawHashes']}
    parity=[]
    for h in (1,3,5):
        H=str(h)
        for y in list(range(2012+h+1,2027-h))+[2027]:
            train=[p for p in samples if p['market'] in ('US','CN') and p['year']+h<y]
            test=[p for p in samples if p['year']==y and H in p['spy']]
            x=np.array([r['x'] for p in train for r in p['records']],dtype=float)
            groups=[p['market']+str(p['year']) for p in train for r in p['records']]
            outcomes=np.array([r['o'][H]['m'] for p in train for r in p['records']])
            assert len(outcomes)==len(x) and np.all(np.isfinite(outcomes)) and np.min(outcomes)>=0
            Y=np.searchsorted([.5,1.,2.,3.,5.],outcomes,side='right')
            learner=Ensemble(x,Y,weights(groups))
            meta={'h':h,'year':y,'training':sorted(set(groups)),'n':len(Y),'prior':vec(learner.prior),
                  'counts':np.bincount(Y,minlength=6).tolist(),'lastMaturity':max(p['year']+h for p in train)}
            if y==2027:
                # Production after the last maturity in 2026. No 2027 observation is read.
                model['models'][h]={**meta,**learner.serialize()}
                rng=np.random.default_rng(SEED)
                for market in ('US','CN','USX','IN'):
                    data=next(p['records'] for p in samples if p['market']==market and p['year']==2026)
                    cases=[data[i]['x'] for i in rng.choice(len(data),10,replace=False)]
                    prob,gap=learner.predict(np.array(cases,dtype=float))
                    parity.extend([dict(h=h,x=a,p=vec(b),d=vec(c)) for a,b,c in zip(cases,prob,gap)])
                print(h,'training',meta['n'],'classes',meta['counts'],'last maturity',meta['lastMaturity'],flush=True)
                continue
            for p in test:
                if not p['records']:continue
                X=np.array([r['x'] for r in p['records']],dtype=float)
                prob,gap=learner.predict(X)
                predictions=[[r['id'],vec(a),vec(b)] for r,a,b in zip(p['records'],prob,gap)]
                replay['folds'].append(dict(**meta,market=p['market'],predictions=predictions))
    save(PKG/'trained.json',model)
    save(RAW/'ml-parity.json',parity)
    with gzip.open(RAW/'ml-replay.json.gz','wt',encoding='utf8',compresslevel=3) as f:
        json.dump(replay,f,separators=(',',':'),allow_nan=False)
    print('Folds:',len(replay['folds']),'sklearn:',sklearn.__version__)
if __name__=='__main__':fit()
