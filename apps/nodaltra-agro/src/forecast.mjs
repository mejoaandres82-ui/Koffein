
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

const METHODS=Object.freeze(["naive","seasonal","mean3"]),HOLDOUT_MONTHS=12,MIN_TRAINING_MONTHS=24,REQUIRED_MONTHS=36;
function monthIndex(month){if(typeof month!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw new TypeError("Month must use YYYY-MM.");const p=month.split("-").map(Number);return p[0]*12+p[1]-1;}
function monthLabel(index){return String(Math.floor(index/12)).padStart(4,"0")+"-"+String(index%12+1).padStart(2,"0");}
function predictOne(method,h){if(method==="naive")return h[h.length-1];if(method==="seasonal")return h[h.length-12];return (h[h.length-1]+h[h.length-2]+h[h.length-3])/3;}
function forecastPath(method,history,horizon){const h=history.slice(),result=[];for(let i=0;i<horizon;i++){const value=predictOne(method,h);result.push(value);h.push(value);}return result;}
function mean(a){return a.length?a.reduce((x,y)=>x+y,0)/a.length:null;}
function percentile(a,p){const s=a.slice().sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.max(0,Math.ceil(p*s.length)-1))];}
/** Homogeneous monthly market series; selects on expanding-window validation and reserves 12 months for holdout. */
export function evaluateMonthlyForecast(rows,horizon=1){
 if(!Array.isArray(rows)||!Number.isInteger(horizon)||horizon<1||horizon>12)throw new TypeError("Invalid series or horizon.");
 const obs=rows.map(r=>{if(!r||typeof r!=="object"||!Number.isFinite(Number(r.value))||Number(r.value)<=0)throw new TypeError("Prices must be positive finite numbers.");return {month:r.month,index:monthIndex(r.month),value:Number(r.value)};});
 for(let i=1;i<obs.length;i++)if(obs[i].index<=obs[i-1].index)throw new TypeError("Months must be unique and ordered.");
 const missing=[];for(let i=1;i<obs.length;i++)for(let j=obs[i-1].index+1;j<obs[i].index;j++)missing.push(monthLabel(j));
 if(missing.length)return {status:"data_gap",observations:obs.length,missingMonths:missing.slice(0,24),required:REQUIRED_MONTHS};
 if(obs.length<REQUIRED_MONTHS)return {status:"insufficient_data",observations:obs.length,required:REQUIRED_MONTHS,minimumTrainingMonths:MIN_TRAINING_MONTHS,holdoutMonths:HOLDOUT_MONTHS};
 const values=obs.map(x=>x.value),split=values.length-HOLDOUT_MONTHS,errors={naive:[],seasonal:[],mean3:[]};
 for(let origin=12;origin+horizon<=split;origin++){const history=values.slice(0,origin);for(const m of METHODS){const path=forecastPath(m,history,horizon);errors[m].push(Math.abs(values[origin+horizon-1]-path[horizon-1]));}}
 const selectionScores=METHODS.map(method=>({method,mae:mean(errors[method]),folds:errors[method].length})).sort((a,b)=>a.mae-b.mae||METHODS.indexOf(a.method)-METHODS.indexOf(b.method));
 const selected=selectionScores[0].method,holdoutErrors={};
 for(const m of METHODS){const e=[];for(let origin=split;origin+horizon<=values.length;origin++){const path=forecastPath(m,values.slice(0,origin),horizon);e.push(Math.abs(values[origin+horizon-1]-path[horizon-1]));}holdoutErrors[m]=mean(e);}
 const naiveMae=holdoutErrors.naive,selectedMae=holdoutErrors[selected],band=percentile(errors[selected],.9);
 const future=forecastPath(selected,values,horizon).map((value,i)=>({month:monthLabel(obs[obs.length-1].index+i+1),value,lower:Math.max(0,value-band),upper:value+band}));
 return {status:"experimental",frequency:"monthly",method:selected,horizon,observations:obs.length,firstMonth:obs[0].month,lastMonth:obs[obs.length-1].month,
  selection:{scores:selectionScores,folds:selectionScores[0].folds},
  holdout:{months:HOLDOUT_MONTHS,forecastOriginFolds:Math.max(0,HOLDOUT_MONTHS-horizon+1),horizon,mae:selectedMae,naiveMae,skillVsNaive:naiveMae===0?null:1-selectedMae/naiveMae,byMethod:holdoutErrors},
  forecast:future,empiricalErrorBand:{absoluteErrorP90:band,calibration:"rolling-origin training errors",coverageGuarantee:false},
  warning:"Experimental. Model selection excludes the final 12-month holdout. The empirical band is not calibrated and has no coverage guarantee. This is a wholesale reference series, not a producer offer or guaranteed purchase price."};
}
