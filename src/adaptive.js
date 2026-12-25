import { PRESETS, projectScenario, scenarioProbs, ruinProb, summarizeScenarios } from "./model.js";
import { experts, expertFactors, profile, fitEvidence, clamp } from "./learning.js";
import historical from "./expert-evidence.json" with { type: "json" };

export const adaptivePreset = {
  name:"Adaptativo · retorno y riesgo", short:"Adaptativo",
  desc:"Combina cinco modelos según el negocio, el escenario y la evidencia histórica. El score refleja el múltiplo por acción y el riesgo de pérdida. Experimental.",
  weights:{}, params:{...PRESETS.adn.params},
};
export const strategies = { adaptive:adaptivePreset, ...PRESETS };
const valid=Number.isFinite;
const fit = new Map();
export function adaptiveContext(D,H,rank,training) {
  const h = [1,3,5,10].reduce((a,b)=>Math.abs(b-H)<Math.abs(a-H)?b:a);
  if(!fit.has(h)) fit.set(h,fitEvidence(historical.byHorizon[h]));
  return {h, factors:expertFactors(D,rank), evidence:training??fit.get(h)};
}

// Indicadores de revisión. Un buyback negativo no es una tasa de dilución:
// se trata como evidencia de financiación, jamás como aumento de acciones.
export function reviewFlags(c) {
  const reasons=[];
  if (!(c.mcap>0 && c.revenue>0)) reasons.push("Falta capitalización o ventas positivas");
  if (c.interm) {
    reasons.push("Intermediario financiero. Requiere valorar capital regulatorio, ROE y valor en libros");
    return reasons;
  }
  const debt = valid(c.net_cash) && c.mcap>0 ? -c.net_cash/c.mcap : null;
  if(c.rev_g>150 || c.rev_cagr5>100) reasons.push("Crecimiento extremo. Verificar cambios de perímetro y efecto de una base pequeña");
  if(valid(c.rev_fwd_g) && valid(c.rev_g) && Math.abs(c.rev_fwd_g-c.rev_g)>100) reasons.push("Previsión de ventas y ritmo actual separados por más de 100 puntos. Revisar moneda y período");
  if(c.bm<0 && (debt>1 || c.altman<0 || c.buyback < -10)) reasons.push("Patrimonio negativo junto con deuda o financiación de alto riesgo");
  if(debt>3 && ((valid(c.fcf_m) && c.fcf_m<=0) || (valid(c.altman) && c.altman<1.8))) reasons.push("Deuda neta superior a 3× la capitalización con tensión financiera");
  if(c.buyback < -25 || c.shares_g3>20) reasons.push("Financiación con acciones o dilución extrema. Verificar el capital por acción");
  if(c.nm>0 && !(c.pe>0) && c.revenue*c.nm/100 > c.mcap/3) reasons.push("P/E implícito inferior a 3 sin P/E observado. Conciliar utilidad recurrente");
  if(c.fcf_yield>25 && c.nm>0 && c.fcf_m>2*c.nm) reasons.push("Flujo libre elevado que supera el doble del beneficio. Comprobar su recurrencia");
  if(c.fcf_yield>60 || c.fcf_m>100) reasons.push("Flujo libre atípico. Revisar circulante, extraordinarios y capitalización");
  if(c.nm>0 && c.pe>0 && Math.abs(Math.log(c.pe*c.nm*c.revenue/(100*c.mcap)))>Math.log(3)) reasons.push("P/E y utilidad por capitalización difieren más de 3×");
  if(c.nm>10 && valid(c.om) && c.nm>c.om+10) reasons.push("Posible ingreso extraordinario superior a 10 puntos de margen");
  if(c.infl>=15) reasons.push("Alta inflación. Falta una trayectoria de divisa verificable para estimar el retorno en USD");
  if(!valid(c.nm) || !valid(c.net_cash) || !valid(c.fcf_m)) reasons.push("Cobertura incompleta de utilidad, caja neta o flujo libre");
  return reasons;
}

function mix(prior, adjustment) {
  const mass=prior.map((x,j)=>x*adjustment[j]);
  const sum=mass.reduce((a,b)=>a+b,0);
  return mass.map(x=>x/sum);
}
const paramKeys = Object.keys(PRESETS.adn.params);
const boundaries = {gT:[0,8],peCap:[15,80],persistBase:[.3,.9],persistQual:[0,.5],marginSpeed:[.05,.6],marketAnchor:[0,1],shrink:[0,.8],convSpeed:[.05,1],bullScale:[.5,2],bearScale:[.5,2]};

