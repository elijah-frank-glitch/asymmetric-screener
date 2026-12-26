// Independent challengers. No automatic allocations until independently validated.
const finite=Number.isFinite;
const cap=(x,a,b)=>Math.min(b,Math.max(a,x));
export const sectorLabels={
 bank:"Banca · patrimonio y ROE",air:"Aerolíneas · caja tras inversión",
 cycle:"Cíclicas · margen normalizado",software:"Software · caja por acción",
 bio:"Biotecnología · valor requerido de los proyectos",
};
export function sectorKey(name) {
 if(/^(Major|Regional|Savings) Banks$/.test(name))return "bank";
 if(name==="Airlines")return "air";
 if(/^(Semiconductors|Steel|Other Metals\/Minerals|Precious Metals|Coal|Integrated Oil|Oil & Gas Production|Oil Refining\/Marketing)$/.test(name))return "cycle";
 if(/^(Packaged Software|Internet Software\/Services)$/.test(name))return "software";
 if(/^(Biotechnology|Pharmaceuticals: Other)$/.test(name))return "bio";
 return null;
}
export function sectorCase(c,H){
 const key=sectorKey(c.industry);
 if(!key||!(H>0))return null;
 const header={key,title:sectorLabels[key]};
 const wait=note=>({...header,note,values:null});
 const run=(note,fn)=>({...header,note,values:[-1,0,1].map(s=>Math.max(0,fn(s)))});
 if(!(c.mcap>0))return wait("Sin capitalización válida.");
 if(key==="bank"){
   if(!(c.bm>0&&finite(c.roe)))return wait("Se requieren patrimonio positivo y ROE.");
   const payout=finite(c.payout)?cap(c.payout/100,0,1):.4;
   return run("ROE ajustado ±4 puntos. Coste de capital 11% ±2 puntos y crecimiento estable 2%. Payout "+Math.round(100*payout)+"%"+(!finite(c.payout)?" supuesto":"")+". Falta validar mora y solvencia regulatoria.",s=>{
     const roe=cap(c.roe/100+.04*s,-.2,.25), k=.11-.02*s;
     const growth=roe-Math.max(0,roe)*payout;
     const book=c.bm*(1+growth)**H;
     const dividends=c.bm*Math.max(0,roe)*payout*(growth===0?H:((1+growth)**H-1)/growth);
     return book*cap((roe-.02)/(k-.02),0,4)+dividends;
   });
 }
 if(!finite(c.net_cash))return wait("Falta conciliar caja y deuda.");
 const dilution=cap((c.shares_g3||0)/100,0,.3);
 if(key==="bio")return {...wait("Con caja neta constante, este es el valor total de los proyectos necesario para duplicar el capital. Faltan costes, probabilidades clínicas y fechas por proyecto."),required:Math.max(0,2*c.mcap*(1+dilution)**H-c.net_cash)};
 if(!(c.revenue>0))return wait("Faltan ventas.");
 const ratio=c.revenue/c.mcap;
 const dil=(s)=>(1+dilution+(s<0?.02:0))**H;
 const note=" Dilución anual "+(finite(c.shares_g3)?(100*dilution).toFixed(1)+"%":"0% supuesta")+" y dos puntos adicionales bajo estrés.";
 if(key==="cycle"){
   if(!finite(c.nm)||!finite(c.ind_nm))return wait("Faltan márgenes propios o de referencia.");
   const m=cap((c.nm+c.ind_nm)/200,-.1,.3);
   return run("Margen medio entre empresa y sector "+(m*100).toFixed(1)+"% ±4 puntos. Crecimiento 3% ±4 puntos y P/E de 9 a 15. Es una aproximación sin ciclo completo."+note,
     s=>ratio*(1.03+.04*s)**H*Math.max(0,m+.04*s)*(12+3*s)/dil(s));
 }
 if(!finite(c.fcf_m))return wait("Falta el flujo de caja libre.");
 if(key==="air"){
   const debt=Math.max(0,-c.net_cash/c.mcap);
   return run("Margen de caja ±3 puntos, crecimiento 2% ±3 puntos y múltiplo de caja de 6 a 12. La presión de deuda reduce el múltiplo. Verificar arrendamientos por separado."+note,
     s=>ratio*(1.02+.03*s)**H*Math.max(0,c.fcf_m/100+.03*s)*(9+3*s)/(1+.15*debt)/dil(s));
 }
 if(!finite(c.rev_g))return wait("Falta crecimiento interanual.");
 const g=cap((finite(c.rev_cagr5)?(c.rev_g+c.rev_cagr5)/2:c.rev_g)/100,-.08,.2);
 return run("Crecimiento inicial "+(100*g).toFixed(1)+"% ±5 puntos, converge al 3%."+(finite(c.rev_cagr5)?"":" Falta el historial de cinco años: usa solo el último año.")+" Margen de caja ±5 puntos y múltiplo de caja de 15 a 29. Revisar compensación en acciones."+note,s=>{
   let sales=ratio;
   for(let i=0;i<H;i++)sales*=(1.03+(g+.05*s-.03)*.75**i)**Math.min(1,H-i);
   return sales*Math.max(0,cap(c.fcf_m/100,-.1,.4)+.05*s)*(22+7*s)/dil(s);
 });
}
export function sectorInput(D,i){
 const c={industry:D.industries[D.industry[i]],ind_nm:D.indNM[D.industry[i]]};
 for(const key of ["mcap","revenue","bm","roe","payout","net_cash","nm","fcf_m","rev_g","rev_cagr5","shares_g3"]) c[key]=D.cols[key]?.[i];
 return c;
}
