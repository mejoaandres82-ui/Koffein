
export const FORECASTABLE_MARKET_SERIES = Object.freeze({
 sourceCode:"SNIIM_QRO",
 productCategory:"frutas_hortalizas",
 currency:"MXN",
 unit:"MXN/kg"
});

/** Keep price forecasting on the single product-market-unit domain with verified semantics. */
export function isForecastableMarketSeries(value) {
 return value!==null && typeof value==="object" && !Array.isArray(value)
  && value.sourceCode===FORECASTABLE_MARKET_SERIES.sourceCode
  && value.productCategory===FORECASTABLE_MARKET_SERIES.productCategory
  && value.currency===FORECASTABLE_MARKET_SERIES.currency
  && value.unit===FORECASTABLE_MARKET_SERIES.unit;
}

const METHODS=Object.freeze(["naive","seasonal","mean3"]);
const HOLDOUT_MONTHS=12,MIN_TRAINING_MONTHS=24,MIN_SELECTION_FOLDS=6;
function monthIndex(month){if(typeof month!=="string"||!/^\\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new TypeError("Month must use YYYY-MM.");const p=month.split("-").map(Number);return p[0]*12+p[1]-1;}
function monthLabel(index){return String(Math.floor(index/12)).padStart(4,"0")+"-"+String(index%12+1).padStart(2,"0");}
function predictOne(method,h){if(method==="naive")return h[h.length-1];if(method==="seasonal")return h[h.length-12];return (h[h.length-1]+h[h.length-2]+h[h.length-3])/3;}
function forecastPath(method,history,horizon){const h=history.slice(),result=[];for(let i=0;i<horizon;i++){const value=predictOne(method,h);result.push(value);h.push(value);}return result;}
function mean(a){return a.length?a.reduce((x,y)=>x+y,0)/a.length:null;}
function percentile(a,p){const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.max(0,Math.ceil(p*s.length)-1))];}
function requiredObservations(horizon){return MIN_TRAINING_MONTHS+MIN_SELECTION_FOLDS+HOLDOUT_MONTHS+horizon-1;}

/**
 * Homogeneous monthly market series. Selects a baseline by expanding-window
 * multi-step MAE across at least six origins with a 24-month minimum history.
 * The most recent 12 months are never used for model selection.
 */
export function evaluateMonthlyForecast(rows,horizon=1){
 if(!Array.isArray(rows)||!Number.isInteger(horizon)||horizon<1||horizon>12)throw new TypeError("Invalid series or horizon.");
 const required=requiredObservations(horizon);
 const obs=rows.map(r=>{
  if(!r||typeof r!=="object"||!Number.isFinite(Number(r.value))||Number(r.value)<=0)throw new TypeError("Prices must be positive finite numbers.");
  return {month:r.month,index:monthIndex(r.month),value:Number(r.value)};
 });
 for(let i=1;i<obs.length;i++)if(obs[i].index<=obs[i-1].index)throw new TypeError("Months must be unique and ordered.");
 const missing=[];
 for(let i=1;i<obs.length;i++)for(let j=obs[i-1].index+1;j<obs[i].index;j++)missing.push(monthLabel(j));
 if(missing.length)return {status:"data_gap",observations:obs.length,missingMonths:missing.slice(0,24),required,horizon};
 if(obs.length<required)return {status:"insufficient_data",observations:obs.length,required,horizon,
  minimumTrainingMonths:MIN_TRAINING_MONTHS,minimumSelectionFolds:MIN_SELECTION_FOLDS,holdoutMonths:HOLDOUT_MONTHS};
 const values=obs.map(x=>x.value),split=values.length-HOLDOUT_MONTHS;
 const trainingErrors=Object.fromEntries(METHODS.map(m=>[m,[]]));
 let selectionFolds=0;
 for(let origin=MIN_TRAINING_MONTHS;origin+horizon<=split;origin++){
  selectionFolds++;
  for(const method of METHODS){
   const path=forecastPath(method,values.slice(0,origin),horizon);
   for(let step=0;step<horizon;step++)trainingErrors[method].push(Math.abs(values[origin+step]-path[step]));
  }
 }
 const selectionScores=METHODS.map(method=>({method,mae:mean(trainingErrors[method]),folds:selectionFolds,evaluationPoints:trainingErrors[method].length}))
  .sort((a,b)=>a.mae-b.mae||METHODS.indexOf(a.method)-METHODS.indexOf(b.method));
 const selected=selectionScores[0].method,holdoutErrors=Object.fromEntries(METHODS.map(m=>[m,[]]));
 let holdoutFolds=0;
 for(let origin=split;origin+horizon<=values.length;origin++){
  holdoutFolds++;
  for(const method of METHODS){
   const path=forecastPath(method,values.slice(0,origin),horizon);
   for(let step=0;step<horizon;step++)holdoutErrors[method].push(Math.abs(values[origin+step]-path[step]));
  }
 }
 const holdoutMae=Object.fromEntries(METHODS.map(m=>[m,mean(holdoutErrors[m])]));
 const naiveMae=holdoutMae.naive,selectedMae=holdoutMae[selected],band=percentile(trainingErrors[selected],.9);
 const future=forecastPath(selected,values,horizon).map((value,i)=>({month:monthLabel(obs[obs.length-1].index+i+1),value,lower:Math.max(0,value-band),upper:value+band}));
 return {status:"experimental",frequency:"monthly",method:selected,horizon,observations:obs.length,
  firstMonth:obs[0].month,lastMonth:obs[obs.length-1].month,
  selection:{scores:selectionScores,folds:selectionFolds,minimumTrainingMonths:MIN_TRAINING_MONTHS,minimumFolds:MIN_SELECTION_FOLDS,metric:"multi-step MAE across every forecast month"},
  holdout:{months:HOLDOUT_MONTHS,forecastOriginFolds:holdoutFolds,evaluationPoints:holdoutErrors[selected].length,
   horizon,mae:selectedMae,naiveMae,skillVsNaive:naiveMae===0?null:1-selectedMae/naiveMae,byMethod:holdoutMae},
  forecast:future,
  empiricalErrorBand:{absoluteErrorP90:band,calibration:"expanding-window training errors across all forecast steps",coverageGuarantee:false},
  warning:"Experimental. Selection uses at least six expanding-window origins with at least 24 months of history. The final 12 calendar months are excluded from selection and used only for holdout evaluation. The empirical error band is not calibrated and has no coverage guarantee. This is a wholesale reference series, not a producer offer or guaranteed purchase price."};
}
