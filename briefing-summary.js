(() => {
 'use strict';
 const key='cra.briefing-summary.v1';
 const str=v=>typeof v==='string'?v.trim():typeof v==='number'&&Number.isFinite(v)?String(v):'';
 const num=v=>str(v)!==''&&Number.isFinite(Number(v))?Number(v):null;
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=(v,suffix='',digits=0)=>num(v)===null?'—':Number(v).toLocaleString('en-GB',{maximumFractionDigits:digits})+suffix;
 const val=v=>str(v)||'—';
 const arr=v=>Array.isArray(v)?v:v&&typeof v==='object'?[v]:[];
 const list=v=>Array.isArray(v)?v.flatMap(list):str(v)?[str(v)]:[];
 const first=(...vs)=>vs.find(v=>str(v)!=='')??'';
 const pick=(o,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,str(o?.[k])]).filter(([,v])=>v!==''));
 const fl=v=>num(v)===null?'—':'FL'+String(Math.round(Number(v)/100)).padStart(3,'0');
 function duration(v,seconds=false){
  let n=num(v);
  if(/^\d+:\d{2}:\d{2}$/.test(str(v))){const [h,m,s]=v.split(':').map(Number);n=h*3600+m*60+s;}
  if(n===null||n<0)return '—';
  return seconds?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):(Math.floor(n/3600)?Math.floor(n/3600)+'h ':'')+Math.floor(n%3600/60)+'m';
 }
 function utc(v){
  if(!str(v))return '—';
  if(/^\d{2}:\d{2}(?::\d{2})?Z?$/.test(str(v)))return str(v).slice(0,5)+'Z';
  const n=num(v),d=n!==null&&n>1000000000?new Date(n<1e12?n*1000:n):new Date(v);
  return Number.isFinite(d.getTime())?d.toISOString().slice(11,16)+'Z':'—';
 }
 function report(icao,...vs){return vs.flatMap(list).find(v=>new RegExp('^(?:(?:METAR|SPECI|TAF|COR|AMD)\\s+)*'+icao+'\\s','i').test(v)&&!/\bNIL\s*=?$/.test(v))||'';}
 function airport(a,wx,prefix){
  const out=pick(a,'icao_code iata_code name plan_rwy trans_alt trans_level elevation pos_lat pos_long ete burn route distance cruise_altitude metar_time taf_time atis');
  if(!/^[A-Z]{4}$/.test(out.icao_code||''))return out;
  out.metar=report(out.icao_code,a?.metar,wx?.[prefix+'_metar']);
  out.taf=report(out.icao_code,a?.taf,wx?.[prefix+'_taf']);
  out.notams=arr(a?.notams?.notam??a?.notam??a?.notams).map(n=>first(n,n?.text,n?.notam_text,n?.message,n?.notam)).filter(Boolean);
  if(typeof a?.notams==='string')out.notams.push(a.notams);
  return out;
 }
 function normalize(p){
  const g=p.general||{},w=p.weather||{};
  const fixes=Array.isArray(p.navlog)?p.navlog:arr(p.navlog?.fix);
  return {
   params:pick(p.params,'units airac time_generated time_gen'),g:{...pick(g,'icao_airline flight_number route sid_ident sid_trans star_ident star_trans gc_distance route_distance initial_altitude cruise_mach cruise_tas avg_wind_dir avg_wind_spd avg_wind_comp avg_temp_dev costindex cont_rule stepclimb_string climb_profile descent_profile'),remarks:[...list(g.dx_rmk),...list(g.sys_rmk)].join(' · ')},
   aircraft:pick(p.aircraft,'icaocode icao_code name engines reg'),atc:pick(p.atc,'callsign'),
   origin:airport(p.origin,w,'orig'),destination:airport(p.destination,w,'dest'),
   alternates:arr(p.alternate??p.alternates).map(a=>airport(a,w,'altn')).filter(a=>/^[A-Z]{4}$/.test(a.icao_code||'')),
   fuel:pick(p.fuel,'taxi enroute_burn contingency alternate_burn reserve etops extra extra_required extra_optional min_takeoff plan_takeoff plan_ramp plan_landing avg_fuel_flow max_tanks'),
   weights:pick(p.weights,'oew pax_count payload est_zfw max_zfw est_tow max_tow est_ldw max_ldw est_ramp'),
   times:pick(p.times,'sched_out sched_off sched_on sched_in sched_block est_out est_off est_on est_in est_block est_time_enroute endurance taxi_out taxi_in reserve_time'),
   fixes:fixes.slice(0,2000).map(f=>pick(f,'ident via_airway stage pos_lat pos_long altitude_feet track_true groundspeed time_leg time_total fuel_plan_onboard wind_dir wind_spd oat ground_height distance'))
  };
 }
 function metar(raw){
  const m={layers:[],vis:null,ceiling:null,clear:false,windDir:null,windSpeed:null,wind:'—',visText:'—',temp:'—',dew:'—',qnh:'—',observed:'—'};
  if(!raw)return m;
  const t=raw.toUpperCase().split(/\b(?:RMK|TEMPO|BECMG|NOSIG|PROB[34]0)\b|=/,1)[0].trim().split(/\s+/);
  const i=t.findIndex(x=>/^\d{6}Z$/.test(x));
  if(i<0)return m;
  const stamp=t[i];m.observed='Day '+stamp.slice(0,2)+' · '+stamp.slice(2,4)+':'+stamp.slice(4,6)+'Z';
  const tokens=t.slice(i+1);while(['AUTO','COR','RTD'].includes(tokens[0]))tokens.shift();
  const wind=tokens[0]?.match(/^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/);
  if(wind){const [,dir,speed,gust,u]=wind;m.windDir=dir==='VRB'||(dir==='000'&&+speed===0)?null:+dir;m.windSpeed=+speed;m.wind=dir==='000'&&+speed===0?'Calm':(dir==='VRB'?'Variable':dir+'°')+' / '+Number(speed)+(gust?' G'+Number(gust):'')+' '+({KT:'kt',MPS:'m/s',KMH:'km/h'}[u]);tokens.shift();}
  else if(/^\/{5}(KT|MPS|KMH)$/.test(tokens[0]||''))tokens.shift();
  if(/^\d{3}V\d{3}$/.test(tokens[0]||''))tokens.shift();
  const v=tokens[0]||'';
  if(v==='CAVOK'||/^9999(?:NDV)?$/.test(v)){m.vis=10000/1609.344;m.visText='10 km or more';m.clear=v==='CAVOK';}
  else if(/^\d{4}(?:NDV)?$/.test(v)){m.vis=+v.slice(0,4)/1609.344;m.visText=fmt(v.slice(0,4),' m');}
  else {
   const mixed=/^\d+$/.test(v)&&/^\d+\/\d+SM$/.test(tokens[1]||'');
   const sm=(mixed?tokens[1]:v).match(/^([MP]?)(\d+(?:\.\d+)?)(?:\/(\d+))?SM$/);
   if(sm&&(!sm[3]||+sm[3]>0)){const x=(mixed?+v:0)+Number(sm[2])/(sm[3]?+sm[3]:1);m.visText=(sm[1]==='M'?'Less than ':sm[1]==='P'?'More than ':'')+(mixed?v+' ':'')+sm[2]+(sm[3]?'/'+sm[3]:'')+' SM';m.vis=sm[1]==='M'?Math.max(0,x-0.0001):sm[1]==='P'?x+0.0001:x;}
  }
  const unknownCeiling=tokens.some(x=>/^(BKN|OVC|VV)\/\/\//.test(x));
  for(const x of tokens){
   const layer=x.match(/^(FEW|SCT|BKN|OVC|VV)(\d{3})(CB|TCU)?$/);
   if(layer)m.layers.push({code:layer[1],height:+layer[2]*100,extra:layer[3]||''});
   if(/^(SKC|CLR|NSC|NCD)$/.test(x))m.clear=true;
   const temp=x.match(/^(M?\d{2}|\/\/)\/(M?\d{2}|\/\/)$/);
   const tc=z=>z==='//'?'—':Number(z.replace('M','-'))+'°C';
   if(temp){m.temp=tc(temp[1]);m.dew=tc(temp[2]);}
   if(/^Q\d{4}$/.test(x)&&+x.slice(1)>0){let h=+x.slice(1);m.qnh=h+' hPa · '+(h/33.8638866667).toFixed(2)+' inHg';}
   if(/^A\d{4}$/.test(x)&&+x.slice(1)>0){let a=+x.slice(1)/100;m.qnh=Math.round(a*33.8638866667)+' hPa · '+a.toFixed(2)+' inHg';}
  }
  const ceilings=m.layers.filter(l=>['BKN','OVC','VV'].includes(l.code));
  if(!unknownCeiling&&ceilings.length)m.ceiling=Math.min(...ceilings.map(l=>l.height));
  else if(!unknownCeiling&&m.layers.length&&m.layers.every(l=>['FEW','SCT'].includes(l.code)))m.clear=true;
  if(unknownCeiling)m.clear=false;
  const cr=m.ceiling!==null?(m.ceiling<500?0:m.ceiling<1000?1:m.ceiling<=3000?2:3):m.clear?3:null;
  const vr=m.vis===null?null:m.vis<1?0:m.vis<3?1:m.vis<=5?2:3;
  m.visCategory=vr===null?'': ['LIFR','IFR','MVFR','VFR'][vr];
  m.ceilingCategory=cr===null?'': ['LIFR','IFR','MVFR','VFR'][cr];
  m.category=cr===null||vr===null?'': ['LIFR','IFR','MVFR','VFR'][Math.min(cr,vr)];
  m.ceilingText=m.ceiling!==null?fmt(m.ceiling,' ft AGL'):m.clear?'No reported ceiling':'—';
  return m;
 }
 const card=(title,content,extra='')=>'<article class="ofp-card '+extra+'"><h3>'+esc(title)+'</h3><div class="ofp-card-body">'+content+'</div></article>';
 const rows=items=>'<dl class="ofp-rows">'+items.map(([l,v])=>'<div><dt>'+esc(l)+'</dt><dd>'+esc(val(v))+'</dd></div>').join('')+'</dl>';
 const raw=(title,s)=>'<details class="ofp-disclosure"><summary>'+esc(title)+'</summary><pre>'+esc(s||'Not supplied in this OFP.')+'</pre></details>';
 const categoryStrip=(label,cat)=>'<div class="ofp-category"><span>'+esc(label)+'</span><div>'+['LIFR','IFR','MVFR','VFR'].map(c=>'<span class="'+c.toLowerCase()+(c===cat?' active':'')+'">'+c+'</span>').join('')+'</div></div>';
 const unit=p=>({kg:'kg',kgs:'kg',lb:'lb',lbs:'lb'}[str(p.params.units).toLowerCase()]||'');
 function weather(a,role,u){
  const m=metar(a.metar),badge=m.category?'<span class="ofp-wx-badge '+m.category.toLowerCase()+'">'+m.category+'</span>':'';
  const name=[a.icao_code,a.iata_code,a.name].filter(Boolean).join(' · ');
  const ta=fmt(a.trans_alt,' ft'),tl=fl(a.trans_level),runway=val(a.plan_rwy);
  const cloud=m.layers.length?m.layers.map(l=>l.code+' '+fmt(l.height,' ft')+(l.extra?' '+l.extra:'')).join(' · '):m.clear?'No reported ceiling':'—';
  const windSvg=m.windDir===null?'':'<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="35" fill="none" stroke="currentColor" opacity=".35"/><text x="50" y="11" text-anchor="middle">N</text><text x="50" y="96" text-anchor="middle">S</text><text x="5" y="54">W</text><text x="86" y="54">E</text><g transform="rotate('+m.windDir+' 50 50)"><path d="M50 17 V42 M44 35 L50 43 L56 35" stroke="var(--rose)" stroke-width="3" fill="none"/></g></svg>';
  return card(role+' · '+name,'<div class="ofp-airport-meta"><span>RWY <b>'+esc(runway)+'</b></span><span>TA <b>'+esc(ta)+'</b></span><span>TL <b>'+esc(tl)+'</b></span>'+badge+'</div>'+
   (role.startsWith('Alternate')?rows([['Diversion route',a.route],['Diversion ETE',duration(a.ete)],['Fuel burn',fmt(a.burn,u?' '+u:'')],['Distance',fmt(a.distance,' NM')]]):'')+
   '<p class="ofp-muted">METAR · '+esc(m.observed)+' · OFP snapshot</p><pre class="ofp-report">'+esc(a.metar||'Not supplied')+'</pre>'+
   '<div class="ofp-wx-main"><div class="ofp-wind">'+windSvg+'<div><small>Wind (from)</small><strong>'+esc(m.wind)+'</strong></div></div><div><small>Visibility</small><strong>'+esc(m.visText)+'</strong><small>Ceiling</small><strong>'+esc(m.ceilingText)+'</strong></div></div>'+
   categoryStrip('Visibility',m.visCategory)+categoryStrip('Ceiling',m.ceilingCategory)+'<details class="ofp-disclosure" open><summary>Decoded conditions</summary>'+rows([['Cloud layers',cloud],['Temperature',m.temp],['Dew point',m.dew],['QNH',m.qnh],['Weather category',m.category||'Not available']])+'</details>'+
   raw('TAF · raw forecast',a.taf)+raw('ATIS',a.atis)+raw('NOTAMs'+(a.notams?.length?' ('+a.notams.length+')':' · if supplied'),a.notams?.join('\n\n')),'ofp-weather');
 }
 function ratio(a,b){return num(a)!==null&&num(b)>0?Number(a)/Number(b)*100:null;}
 function pct(a,b){const x=ratio(a,b);return x===null?'—':Math.round(x)+'%';}
 function fuelCard(p){
  const f=p.fuel,u=unit(p),mass=v=>fmt(v,u?' '+u:''),parts=[['Trip',f.enroute_burn],['Contingency',f.contingency],['Alternate',f.alternate_burn],['Reserve',f.reserve],['Taxi',f.taxi],['ETOPS',f.etops],['Extra',f.extra]];
  return card('Fuel · '+(u||'OFP units'),'<div class="ofp-bars">'+parts.filter(([l,v],i)=>i<5||num(v)>0).map(([l,v])=>{const r=ratio(v,f.plan_ramp);return '<div><span>'+esc(l)+'</span><div class="ofp-bar"><i style="width:'+Math.max(0,Math.min(100,r??0))+'%"></i></div><b>'+esc(mass(v))+'</b></div>';}).join('')+'</div>'+rows([['Block / ramp',mass(f.plan_ramp)],['Planned takeoff',mass(f.plan_takeoff)],['Minimum takeoff',mass(f.min_takeoff)],['Planned landing',mass(f.plan_landing)],['Tank capacity',mass(f.max_tanks)],['Tank load',pct(f.plan_ramp,f.max_tanks)],['Average fuel flow',fmt(f.avg_fuel_flow,u?' '+u+'/h':'')]]));
 }
 function weightCard(p){
  const w=p.weights,u=unit(p),mass=v=>fmt(v,u?' '+u:'');
  return card('Weights · '+(u||'OFP units'),rows([['Operating empty weight',mass(w.oew)],['Passengers',fmt(w.pax_count,' pax')],['Payload',mass(w.payload)]])+['zfw','tow','ldw'].map(k=>{let a=w['est_'+k],b=w['max_'+k],r=ratio(a,b);return '<div class="ofp-weight"><div><b>'+k.toUpperCase()+'</b><span>'+esc(mass(a))+' / '+esc(mass(b))+'</span><strong class="'+(r>100?'ofp-over':'')+'">'+esc(pct(a,b))+'</strong></div><div class="ofp-bar"><i style="width:'+Math.max(0,Math.min(100,r??0))+'%"></i></div></div>';}).join('')+rows([['Estimated ramp weight',mass(w.est_ramp)]]));
 }
 function routeMap(p){
  const coords=[{...p.origin,ident:p.origin.icao_code},...p.fixes,{...p.destination,ident:p.destination.icao_code}].flatMap(f=>{const lat=num(f.pos_lat),lon=num(f.pos_long);return lat===null||lon===null||Math.abs(lat)>90||Math.abs(lon)>180?[]:[{lat,lon,id:f.ident}];});
  if(coords.length<2)return card('Route overview','<p class="ofp-muted">Route coordinates not supplied.</p>');
  let prior=coords[0].lon;for(const c of coords){while(c.lon-prior>180)c.lon-=360;while(c.lon-prior< -180)c.lon+=360;prior=c.lon;}
  const minX=Math.min(...coords.map(c=>c.lon)),maxX=Math.max(...coords.map(c=>c.lon)),minY=Math.min(...coords.map(c=>c.lat)),maxY=Math.max(...coords.map(c=>c.lat));
  const scaleX=Math.max(.1,Math.cos((minY+maxY)/2*Math.PI/180)),dx=(maxX-minX)*scaleX,dy=maxY-minY,scale=Math.min(820/Math.max(dx,.01),185/Math.max(dy,.01));
  const x=c=>500+(c.lon-(minX+maxX)/2)*scaleX*scale,y=c=>130-(c.lat-(minY+maxY)/2)*scale;
  const lines=coords.map(c=>x(c).toFixed(1)+','+y(c).toFixed(1)).join(' ');
  const labels=coords.map((c,i)=>{if(i!==0&&i!==coords.length-1&&i%Math.max(1,Math.ceil(coords.length/6))!==0&&!['TOC','TOD'].includes(c.id))return '';return '<circle cx="'+x(c).toFixed(1)+'" cy="'+y(c).toFixed(1)+'" r="'+(i===0||i===coords.length-1?5:3)+'" fill="var(--rose)"/><text x="'+x(c).toFixed(1)+'" y="'+(y(c)-10).toFixed(1)+'" text-anchor="middle">'+esc(c.id)+'</text>';}).join('');
  return card('Route overview','<svg class="ofp-chart" viewBox="0 0 1000 260" role="img" aria-label="Schematic plot of OFP waypoint coordinates"><defs><pattern id="ofp-grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="currentColor" opacity=".12"/></pattern></defs><rect width="1000" height="260" fill="url(#ofp-grid)"/><polyline points="'+lines+'" stroke="var(--rose)" stroke-width="2.5" fill="none"/>'+labels+'<text x="970" y="25">N ↑</text></svg><p class="ofp-muted">OFP waypoint coordinates · schematic, no base map or navigation guidance.</p>');
 }
 // OFP ground_height is the source's value at each navigation fix, not a terrain survey.
 const terrainCacheKey='cra.terrain-dem.v1';
 let terrainRequest=null;
 const rad=n=>n*Math.PI/180;
 const deg=n=>n*180/Math.PI;
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
 function coordinate(f){
  const lat=num(f?.pos_lat),lon=num(f?.pos_long);
  return lat===null||lon===null||Math.abs(lat)>90||Math.abs(lon)>180?null:{lat,lon};
 }
 function angular(a,b){
  const dl=rad(b.lat-a.lat),dn=rad(b.lon-a.lon);
  const h=Math.sin(dl/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dn/2)**2;
  return 2*Math.asin(Math.sqrt(clamp(h,0,1)));
 }
 // Spherical great-circle interpolation, including antimeridian crossings.
 function interpolate(a,b,t){
  const angle=angular(a,b),s=Math.sin(angle);
  if(angle<1e-10)return {...a};
  if(Math.abs(s)<1e-10)throw Error('Ambiguous antipodal route leg');
  const vec=p=>[Math.cos(rad(p.lat))*Math.cos(rad(p.lon)),Math.cos(rad(p.lat))*Math.sin(rad(p.lon)),Math.sin(rad(p.lat))];
  const u=vec(a),v=vec(b),f=Math.sin((1-t)*angle)/s,g=Math.sin(t*angle)/s;
  const x=f*u[0]+g*v[0],y=f*u[1]+g*v[1],z=f*u[2]+g*v[2];
  return {lat:deg(Math.atan2(z,Math.hypot(x,y))),lon:deg(Math.atan2(y,x))};
 }
 function sampleRoute(p){
  if(!p.fixes.length)return null;
  const coords=[p.origin,...p.fixes,p.destination].map(coordinate);
  if(coords.some(c=>!c))return null; // do not silently bridge unknown legs
  const path=[{...coords[0],d:0}];
  let total=0;
  for(let i=1;i<coords.length;i++){
   const angle=angular(path[path.length-1],coords[i]);
   if(Math.abs(Math.PI-angle)<1e-8)return null;
   const leg=angle*3440.065; // mean Earth radius in nautical miles
   if(leg<0.001)continue;
   total+=leg;path.push({...coords[i],d:total});
  }
  if(total<=0||path.length<2)return null;
  // Approximately 2 NM along-track, capped for long-haul plans. Include every fix if practical.
  const count=Math.min(450,Math.max(1,Math.ceil(total/2)));
  const distances=Array.from({length:count+1},(_,i)=>total*i/count);
  if(path.length<=150)for(const c of path)distances.push(c.d);
  const ordered=distances.sort((a,b)=>a-b).filter((d,i,a)=>!i||d-a[i-1]>1e-7);
  // Preserve the exact terminal sample even if a near-duplicate was removed.
  ordered[ordered.length-1]=total;
  let j=1;
  const samples=ordered.map(d=>{
   while(j<path.length-1&&d>path[j].d)j++;
   const a=path[j-1],b=path[j],t=clamp((d-a.d)/(b.d-a.d),0,1);
   const c=t===0?a:t===1?b:interpolate(a,b,t);
   return {lat:+c.lat.toFixed(5),lon:+c.lon.toFixed(5),d};
  });
  const maxGap=Math.max(...samples.slice(1).map((q,i)=>q.d-samples[i].d));
  // Include airport/fix sequence and sampling version; no flight number or user credentials.
  const routeKey=JSON.stringify(path.map(c=>[+c.lat.toFixed(5),+c.lon.toFixed(5)]));
  return {samples,total,maxGap,routeKey};
 }
 function ofpTerrain(p){
  let d=0;
  const pts=p.fixes.map(f=>{
   const step=num(f.distance);if(step!==null&&step>=0)d+=step;
   return {d,h:num(f.ground_height),id:f.ident};
  });
  return pts.length>=2&&d>0&&pts.every(q=>q.h!==null)&&p.fixes.every(f=>num(f.distance)!==null&&num(f.distance)>=0)?{pts,total:d}:null;
 }
 function cachedTerrain(route){
  if(!route)return null;
  try{
   const cached=JSON.parse(localStorage.getItem(terrainCacheKey)||'null');
   if(cached?.routeKey!==route.routeKey||!Array.isArray(cached.metres)||cached.metres.length!==route.samples.length||
      cached.metres.some(v=>typeof v!=='number'||!Number.isFinite(v)))return null;
   return cached.metres;
  }catch{return null;}
 }
 async function fetchTerrain(route,signal,fetcher=fetch,onBatch=()=>{}){
  const metres=[];
  for(let i=0;i<route.samples.length;i+=100){
   const batch=route.samples.slice(i,i+100);
   const url=new URL('https://api.open-meteo.com/v1/elevation');
   url.searchParams.set('latitude',batch.map(c=>c.lat).join(','));
   url.searchParams.set('longitude',batch.map(c=>c.lon).join(','));
   const res=await fetcher(url,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
   if(!res.ok)throw Error('Elevation service returned HTTP '+res.status);
   const data=await res.json();
   if(!Array.isArray(data.elevation)||data.elevation.length!==batch.length||
      data.elevation.some(v=>typeof v!=='number'||!Number.isFinite(v)))throw Error('Incomplete or invalid elevation data');
   metres.push(...data.elevation);onBatch(metres.length,route.samples.length);
  }
  return metres;
 }
 function niceStep(value){
  const m=10**Math.floor(Math.log10(Math.max(value,1e-6))),n=value/m;
  return (n<=1?1:n<=2?2:n<=2.5?2.5:n<=5?5:10)*m;
 }
 function terrainChart(pts,total,detailed,from,to){
  const max=Math.max(...pts.map(q=>q.h)),min=Math.min(0,...pts.map(q=>q.h));
  const peak=pts.reduce((a,b)=>a.h>=b.h?a:b);
  const step=niceStep(Math.max(1000,max-min)/4),lo=Math.floor(min/step)*step,hi=Math.max(lo+step,Math.ceil(max/step)*step);
  const x=d=>76+clamp(d/total,0,1)*884,y=h=>232-(h-lo)/(hi-lo)*190;
  const round=n=>n.toFixed(2);
  const line=pts.map(q=>round(x(q.d))+','+round(y(q.h))).join(' ');
  const area=round(x(pts[0].d))+','+round(y(lo))+' '+line+' '+round(x(pts[pts.length-1].d))+','+round(y(lo));
  const hGrid=[];for(let h=lo;h<=hi+step/100;h+=step)hGrid.push('<line x1="76" x2="960" y1="'+round(y(h))+'" y2="'+round(y(h))+'"/><text x="65" y="'+round(y(h)+4)+'" text-anchor="end">'+esc(fmt(h))+'</text>');
  const dStep=niceStep(total/5),dGrid=[];
  for(let d=0;d<total;d+=dStep){if(total-d<total*.04)continue;dGrid.push('<line x1="'+round(x(d))+'" x2="'+round(x(d))+'" y1="42" y2="232"/><text x="'+round(x(d))+'" y="255" text-anchor="middle">'+esc(fmt(d))+'</text>');}
  dGrid.push('<text x="960" y="255" text-anchor="end">'+esc(fmt(total,' NM'))+'</text>');
  const point=(q,label,anchor='middle',cls='')=>'<circle class="'+cls+'" cx="'+round(x(q.d))+'" cy="'+round(y(q.h))+'" r="4.2"/><text class="terrain-marker-label" x="'+round(x(q.d))+'" y="'+round(Math.max(20,y(q.h)-12))+'" text-anchor="'+anchor+'">'+esc(label)+'</text>';
  const ends=detailed?point(pts[0],from,'start')+point(pts[pts.length-1],to,'end'):'';
  const marker=detailed&&(peak===pts[0]||peak===pts[pts.length-1])?'':point(peak,fmt(peak.h,' ft')+(detailed?'':' · '+val(peak.id)),peak.d/total>.85?'end':peak.d/total<.15?'start':'middle','terrain-peak-dot');
  return '<div class="terrain-chart-meta"><div><small>'+esc(detailed?'Highest sampled terrain':'Highest OFP ground-height value')+'</small><strong>'+esc(fmt(max,' ft'))+'</strong><span>at '+esc(fmt(peak.d,' NM',1))+'</span></div><div><small>'+esc(detailed?'Coordinate route length':'OFP cumulative distance')+'</small><strong>'+esc(fmt(total,' NM',1))+'</strong><span>'+pts.length+' '+(detailed?'samples':'fixes')+'</span></div><div class="terrain-reading"><small>Selected point</small><output id="terrain-readout">'+esc(fmt(peak.h,' ft')+' · '+fmt(peak.d,' NM',1))+'</output></div></div>'+
   '<svg class="ofp-chart terrain-svg" viewBox="0 0 1000 272" role="img" aria-label="'+esc(detailed?'Sampled geographical terrain elevation':'OFP waypoint ground heights')+'"><g class="terrain-grid">'+hGrid.join('')+dGrid.join('')+'</g><text x="76" y="20">ft</text><polygon class="terrain-area" points="'+area+'"/><polyline class="terrain-line" points="'+line+'"/>'+ends+marker+
   '<g class="terrain-cursor" visibility="hidden"><line x1="0" x2="0" y1="42" y2="232"/><circle cx="0" cy="0" r="5"/></g></svg>'+
   '<label class="terrain-scrubber"><span>Explore sampled points</span><input id="terrain-scrub" type="range" min="0" max="'+(pts.length-1)+'" step="1" value="'+pts.indexOf(peak)+'" aria-label="Terrain sample"></label>';
 }
 function terrain(p){
  const route=sampleRoute(p),ofp=ofpTerrain(p),cached=cachedTerrain(route);
  const initial=cached?'<p class="ofp-muted">Loading saved detailed profile…</p>':ofp?terrainChart(ofp.pts,ofp.total,false,'',''):'<p class="ofp-muted">Complete OFP ground-height data not supplied.</p>';
  return card('Terrain profile · route elevation',
   '<div class="terrain-toolbar"><button type="button" id="terrain-detailed"'+(!route?' disabled':'')+'>Load detailed terrain</button><button type="button" id="terrain-ofp"'+(!ofp?' disabled':'')+'>OFP waypoint values</button><span id="terrain-status" class="ofp-muted" role="status"></span></div>'+
   '<div id="terrain-plot">'+initial+'</div><p id="terrain-source" class="ofp-muted"></p>'+
   '<p class="ofp-muted">Detailed lookup sends only route coordinates to <a href="https://open-meteo.com/en/docs/elevation-api" target="_blank" rel="noopener noreferrer">Open-Meteo</a> (Copernicus DEM GLO-90, CC BY 4.0). Requires internet for first lookup; saved for this route. Simulation reference only — not terrain clearance, a navigation chart or a continuous survey.</p>'+
   (!route?'<p class="ofp-muted">Complete airport and navigation-fix coordinates required for detailed sampling.</p>':''),'terrain-card');
 }
 function bindTerrain(p){
  const root=document.getElementById('ofp-summary'),plot=root.querySelector('#terrain-plot');
  if(!plot)return;
  const route=sampleRoute(p),ofp=ofpTerrain(p),detailedBtn=root.querySelector('#terrain-detailed'),ofpBtn=root.querySelector('#terrain-ofp'),status=root.querySelector('#terrain-status'),source=root.querySelector('#terrain-source');
  let saved=cachedTerrain(route),mode='ofp';
  function show(modeName){
   mode=modeName;
   let data;
   if(mode==='detailed'&&saved&&route){
    data={pts:route.samples.map((q,i)=>({...q,h:saved[i]/0.3048})),total:route.total};
    source.innerHTML='Source: <a href="https://open-meteo.com/en/docs/elevation-api" target="_blank" rel="noopener noreferrer">Open-Meteo elevation API</a> / <a href="https://doi.org/10.5270/ESA-c5d3d65" target="_blank" rel="noopener noreferrer">Copernicus DEM GLO-90</a> · 90 m source grid · max sample spacing '+esc(fmt(route.maxGap,' NM',2))+' · airport reference coordinates; actual runway elevations may differ. Local topography between samples can be missed.';
   }else{
    data=ofp;
    source.textContent='Source: SimBrief OFP ground_height fields, at navigation fixes only. Not necessarily airport elevation; no terrain inferred between missing fixes. The final fix need not be the airport reference point.';
   }
   detailedBtn.setAttribute('aria-pressed',String(mode==='detailed'));ofpBtn.setAttribute('aria-pressed',String(mode==='ofp'));
   detailedBtn.textContent=saved?'Detailed terrain':'Load detailed terrain';
   if(!data){plot.innerHTML='<p class="ofp-muted">No complete OFP ground-height data available.</p>';return;}
   plot.innerHTML=terrainChart(data.pts,data.total,mode==='detailed',p.origin.icao_code,p.destination.icao_code);
   const svg=plot.querySelector('svg'),range=plot.querySelector('#terrain-scrub'),readout=plot.querySelector('#terrain-readout'),cursor=svg.querySelector('.terrain-cursor'),line=cursor.querySelector('line'),dot=cursor.querySelector('circle');
   // Read the plotted y-coordinate directly from this chart's actual polyline.
   const xy=svg.querySelector('.terrain-line').getAttribute('points').split(' ').map(v=>v.split(',').map(Number));
   function select(i){
    i=clamp(Math.round(i),0,data.pts.length-1);
    const q=data.pts[i],pt=xy[i];
    range.value=i;readout.textContent=fmt(q.h,' ft')+' · '+fmt(q.d,' NM',1)+(q.id?' · '+q.id:'');
    range.setAttribute('aria-valuetext',readout.textContent);
    line.setAttribute('x1',pt[0]);line.setAttribute('x2',pt[0]);dot.setAttribute('cx',pt[0]);dot.setAttribute('cy',pt[1]);cursor.setAttribute('visibility','visible');
   }
   range.addEventListener('input',()=>select(+range.value));
   svg.addEventListener('pointermove',e=>{
    const matrix=svg.getScreenCTM();if(!matrix)return;
    const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
    const pos=pt.matrixTransform(matrix.inverse()),d=clamp((pos.x-76)/884,0,1)*data.total;
    let best=0;for(let i=1;i<data.pts.length;i++)if(Math.abs(data.pts[i].d-d)<Math.abs(data.pts[best].d-d))best=i;
    select(best);
   });
   select(+range.value);
  }
  ofpBtn.addEventListener('click',()=>{if(terrainRequest){terrainRequest.abort();terrainRequest=null;}detailedBtn.disabled=!route;status.textContent='';show('ofp');});
  detailedBtn.addEventListener('click',async()=>{
   if(!route)return;
   if(saved){status.textContent='Saved detailed profile';show('detailed');return;}
   if(terrainRequest)return;
   const controller=new AbortController();terrainRequest=controller;detailedBtn.disabled=true;status.textContent='Sampling route terrain…';
   const timer=setTimeout(()=>controller.abort(),30000);
   try{
    const values=await fetchTerrain(route,controller.signal,fetch,(n,total)=>{if(terrainRequest===controller)status.textContent='Loaded '+n+' / '+total+' elevations';});
    if(terrainRequest!==controller||!plot.isConnected)return;
    saved=values;
    try{localStorage.setItem(terrainCacheKey,JSON.stringify({routeKey:route.routeKey,metres:values}));status.textContent='Detailed profile saved locally';}
    catch{status.textContent='Detailed profile loaded; local cache unavailable';}
    show('detailed');
   }catch(err){
    if(terrainRequest!==controller||!plot.isConnected)return;
    status.textContent='Detailed lookup unavailable ('+(controller.signal.aborted?'timeout':err.message||'network error')+'). OFP source retained.';
   }finally{clearTimeout(timer);if(terrainRequest===controller){terrainRequest=null;detailedBtn.disabled=false;}}
  });
  show(saved?'detailed':'ofp');
 }
 function navlog(p){
  const u=unit(p),head=['Waypoint','Airway','FL','Track °T','GS kt','Leg','Elapsed','FOB '+u,'Wind °/kt','OAT °C'];
  const body=p.fixes.map(f=>'<tr>'+[f.ident+(f.stage?' · '+f.stage:''),f.via_airway,fl(f.altitude_feet),fmt(f.track_true),fmt(f.groundspeed),duration(f.time_leg,true),duration(f.time_total),fmt(f.fuel_plan_onboard),str(f.wind_dir)&&str(f.wind_spd)?f.wind_dir+'/'+f.wind_spd:'—',fmt(f.oat)].map(v=>'<td>'+esc(val(v))+'</td>').join('')+'</tr>').join('');
  return card('Navigation log · '+p.fixes.length+' fixes',p.fixes.length?'<div class="ofp-table-wrap"><table><thead><tr>'+head.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+body+'</tbody></table></div>':'<p class="ofp-muted">No navigation log in OFP.</p>');
 }
 function render(p){
  if(terrainRequest){terrainRequest.abort();terrainRequest=null;}
  const el=document.getElementById('ofp-summary');if(!el)return;
  if(!p){el.classList.remove('ofp-e175');el.innerHTML='<p class="ofp-empty">Import and apply your latest SimBrief plan to populate the flight summary.</p>';return;}
  const g=p.g,t=p.times,a=p.aircraft,o=p.origin,d=p.destination;
  const flight=first((g.icao_airline||'')+(g.flight_number||''),p.atc.callsign),ac=[first(a.icaocode,a.icao_code),a.name,a.engines,a.reg].filter(Boolean).join(' · ');
  const isE=/^(E75|E17)/i.test(first(a.icaocode,a.icao_code));
  el.classList.toggle('ofp-e175',isE);
  el.innerHTML='<div class="ofp-top"><div><p class="ofp-muted">'+esc(val(ac))+'</p><h2>'+esc(val(flight))+'</h2><div class="ofp-route-title">'+esc(o.icao_code)+' <span>→</span> '+esc(d.icao_code)+'</div><p>'+esc(val(o.name))+' → '+esc(val(d.name))+'</p></div><div class="ofp-time"><small>Scheduled OFF / ON · UTC</small><strong>'+esc(utc(t.sched_off))+' / '+esc(utc(t.sched_on))+'</strong><p>Block '+esc(duration(first(t.est_block,t.sched_block)))+' · Enroute '+esc(duration(t.est_time_enroute))+'</p></div><div class="ofp-route"><small>Filed route</small><p>'+esc(val(g.route))+'</p><div class="ofp-tags">'+[['SID',g.sid_ident],['STAR',g.star_ident],['GC',fmt(g.gc_distance,' NM')],['Route',fmt(g.route_distance,' NM')],['AIRAC',p.params.airac],['Contingency',g.cont_rule],['Step climbs',g.stepclimb_string]].map(([l,v])=>'<span>'+esc(l)+' <b>'+esc(val(v))+'</b></span>').join('')+'</div>'+(g.remarks?'<p class="ofp-muted">Remarks: '+esc(g.remarks)+'</p>':'')+'</div></div>'+
   '<div class="ofp-grid">'+weather(o,'Departure',unit(p))+weather(d,'Arrival',unit(p))+
   card('Cruise',rows([['Initial FL',fl(g.initial_altitude)],['Mach',fmt(g.cruise_mach,'',3)],['TAS',fmt(g.cruise_tas,' kt')],['Average wind',str(g.avg_wind_dir)&&str(g.avg_wind_spd)?g.avg_wind_dir+'° / '+g.avg_wind_spd+' kt':'—'],['Wind component',g.avg_wind_comp],['ISA deviation',fmt(g.avg_temp_dev,'°C')],['Cost index',g.costindex],['Climb profile',g.climb_profile],['Descent profile',g.descent_profile]]))+
   card('Times · UTC',rows([['Scheduled OUT / IN',utc(t.sched_out)+' / '+utc(t.sched_in)],['Scheduled OFF / ON',utc(t.sched_off)+' / '+utc(t.sched_on)],['Estimated OUT / IN',utc(t.est_out)+' / '+utc(t.est_in)],['Estimated OFF / ON',utc(t.est_off)+' / '+utc(t.est_on)],['Enroute',duration(t.est_time_enroute)],['Block',duration(first(t.est_block,t.sched_block))],['Endurance',duration(t.endurance)],['Taxi out / in',duration(t.taxi_out)+' / '+duration(t.taxi_in)]]))+
   fuelCard(p)+weightCard(p)+'</div>'+routeMap(p)+terrain(p)+navlog(p)+
   (p.alternates.length?p.alternates.map((a,i)=>weather(a,'Alternate '+(i+1),unit(p))).join(''):card('Alternate','<p class="ofp-muted">No alternate supplied.</p>'))+
   '<p class="ofp-muted ofp-footnote">Source: SimBrief OFP · — indicates unavailable data. Basic METAR decoding, raw TAF/ATIS/NOTAM when supplied. US-style ceiling/visibility categories are for reference only. Not for real-world flight.</p>';
  bindTerrain(p);
 }
 function apply(raw){if(!raw)return;const p=normalize(raw);render(p);try{localStorage.setItem(key,JSON.stringify(p));}catch{document.getElementById('ofp-summary')?.insertAdjacentHTML('beforeend','<p class="ofp-muted">Summary could not be saved locally; reimport after reload.</p>');}}
 function clear(){try{localStorage.removeItem(key);localStorage.removeItem(terrainCacheKey);}catch{}render(null);document.getElementById('brief-import').open=true;}
 window.CraBriefingSummary={apply,clear,normalize,metar,sampleRoute,ofpTerrain,fetchTerrain};
 try{const p=JSON.parse(localStorage.getItem(key)||'null');if(p?.origin?.icao_code&&p?.destination?.icao_code){render(p);document.getElementById('brief-import').open=false;}}catch{}
})();
