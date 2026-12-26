export const CLIMATE_PARAMETERS = Object.freeze([
 {code:"T2M",title:"Temperatura media a 2 m"},
 {code:"T2M_MAX",title:"Temperatura máxima a 2 m"},
 {code:"T2M_MIN",title:"Temperatura mínima a 2 m"},
 {code:"PRECTOTCORR",title:"Precipitación corregida"},
 {code:"RH2M",title:"Humedad relativa a 2 m"},
 {code:"WS2M",title:"Velocidad del viento a 10 m"},
 {code:"ALLSKY_SFC_SW_DWN",title:"Radiación solar descendente"}
]);
const BASELINE_START=1991,BASELINE_END=2020,RECENT_START=2021;

/** Parse NASA POWER monthly Point JSON and calculate same-month climatological anomalies. */
export function summarizePowerMonthly(payload){
 const source=payload?.properties?.parameter;
 const metadata=payload?.parameters||{};
 if(!source||typeof source!=="object")throw new TypeError("NASA POWER response does not contain properties.parameter.");
 const parameters=[];
 for(const definition of CLIMATE_PARAMETERS){
  const raw=source[definition.code];
  if(!raw||typeof raw!=="object")continue;
  const observations=[];
  for(const [key,value] of Object.entries(raw)){
   if(!/^\d{6}$/.test(key)||value===null||value===undefined||value==="")continue;
   const year=Number(key.slice(0,4)),month=Number(key.slice(4,6)),numeric=Number(value);
   if(month<1||month>12||!Number.isFinite(numeric)||numeric===-999)continue;
   observations.push({month:year+"-"+String(month).padStart(2,"0"),year,monthNumber:month,value:numeric});
  }
  observations.sort((a,b)=>a.month.localeCompare(b.month));
  if(!observations.length)continue;
  const climatology=Array.from({length:12},(_,i)=>{
   const monthNumber=i+1,baseline=observations.filter(x=>x.year>=BASELINE_START&&x.year<=BASELINE_END&&x.monthNumber===monthNumber);
   return {month:monthNumber,mean:baseline.length?baseline.reduce((sum,x)=>sum+x.value,0)/baseline.length:null,years:baseline.length};
  });
  const byMonth=new Map(climatology.map(x=>[x.month,x]));
  const recent=observations.filter(x=>x.year>=RECENT_START).map(x=>{
   const normal=byMonth.get(x.monthNumber);
   return {...x,normal:normal?.years>=20?normal.mean:null,normalYears:normal?.years||0,
    anomaly:normal?.years>=20?x.value-normal.mean:null};
  });
  const latest=recent.at(-1)||null,meta=metadata[definition.code]||{};
  parameters.push({code:definition.code,title:definition.title,longName:meta.longname||meta.longName||definition.title,
   units:meta.units||"Unidad no informada por NASA POWER",baseline:{startYear:BASELINE_START,endYear:BASELINE_END},
   climatology,recent:recent.slice(-12),latest});
 }
 if(!parameters.length)throw new TypeError("NASA POWER returned no usable monthly climate parameters.");
 const coordinates=payload?.geometry?.coordinates||payload?.features?.[0]?.geometry?.coordinates||null;
 return {source:"NASA POWER",community:"AG",period:{startYear:BASELINE_START,endYear:2025},
  baseline:{startYear:BASELINE_START,endYear:BASELINE_END,method:"calendar-month mean"},
  comparisonStartYear:RECENT_START,coordinates,parameters,
  disclaimer:"Historical gridded/reanalysis context, not a weather-station observation, current weather forecast, crop-specific risk assessment or yield prediction. Anomalies are differences from the 1991–2020 mean for the same calendar month."};
}

/** Consent must be an explicit boolean true; truthy strings or arrays are rejected. */
export function hasExplicitExternalProviderConsent(value){
 return value!==null && typeof value==="object" && !Array.isArray(value) && value.externalProviderConsent===true;
}
