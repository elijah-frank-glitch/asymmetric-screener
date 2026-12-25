// Una fila solo depende del corte de entrada. Los estadísticos de imputación
// y escala se estiman fuera de esta función, exclusivamente en el entrenamiento.
const ok=Number.isFinite;
const clip=(x,a,b)=>ok(x)?Math.max(a,Math.min(b,x)):null;
export const variables=["Tamaño","Precio / ventas","Patrimonio / precio","Beneficio / precio","Flujo libre / precio",
  "Caja neta / precio","Margen bruto","Margen neto","Margen de flujo libre","ROE","ROA","ROIC","Crecimiento anual",
  "Crecimiento a cinco años","Distancia al mínimo","Rotación diaria","Deuda / patrimonio"];
export const sizes={micro:"Micro",small:"Small caps",mid:"Mid caps",large:"Grandes"};
export const sizeOf=x=>!(x>=1e8)?null:x<3e8?"micro":x<2e9?"small":x<1e10?"mid":"large";
export function features(D,i) {
  const v=k=>D.cols[k]?.[i];
  const m=v("mcap"),s=v("revenue"),nm=v("nm"),f=v("fcf_m");
  const ps=m>0&&s>0?m/s:null;
  return [
    clip(Math.log(m/1e9),-2.4,7.5),clip(ps>0?Math.log(ps):null,-3,4.6),clip(v("bm"),-1,3),
    clip(ok(nm)&&ps?nm/ps:null,-60,35),clip(D.fiscal?.[i]?.[2]??(ok(f)&&ps?f/ps:null),-80,55),
    clip(ok(v("net_cash"))?v("net_cash")/m:null,-3,1),clip(v("gm"),-50,100),clip(nm,-80,65),
    clip(f,-100,70),clip(v("roe"),-70,75),clip(v("roa"),-40,50),clip(v("roic"),-60,65),
    clip(v("rev_g"),-75,125),clip(v("rev_cagr5"),-35,75),
    clip(v("off_low"),0,275),clip(Math.log(v("liq_usd")/m),-11,-1),clip(v("de"),0,6)
  ].map(x=>x==null?null:+x.toPrecision(8));
}
export const targets=[2,3,5], horizons=[1,3,5];
export const bandNames=["<0,5×","0,5–1×","1–2×","2–3×","3–5×","≥5×"];
export const label=m=>[.5,1,2,3,5].filter(v=>m>=v).length;
export const tails=p=>[p[3]+p[4]+p[5],p[4]+p[5],p[5],p[0]+p[1],p[0]];
// La rentabilidad se mide antes de gastos para evaluar los eventos de mercado.
// El comparador de carteras aplica compra y venta en los dos extremos.
export const events=[x=>x>=2,x=>x>=3,x=>x>=5,x=>x<1,x=>x<.5];
export const netFactor=.9975**2;
