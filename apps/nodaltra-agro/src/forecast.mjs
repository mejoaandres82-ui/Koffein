// Monthly series only. No interpolation or future observations.
export function evaluateMonthlyForecast(rows, horizon=1) {
 if(!Array.isArray(rows)||!Number.isInteger(horizon)||horizon<1||horizon>12) throw Error("Invalid series or horizon");
 const values=rows.map((r,i)=>{
  if(!r||!/^\d{4}-(0[1-9]|1[0-2])$/.test(r.month)||!Number.isFinite(r.value)||r.value<=0) throw Error("Invalid observation");
  const [y,m]=r.month.split("-").map(Number), index=y*12+m-1;
  return {index,value:r.value};
 });
 for(let i=1;i<values.length;i++) if(values[i].index!==values[i-1].index+1) throw Error("Months must be consecutive and ordered");
 if(values.length<24+horizon) return {status:"insufficient_data",required:24+horizon};
 const v=values.map(r=>r.value), errors={naive:[],seasonal:[],mean3:[]};
 const predict=(method,history,h)=>method==="naive"?history.at(-1):method==="seasonal"?history[history.length-12+((h-1)%12)]:history.slice(-3).reduce((a,b)=>a+b,0)/3;
 for(let end=24;end+horizon<=v.length;end++){
  const history=v.slice(0,end), actual=v[end+horizon-1];
  for(const method of Object.keys(errors)) errors[method].push(Math.abs(actual-predict(method,history,horizon)));
 }
 const scores=Object.entries(errors).map(([method,e])=>({method,mae:e.reduce((a,b)=>a+b,0)/e.length,folds:e.length})).sort((a,b)=>a.mae-b.mae||a.method.localeCompare(b.method));
 const winner=scores[0], residuals=errors[winner.method].slice().sort((a,b)=>a-b);
 const q=residuals[Math.min(residuals.length-1,Math.ceil(.9*residuals.length)-1)];
 const estimate=predict(winner.method,v,horizon);
 return {status:"experimental",method:winner.method,horizon,estimate,interval:{lower:Math.max(0,estimate-q),upper:estimate+q},scores,warning:"Intervalo empírico sobre errores de selección; no es cobertura garantizada. Validar en periodo independiente."};
}