export function adaptiveEvaluation(D,i,c,H,params,ctx,withPaths=false) {
  if(!(c.mcap>0 && c.revenue>0) || c.interm) return null;
  const evidence=ctx.evidence[profile(D.cols,i)];
  const debt=valid(c.net_cash)?clamp(-c.net_cash/c.mcap,0,4):1;
  const fragile=clamp(debt/4 + (c.fcf_m<0?.2:0) + (c.bm<0?.4:0)
    + (valid(c.altman)&&c.altman<1.8?.15:0) + (c.buyback< -5?.12:0) + (1-c.conf)*.25,0,1);
  const expansion=clamp((c.rev_g||0)/35,0,1)*clamp((c.gm||0)/50,0,1);
  const growth=(c.rd_rev>5 || expansion>.45);
  const profileName=c.cyc?"Negocio cíclico":growth?"Crecimiento e innovación":c.fin?"Servicios financieros":c.gm<20?"Margen reducido":"Operación diversificada";
  const paths={}, explanations={};
  // Las ponderaciones históricas son una distribución previa. Los ajustes
  // por ciclo, economía unitaria y cobertura son supuestos explícitos.
  for (const sc of ["base","bear","bull"]) {
    const stress=sc==="bear"?params.bearScale:sc==="bull"?-params.bullScale:0;
    const logAdj=[
      .5*Number(c.cyc)+.35*stress+.3*Number(c.fcf_m>0),
      .8*fragile+.5*stress+.4*c.quality,
      .5*Number(c.roic>12)+.3*Number(c.rev_cagr5>8)-.25*stress-.35*fragile,
      1.2*expansion+.45*Number(growth)-.8*stress-1.1*fragile-.6*Number(c.cyc),
      .2*Number(c.cyc)+.2*fragile,
    ];
    const adjust=logAdj.map((v,j)=>Math.exp(v)*(.12+.88*ctx.factors[j].coverage[i]**2));
    const weights=ctx.fixed ? experts.map(()=>1/experts.length) : mix(evidence.mean,adjust);
    const P={inflAdj:params.inflAdj, adaptive:true, fragile};
    for(const key of paramKeys) {
      let v=0;
      for(let j=0;j<weights.length;j++) v+=weights[j]*PRESETS[experts[j]].params[key];
      P[key]=clamp(v+params[key]-adaptivePreset.params[key],...boundaries[key]);
    }
    const factorScore=weights.reduce((s,w,j)=>s+w*ctx.factors[j].score[i],0);
    paths[sc]=projectScenario(c,H,P,sc);
    explanations[sc]={weights,factorScore};
    if(withPaths) {
      const simulations=evidence.samples.map(r=>mix(r,adjust));
      explanations[sc].ranges=experts.map((_,j)=>{
        const a=simulations.map(row=>row[j]).sort((a,b)=>a-b);
        return [a[Math.floor(.1*a.length)],a[Math.floor(.9*a.length)]];
      });
      explanations[sc].params=P;
    }
  }
  // Se conserva el caso central y se acotan cruces de las ramas por saltos
  // de valoración (beneficio positivo frente a pérdidas).
  let crossed=false;
  for(let t=0;t<paths.base.length;t++){
    const base=paths.base[t];
    if(paths.bear[t]>base || paths.bull[t]<base) crossed=true;
    paths.bear[t]=Math.min(paths.bear[t],base);
    paths.bull[t]=Math.max(paths.bull[t],base);
  }
  const ruin=clamp(1-(1-ruinProb(c,H))*Math.exp(-.045*H*fragile),.01,.75);
  const probs=scenarioProbs(explanations.base.factorScore,ruin);
  const result=summarizeScenarios(paths,H,probs,withPaths);
  // El múltiplo incorpora el precio de entrada. La utilidad logarítmica
  // limita el efecto de las colas. El score nunca realimenta el escenario.
  const annualLog=.7*result.elog+.3*Math.log(result.E)/H;
  const edge=annualLog-Math.log(1.03)-.06*fragile-.12*(1-c.conf);
  result.score=1/(1+Math.exp(-10*edge));
  if(withPaths) result.adaptive={explanations,profileName,fragile,crossed,evidence,h:ctx.h,annualLog,edge};
  return result;
}
