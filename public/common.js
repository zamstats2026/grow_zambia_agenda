/* Shared reporting logic; missing records never become zero. */
const norm=s=>String(s??'').toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases={chiengi:'chienge',chifumunabuli:'chifunabuli',mushindano:'mushindamo',senga:'sengahill'};
const districtNorm=s=>aliases[norm(s)]||norm(s);
const nf=n=>n==null?'Not available':new Intl.NumberFormat('en-ZM',{maximumFractionDigits:2}).format(n);
const metricDefs=(i)=>[{key:'value',label:['Production','Production','Production','Production','Export revenue','Installed capacity','International arrivals','Production'][i],unit:BASE.indicators[i].unit},...([0,1,2].includes(i)?[{key:'planted',label:'Area planted',unit:'ha'},{key:'harvest',label:'Area to harvest',unit:'ha'},{key:'sales',label:'Expected sales',unit:'tonnes'},{key:'yieldPlanted',label:'Yield on planted area',unit:'t/ha',derived:['value','planted']},{key:'yieldHarvest',label:'Yield on harvested area',unit:'t/ha',derived:['value','harvest']},{key:'harvestRate',label:'Area to harvest',unit:'%',derived:['harvest','planted',100]},{key:'salesRate',label:'Sales / production',unit:'%',derived:['sales','value',100]}]:i===4?[{key:'zmw',label:'Export revenue',unit:'ZMW'},{key:'kg',label:'Export weight',unit:'kg'}]:i===7?[{key:'large',label:'Large-scale mining',unit:'tonnes'},{key:'processing',label:'Processing',unit:'tonnes'}]:[])];
const provinces=BASE.provinces.map(f=>({code:String(f.properties.PROV_CODE),name:f.properties.shapeName,feature:f})).sort((a,b)=>a.code.localeCompare(b.code));
const districtList=BASE.districts.map(f=>({code:String(f.properties.code),name:f.properties.name,province:provinces.find(p=>norm(p.name)===norm(f.properties.province))?.code,feature:f})).sort((a,b)=>a.code.localeCompare(b.code));
const locateProv=s=>provinces.find(p=>p.code===String(s).padStart(2,'0')||norm(p.name)===norm(s));
const locateDist=(p,s)=>districtList.find(d=>(!p||p===d.province)&&(d.code===String(s).padStart(4,'0')||districtNorm(s)===districtNorm(d.name)));
const baseRow=(level,province,district,metric,value)=>({level,province,district,metric,value});
const baseRelease=(i)=>{
 let d=BASE.indicators[i],rows=[];
 if(d.value!=null)rows.push(baseRow('national','','','value',d.value));
 if(i===0)for(const [name,value] of BASE.provinceValues){const p=locateProv(name);if(p)rows.push(baseRow('province',p.code,'','value',value))}
 if([0,1,2].includes(i)){
   for(const r of BASE.districtRecords.filter(x=>x.crop===i)){
     const p=locateProv(r.province),dis=locateDist(p?.code,r.district);
     if(!p||!dis)continue;
     for(const [metric,val] of Object.entries({value:r.production,planted:r.planted,harvest:r.harvest,sales:r.sales}))if(val!=null&&Number.isFinite(val))rows.push(baseRow('district',p.code,dis.code,metric,val));
   }
 }
 if(i===4||i===7){const rs=BASE.supplied[i===4?'beef':'copper'].filter(r=>r.year===2026&&r.month<=8);for(const m of (i===4?['zmw','kg']:['large','processing']))rows.push(baseRow('national','','',m,rs.reduce((n,r)=>n+Number(r[m]||0),0)))}
 // Historical geography for sugar and copper belongs to a different reference period; keep in a separate release.
 return {id:'original-'+i,indicator:i,period:d.period,period_end:['','','','','2026-08-31','2026-02-28','2025-12-31','2026-08-31'][i],basis:[0,1,2].includes(i)?'Season':i===4||i===7?'Year to date':i===5?'Point in time':'Annual',status:d.status||'Original reported figure',source:d.source,source_url:d.url,rows,original:true};
}
function extraReleases(i){return [];}
function summarize(release,metric,level,province='',district=''){
 const m=metricDefs(release.indicator).find(x=>x.key===metric);
 if(m?.derived){const [a,b,mult=1]=m.derived,x=summarize(release,a,level,province,district),y=summarize(release,b,level,province,district);return {value:x.value!=null&&y.value>0?x.value/y.value*mult:null,partial:x.partial||y.partial,source:'Calculated'}}
 const rows=release.rows||[];
 const direct=rows.find(r=>r.level===level&&r.province===province&&r.district===district&&r.metric===metric);
 if(direct)return {value:direct.value,partial:false,source:'Reported'};
 if(level==='district')return {value:null,partial:false,source:'Not provided'};
 const vals=level==='province'?districtList.filter(d=>d.province===province).map(d=>summarize(release,metric,'district',province,d.code)):provinces.map(p=>summarize(release,metric,'province',p.code,''));
 const valid=vals.filter(v=>v.value!==null);
 if(!valid.length)return {value:null,partial:false,source:'Not provided'};
 return {value:valid.reduce((s,v)=>s+v.value,0),partial:valid.length!==vals.length||valid.some(v=>v.partial),source:'Sum of available '+(level==='province'?'districts':'provinces')};
}
function parseCSV(str){
 const rows=[];let row=[],v='',quoted=false;
 for(let i=0;i<str.length;i++){const c=str[i];if(quoted){if(c==='"'&&str[i+1]==='"'){v+='"';i++}else if(c==='"')quoted=false;else v+=c}else if(c==='"'&&!v)quoted=true;else if(c===','){row.push(v);v=''}else if(c==='\n'){row.push(v);rows.push(row);row=[];v=''}else if(c!=='\r')v+=c}
 if(quoted)throw Error('Unclosed CSV quote.');if(v||row.length){row.push(v);rows.push(row)}
 return rows.filter(r=>r.some(x=>x.trim()));
}
function validate(input){
 const i=Number(input.indicator);if(!Number.isInteger(i)||i<0||i>7)throw Error('Select an indicator.');
 const period=String(input.period||'').trim(),end=String(input.period_end||''),basis=String(input.basis||''),source=String(input.source||'').trim(),status=String(input.status||'');
 if(!period||period.length>150||!/^\d{4}-\d{2}-\d{2}$/.test(end)||!Number.isFinite(Date.parse(end))||new Date(end).toISOString().slice(0,10)!==end||!['Annual','Year to date','Quarter','Month','Season','Point in time'].includes(basis)||!source||source.length>300||!['Final','Provisional','Estimate','Forecast'].includes(status))throw Error('Fill in a valid reporting period, date, basis, data status and source.');
 const table=parseCSV(String(input.csv||'').replace(/^\uFEFF/,''));
 if(!table.length||table[0].map(s=>s.trim().toLowerCase()).join(',')!=='level,province,district,metric,value')throw Error('The CSV header must be level,province,district,metric,value.');
 if(table.length>2000)throw Error('Maximum 1,999 data rows per release.');
 let rows=[],keys=new Set();const allowed=metricDefs(i).filter(m=>!m.derived).map(m=>m.key);
 for(let j=1;j<table.length;j++){
  if(table[j].length!==5)throw Error('Row '+(j+1)+': exactly five columns required.');
  let [level,p,d,m,value]=table[j].map(s=>s.trim());level=level.toLowerCase();m=m.toLowerCase();if(!value)continue;
  if(!allowed.includes(m))throw Error('Row '+(j+1)+': unknown metric '+m+'.');
  if(!['national','province','district','trader'].includes(level)||(level==='trader'&&i!==4)||(i>2&&['province','district'].includes(level)))throw Error('Row '+(j+1)+': invalid level for this indicator. Only the three crops accept province/district records.');
  let prov='',dis='';
  if(level==='province'||level==='district'){const p0=locateProv(p);if(!p0)throw Error('Row '+(j+1)+': unknown province '+p);prov=p0.code;if(level==='district'){let d0=locateDist(prov,d);if(!d0)throw Error('Row '+(j+1)+': district not found in this province: '+d);dis=d0.code}}
  if(level==='trader'){if(!d||d.length>100)throw Error('Row '+(j+1)+': enter trader name in district column.');dis=d}
  const n=Number(value);if(!Number.isFinite(n)||n<0||n>1e15)throw Error('Row '+(j+1)+': invalid nonnegative number; remove thousands commas.');
  const key=[level,prov,dis,m].join('|');if(keys.has(key))throw Error('Row '+(j+1)+': duplicate location and metric.');keys.add(key);rows.push(baseRow(level,prov,dis,m,n));
 }
 if(!rows.length)throw Error('Enter at least one numeric row.');
 if(i>2&&!rows.some(r=>r.level==='national'&&r.metric==='value'))throw Error('Enter the national value for this reporting period.');
 return {indicator:i,period,period_end:end,basis,status,source,rows};
}
function csvString(rows){const q=x=>'"'+String(x??'').replace(/"/g,'""')+'"';return 'level,province,district,metric,value\n'+rows.map(r=>[r.level,r.province,r.district,r.metric,r.value??''].map(q).join(',')).join('\n')}
