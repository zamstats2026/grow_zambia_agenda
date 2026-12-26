const $=id=>document.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let selected=0,releases=[],active=null,province='',district='',metric='value',lastSig='',loading=0,view='map';
$('indicators').innerHTML=BASE.indicators.map((d,i)=>'<button class="indicator" aria-pressed="'+(i===0)+'" onclick="choose('+i+')"><img alt="" src="'+BASE.pictures[i]+'"><b>'+esc(d.name)+'</b></button>').join('');
$('prov-filter').innerHTML='<option value="">All provinces</option>'+provinces.map(p=>'<option value="'+p.code+'">'+esc(p.name)+'</option>').join('');
function choose(i){selected=i;view=i<3?'map':'trend';$('trend-basis').value=(i===4||i===7?'Month':baseRelease(i).basis);province=district='';metric='value';$('prov-filter').value='';$('map-mode').value='province';$('geo-search').value='';$('indicators').querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',j===i));releases=[baseRelease(i),...extraReleases(i)];active=releases[0];lastSig='';setOptions();paint();sync(true)}
function setOptions(){const previous=active?.id;$('release').innerHTML=releases.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.period)+(r.original?' (original)': ' · '+esc(r.status))+'</option>').join('');active=releases.find(r=>String(r.id)===String(previous))||releases[0];$('release').value=active.id;$('metric').innerHTML=metricDefs(selected).map(m=>'<option value="'+m.key+'">'+esc(m.label+' ('+m.unit+')')+'</option>').join('');$('metric').value=metric}
async function sync(force=false){const i=selected,token=++loading;try{let r=await fetch('/api/data?indicator='+i,{cache:'no-store'});if(!r.ok)throw Error();let j=await r.json();if(token!==loading||i!==selected)return;let sig=JSON.stringify(j.releases.map(x=>x.id));let prevLatest=releases[0]?.id,wasLatest=String(active?.id)===String(prevLatest);if(force||sig!==lastSig){lastSig=sig;let prev=active?.id;releases=[...j.releases,baseRelease(i),...extraReleases(i)].sort((a,b)=>{const key=r=>r.period_end||(r.original&&i<3?'2026-06-30':'');return key(b).localeCompare(key(a))||(Number(b.id)||0)-(Number(a.id)||0)});active=(wasLatest||!prev)?releases[0]:releases.find(x=>String(x.id)===String(prev))||releases[0];if(i>2&&wasLatest&&(!active.original||(i!==4&&i!==7)))$('trend-basis').value=active.basis;setOptions();paint()}$('connection').textContent='Connected to shared database · '+(j.releases.length?'Latest releases available':'Original dashboard figures')+' · checks every 15 seconds'}catch(e){if(token===loading)$('connection').textContent='Connection unavailable · showing last loaded figures'}}
function releaseChanged(){active=releases.find(r=>String(r.id)===$('release').value)||releases[0];paint()}
function currentMetric(){return $('metric').value||'value'}
function setProvince(p){province=p;district='';$('prov-filter').value=p;$('map-mode').value=p?'district':'province';paint()}
function changeMode(){if($('map-mode').value==='province'){province=district='';$('prov-filter').value=''}paint()}
function resetMap(){province=district='';$('map-mode').value='province';$('prov-filter').value='';paint()}
function valueLabel(a){return a.value==null?'Not available':nf(a.value)+(a.partial?' (partial)':'')}
function setView(next){
 const available={map:selected<3,table:selected<3,trend:true,detail:selected===4||selected===7};
 view=available[next]?next:(selected<3?'map':'trend');
 for(const [key,id] of Object.entries({map:'geographic-map',table:'geographic-table',trend:'trend-view',detail:'more-detail'})){
  $('tab-'+key).classList.toggle('hide',!available[key]);
  $('tab-'+key).setAttribute('aria-pressed',String(view===key));
  $(id).classList.toggle('hide',view!==key);
 }
 // Show map-specific filters only for the geographical views; retain selection for trends.
 for(const id of ['map-control','province-control'])$(id).classList.toggle('hide',selected>=3);
}
function paint(){if(!active)return;metric=currentMetric();const d=BASE.indicators[selected],national=summarize(active,'value','national'),pct=national.value==null||national.partial?null:national.value/d.target*100;
 $('summary').innerHTML='<div><div class="kicker">National figure · '+esc(d.name)+'</div><div class="value">'+esc(valueLabel(national))+'</div><small>'+esc(d.unit+' · '+active.period)+'</small></div><div><div class="kicker">Agenda target</div><div class="value">'+nf(d.target)+'</div><small>'+esc(d.unit)+'</small></div><div><div class="kicker">Share of target</div><div class="value">'+(pct==null?'Not available':pct.toFixed(1)+'%')+'</div><div class="track"><i style="width:'+Math.min(100,pct??0)+'%"></i></div><small>'+esc(national.partial?'Incomplete coverage; target share not calculated':active.status)+'</small></div>';
 $('report-meta').innerHTML='<b>'+esc(active.period)+'</b> · '+esc(active.basis+' · '+active.status)+' · Source: '+esc(active.source)+(active.source_url?.startsWith('https://')?' · <a target="_blank" rel="noopener" href="'+esc(active.source_url)+'">Source link</a>':'')+(active.published_at?' · Published '+esc(active.published_at.slice(0,10)):'');
 const geographic=selected<3;
 
 $('trend-control').classList.toggle('hide',geographic);
 if(geographic){paintMap();paintTable()}paintTrend();paintHistory();paintDetail();setView(view)
}
function areas(){const mode=$('map-mode').value;return mode==='province'?provinces.map(p=>({code:p.code,name:p.name,province:p.code,feature:p.feature,level:'province',s:summarize(active,metric,'province',p.code)})):districtList.filter(d=>!province||d.province===province).map(d=>({...d,level:'district',s:summarize(active,metric,'district',d.province,d.code)}))}
function featuresBounds(list){let x1=1000,x2=-1000,y1=1000,y2=-1000;for(const a of list){for(const poly of (a.feature.geometry.type==='Polygon'?[a.feature.geometry.coordinates]:a.feature.geometry.coordinates)){for(const ring of poly)for(const [x,y] of ring){x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y)}}}return [x1,x2,y1,y2]}
function paintMap(){let list=areas(),vals=list.map(x=>x.s.value).filter(v=>v!=null),max=Math.max(...vals,1),[x1,x2,y1,y2]=featuresBounds(list);const aspect=.965, ww=680,hh=440,k=Math.min((ww-35)/((x2-x1)*aspect),(hh-35)/(y2-y1)),ox=(ww-(x2-x1)*aspect*k)/2,oy=(hh-(y2-y1)*k)/2;const xy=([x,y])=>[ox+(x-x1)*aspect*k,oy+(y2-y)*k];const path=a=>(a.feature.geometry.type==='Polygon'?[a.feature.geometry.coordinates]:a.feature.geometry.coordinates).map(poly=>poly.map(r=>r.map((p,i)=>{const [x,y]=xy(p);return (i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)}).join('')+'Z').join('')).join('');
 const fill=v=>{if(v==null)return '#d9dedf';let t=Math.pow(v/max,.7);return 'rgb('+[255+(167-255)*t,240+(71-240)*t,223+(8-223)*t].map(Math.round).join(',')+')'};
 let showLabels=list.length<=18;let svg='<svg viewBox="0 0 680 440" role="img" aria-label="Zambia thematic map">'+list.map(a=>{let l=a.feature.properties.labelPoint||a.feature.properties.label;let color=fill(a.s.value);let marked=(a.level==='district'&&district===a.code)||(a.level==='province'&&province===a.code);return '<path tabindex="0" role="button" class="region '+(marked?'chosen':'')+'" fill="'+color+'" fill-rule="evenodd" d="'+path(a)+'" data-geocode="'+a.code+'" onclick="pickArea(\''+a.code+'\')" onkeydown="if(event.key===\'Enter\')pickArea(\''+a.code+'\')"><title>'+esc(a.name+': '+valueLabel(a.s))+'</title></path>'+(showLabels&&l?'<text pointer-events="none" x="'+xy(l)[0]+'" y="'+xy(l)[1]+'" text-anchor="middle" font-size="'+(list.length<=10?13:10)+'" font-weight="600" fill="#24352c" stroke="#fff" stroke-width="2" paint-order="stroke">'+esc(a.name.replace('NORTHWESTERN','North-Western'))+'</text>':'')}).join('')+'<g transform="translate(640,21)" fill="#253128"><path d="M0 0 L-7 25 L0 19 L7 25Z"/><text x="0" y="-3" text-anchor="middle" font-size="13">N</text></g></svg>';
 $('map').innerHTML=svg;let mode=$('map-mode').value,p=provinces.find(x=>x.code===province);$('map-title').textContent=(mode==='province'?'Zambia by province':p?p.name+' districts':'Zambia by district')+' · '+metricDefs(selected).find(x=>x.key===metric).label;$('rank-title').textContent=mode==='province'?'Provincial ranking':'District ranking';
 let area=list.find(a=>a.code===district)||list.find(a=>a.code===province);$('selected-area').innerHTML=area?'<h3>'+esc(area.name)+'</h3><b>'+esc(valueLabel(area.s))+'</b> '+esc(metricDefs(selected).find(x=>x.key===metric).unit)+'<p class="muted">'+esc(area.s.source)+'</p>':'<b>'+list.filter(a=>a.s.value!=null).length+' of '+list.length+'</b> areas with figures';
 $('rank').innerHTML=[...list].sort((a,b)=>(b.s.value??-1)-(a.s.value??-1)).map(a=>'<div class="rankrow" tabindex="0" role="button" onclick="pickArea(\''+a.code+'\')" onkeydown="if(event.key===\'Enter\')pickArea(\''+a.code+'\')"><span>'+esc(a.name)+'</span><div class="bar"><span style="width:'+(a.s.value==null?0:Math.max(0,a.s.value/max*100))+'%"></span></div><strong>'+esc(valueLabel(a.s))+'</strong></div>').join('')
}
function pickArea(code){if($('map-mode').value==='province')setProvince(code);else{district=code;paintMap();paintTable()}}
function tableRows(){const q=$('geo-search').value.trim().toLowerCase();return areas().filter(a=>(!q||a.name.toLowerCase().includes(q))&&(!district||a.code===district))}
function paintTable(){let rows=tableRows(),ms=metricDefs(selected),isDistrict=$('map-mode').value==='district';$('table-title').textContent=(isDistrict?'District':'Province')+' data · '+rows.length+' area(s)';$('table').innerHTML='<table><thead><tr><th>'+ (isDistrict?'District':'Province')+'</th>'+(isDistrict?'<th>Province</th>':'')+ms.map(m=>'<th>'+esc(m.label+' ('+m.unit+')')+'</th>').join('')+'</tr></thead><tbody>'+rows.map(a=>'<tr><td>'+esc(a.name)+'</td>'+(isDistrict?'<td>'+esc(provinces.find(p=>p.code===a.province)?.name)+'</td>':'')+ms.map(m=>'<td class="num">'+esc(valueLabel(summarize(active,m.key,a.level,a.province,a.level==='district'?a.code:'')))+'</td>').join('')+'</tr>').join('')+'</tbody></table>'}
function downloadTable(){let ms=metricDefs(selected),rows=tableRows(),q=x=>'"'+String(x??'').replace(/"/g,'""')+'"';let text=['area,province,'+ms.map(m=>q(m.label+' ('+m.unit+')')).join(','),...rows.map(a=>[a.name,provinces.find(p=>p.code===a.province)?.name,...ms.map(m=>{let s=summarize(active,m.key,a.level,a.province,a.level==='district'?a.code:'');return s.partial?'Partial: '+nf(s.value):s.value??''})].map(q).join(','))].join('\n');save(text,'grow-zambia-'+BASE.indicators[selected].name.toLowerCase().replaceAll(' ','-')+'.csv')}
function save(s,name){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s],{type:'text/csv;charset=utf-8'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function paintTrend(){
 const geo=selected<3,level=!geo||$('map-mode').value==='province'?'national':district?'district':province?'province':'national',p=level==='national'?'':province||districtList.find(d=>d.code===district)?.province||'',di=level==='district'?district:'';
 const basis=geo?active.basis:$('trend-basis').value, observations=new Map();
 if(!geo&&basis==='Month'&&(selected===4||selected===7)){
  const k=selected===4?(metric==='value'?'usd':metric):(metric==='value'?'total':metric);
  for(const r of BASE.supplied[selected===4?'beef':'copper']){
   let key=r.year+'-'+String(r.month).padStart(2,'0'),value=r[k];if(value==null||!Number.isFinite(value))continue;
   observations.set(key,{label:key,value:(observations.get(key)?.value||0)+value});
  }
 }
 // Older observations first; newest release replaces the same reporting period, including an unavailable value.
 for(const r of [...releases].reverse().filter(r=>r.basis===basis)){
  const k=basis==='Month'?r.period_end.slice(0,7):r.period_end||(r.original&&selected<3?'2026-06-season':r.period);
  const v=summarize(r,metric,level,p,di);observations.set(k,{label:basis==='Month'?k:r.period,value:v.partial?null:v.value});
 }
 const series=[...observations.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(x=>x[1]).filter(x=>x.value!=null);
 const area=level==='national'?'National':level==='province'?provinces.find(x=>x.code===p)?.name:districtList.find(x=>x.code===di)?.name;
 const unit=metricDefs(selected).find(m=>m.key===metric).unit;
 $('trend-caption').textContent=area+' · '+basis+' · '+unit+' · Comparable reported values; incomplete totals excluded. '+(series.length===1?'Only one observation available.':'');
 if(!series.length){$('trend').innerHTML='<p class="muted">No comparable published values for this reporting basis and measure.</p>';return}
 const last=series.slice(-60), max=Math.max(1,...last.map(x=>x.value)),W=690,H=265,L=95,R=20,T=20,B=54;
 const x=j=>last.length===1?(L+W-R)/2:L+j*(W-L-R)/(last.length-1),y=v=>T+(1-v/max)*(H-T-B);
 let svg='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Trend over time" style="width:100%;height:auto">';
 for(let j=0;j<=4;j++){const val=max*j/4;svg+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(val)+'" y2="'+y(val)+'" stroke="#d8e0da"/><text x="'+(L-8)+'" y="'+(y(val)+4)+'" text-anchor="end" font-size="11" fill="#46564c">'+esc(nf(val))+'</text>'}
 if(last.length>1)svg+='<polyline fill="none" stroke="#14734d" stroke-width="3" points="'+last.map((r,j)=>x(j)+','+y(r.value)).join(' ')+'"/>';
 const step=Math.max(1,Math.ceil(last.length/6));
 last.forEach((r,j)=>{svg+='<circle cx="'+x(j)+'" cy="'+y(r.value)+'" r="4" fill="#14734d"><title>'+esc(r.label+': '+nf(r.value)+' '+unit)+'</title></circle>';
 if(j%step===0||j===last.length-1)svg+='<text x="'+x(j)+'" y="'+(H-B+18)+'" text-anchor="middle" font-size="10" fill="#46564c">'+esc(r.label.length>14?r.label.slice(0,14)+'…':r.label)+'</text>'});
 svg+='</svg>';
 $('trend').innerHTML=svg+'<details><summary>View trend values ('+series.length+')</summary><div class="tablewrap"><table><thead><tr><th>Period</th><th>'+esc(unit)+'</th></tr></thead><tbody>'+series.map(r=>'<tr><td>'+esc(r.label)+'</td><td class="num">'+nf(r.value)+'</td></tr>').join('')+'</tbody></table></div></details>'
}
function paintHistory(){$('history').innerHTML='<table><thead><tr><th>Period</th><th>National value</th><th>Status</th></tr></thead><tbody>'+releases.map(r=>'<tr><td><button onclick="loadRelease(\''+esc(r.id)+'\')">'+esc(r.period)+'</button></td><td class="num">'+esc(valueLabel(summarize(r,'value','national')))+'</td><td>'+esc(r.status)+'</td></tr>').join('')+'</tbody></table>'}
function loadRelease(id){$('release').value=id;releaseChanged()}
function paintDetail(){const show=selected===4||selected===7;$('more-detail').classList.toggle('hide',!show);if(!show)return;
 let y=$('year-select').value||'2026';$('year-select').innerHTML='<option>2026</option><option>2025</option>';$('year-select').value=y;
 if(active.original){const b=BASE.supplied[selected===4?'beef':'copper'].filter(r=>String(r.year)===y);$('detail-heading').textContent=selected===4?'Original beef exports by trader and month':'Original copper production by month';const cols=selected===4?['year','month','trader','usd','zmw','kg']:['year','month','large','processing','total'];$('detail-table').innerHTML='<table><thead><tr>'+cols.map(c=>'<th>'+esc(c)+'</th>').join('')+'</tr></thead><tbody>'+b.map(r=>'<tr>'+cols.map(c=>'<td>'+esc(typeof r[c]==='number'?nf(r[c]):r[c])+'</td>').join('')+'</tr>').join('')+'</tbody></table>'}
 else{$('year-select').parentElement.classList.add('hide');$('detail-heading').textContent='Published breakdown · '+active.period;let rows=active.rows.filter(r=>r.level==='trader'||(r.level==='national'&&r.metric!=='value'));$('detail-table').innerHTML=rows.length?'<table><thead><tr><th>Breakdown</th><th>Measure</th><th>Value</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+esc(r.district||'National')+'</td><td>'+esc(metricDefs(selected).find(m=>m.key===r.metric)?.label)+'</td><td>'+nf(r.value)+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">No additional breakdown published for this release.</p>'}
 if(active.original)$('year-select').parentElement.classList.remove('hide');
}
choose(0);setInterval(()=>sync(false),15000);
