import {METRICS} from "../metrics.mjs";
import {CORE_IDS} from "../../src/engine.js";
import assert from "node:assert/strict";
const ok=Number.isFinite;
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
function classify(sic){
 if(sic>=6020&&sic<=6036)return "Major Banks";
 if(sic>=6000&&sic<6800)return "Financial Conglomerates";
 if(sic===4512)return "Airlines";
 if(sic===3674)return "Semiconductors";
 if(sic>=1000&&sic<1100)return "Other Metals/Minerals";
 if(sic>=1200&&sic<1300)return "Coal";
 if(sic===1311)return "Oil & Gas Production";
 if(sic===2911)return "Oil Refining/Marketing";
 if(sic===3312)return "Steel";
 if(sic===7372)return "Packaged Software";
 if(sic===7370||sic===7374)return "Internet Software/Services";
 if(sic===2836)return "Biotechnology";
 return "SIC "+(sic?Math.floor(sic/100):"s/d");
}
function metrics(row) {
 const [f,p,,p3,,p5]=row.reports;
 if(!f)return {};
 const r=f.r,m=f.sh*row.price;
 const debt=ok(f.lt)?f.lt:ok(f.nc)?f.nc+(f.cur||0)+(f.st||0):null;
 const gp=f.gp??(ok(f.cost)&&r>0?r-f.cost:null);
 const profit=f.common??f.ni;
 const fcf=ok(f.cfo)&&ok(f.cap)?f.cfo-f.cap:null;
 const pct=(v,d)=>ok(v)&&d>0?100*v/d:null;
 const g=(v,d)=>ok(v)&&d>0?100*(v/d-1):null;
 if(!(m>=1e6&&row.price>0)||r>0&&(m/r<.005||m/r>1000)||profit>m||fcf>1.5*m||fcf< -3*m)return {};
 const ebitda=ok(f.op)?f.op+(f.da||0):null;
 const net_cash=ok(f.cash)&&ok(debt)?f.cash-debt:null;
 const rev_g=g(r,p?.r);
 const shares=(x,h)=>x?.sh>0&&f.sh>0&&f.sh/x.sh<2&&f.sh/x.sh>.5?100*((f.sh/x.sh)**(1/h)-1):null;
 const prevEB=ok(p?.op)?p.op+(p.da||0):null;
 const liab=f.a>0&&ok(f.eq)?f.a-f.eq:null;
 return {
   revenue:r,mcap:m,liq_usd:row.liq,rev_g,rev_cagr5:p5?.r>0&&r>0?100*((r/p5.r)**.2-1):null,
   gm:pct(gp,r),om:pct(f.op,r),nm:pct(profit,r),fcf_m:pct(fcf,r),ebitda_m:pct(ebitda,r),
   roic:ok(debt)&&ok(f.eq)?pct(profit,f.eq+debt):null,roa:pct(profit,f.a),roe:pct(profit,f.eq),
   rd_rev:pct(f.rd,r),net_cash,div_yield:pct(f.div,m),buyback:pct(f.bb,m),
   ps:r>0?m/r:null,pe:profit>0?m/profit:null,ev_ebitda:ebitda>0&&ok(net_cash)?(m-net_cash)/ebitda:null,
   fcf_yield:pct(fcf,m),bm:ok(f.eq)?f.eq/m:null,de:ok(debt)&&f.eq>0?debt/f.eq:null,
   invest_gap:p?.a>0&&f.a>0&&prevEB>0&&ok(ebitda)?g(f.a,p.a)-Math.max(-100,Math.min(300,g(ebitda,prevEB))):null,
   rule40:ok(rev_g)&&ok(fcf)&&r>0?rev_g+pct(fcf,r):null,gp_assets:pct(gp,f.a),gp_g:g(gp,p?.gp),payout:pct(f.div,profit),
   altman:[f.ca,f.cl,f.re,f.op,r].every(ok)&&f.a>0&&liab>0?(1.2*(f.ca-f.cl)+1.4*f.re+3.3*f.op+r)/f.a+.6*m/liab:null,
   runway:fcf<0&&ok(f.cash)?f.cash/-fcf:null,off_low:row.above>0?100*(row.above-1):null,
   shares_g1:shares(p,1),shares_g3:shares(p3,3)
 };
}
export function snapshot(yr) {
 const seen=new Set(), rows=[];
 for(const row of yr.rows){
   const f=row.reports[0];
   if(!f||seen.has(f.cik))continue;
   assert(row.reports.every(x=>!x||x.cik===row.cik&&x.filed<yr.date.slice(0,4)+"0401"));
   const vals=metrics(row);
   if(!vals.mcap)continue;
   seen.add(f.cik);
   rows.push({...row,vals,industry:classify(f.sic)});
 }
 const n=rows.length,industries=[...new Set(rows.map(x=>x.industry))];
 const fields=[...new Set([...CORE_IDS,"roe","payout"])];
 const cols=Object.fromEntries(fields.map(k=>[k,rows.map(x=>x.vals[k]??null)]));
 const indNM=industries.map(name=>{
   const a=rows.filter(x=>x.industry===name&&ok(x.vals.nm)&&x.vals.nm>0&&x.vals.nm<60).map(x=>x.vals.nm);
   return a.length>=5?median(a):7;
 });
 const D={n,cols,dirs:Object.fromEntries(METRICS.map(m=>[m.id,m.better||1])),common:new Uint8Array(n).fill(1),
   industry:rows.map(x=>industries.indexOf(x.industry)),industries,indNM,country:new Uint8Array(n),countries:["United States"],
   sector:rows.map(r=>Number(/Banks|Financial/.test(r.industry))),sectors:["Other","Finance"]};
 return {D,rows};
}
