/* CRA private flight operations add-on. No backend, no account credentials. */
(() => {
'use strict';
// Parse in an inert template; only plain text ever reaches the live page.
function readOfp(html) {
 if (typeof html !== 'string' || !html.trim()) return { text:'', chapters:[] };
 const template = document.createElement('template');
 template.innerHTML = html;
 const lines = [];
 const markers = [];
 let offset = 0;
 let inMaps = false;
 function append(value) { lines.push(value); offset += value.length; }
 const ignored = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'IFRAME', 'OBJECT', 'SVG']);
 const blocks = new Set(['DIV', 'PRE', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TR']);
 function visit(node) {
  if (node.nodeType === 3) { append(node.data); return; }
  if (node.nodeType === 8) {
   const marker = node.data.trim().match(/^BKMK\/\/\/(.+?)\/\/\/(\d+)$/i);
   if (marker) {
    const label = marker[1].trim(), depth = Number(marker[2]);
    if (depth === 0) inMaps = /^maps$/i.test(label);
    markers.push({label, depth, offset, inMaps});
   }
   return;
  }
  if (node.nodeType !== 1 || ignored.has(node.tagName)) return;
  if (node.tagName === 'BR' || node.tagName === 'HR') { append('\n'); return; }
  const block = blocks.has(node.tagName);
  if (block) append('\n');
  node.childNodes.forEach(visit);
  if (block) append('\n');
 }
 template.content.childNodes.forEach(visit);
 const raw = lines.join('').replace(/\u00a0/g, ' ');
 const leading = raw.match(/^(?:[ \t]*\n)*/)[0].length;
 const text = raw.slice(leading).replace(/(?:\n[ \t]*)+$/g, '');
 const chapters = markers.flatMap(({label, depth, offset, inMaps}, i) => {
  if (!label || inMaps) return [];
  const next = markers[i + 1];
  const hasText = raw.slice(offset, next?.offset).trim();
  if (!hasText && !(next?.depth > depth) && !/^end of document$/i.test(label)) return [];
  return [{label, depth, offset:Math.min(text.length, Math.max(0, offset - leading))}];
 });
 if (!chapters.length) {
  const headings = [
   [/^\[\s*OFP\s*\]/i, 'OFP'],
   [/^PLANNED FUEL$/i, 'Summary and Fuel'],
   [/^ROUTING:$/i, 'Routing and Impacts'],
   [/^TIMES AND WEIGHTS$/i, 'Times and Weights'],
   [/^FLIGHT LOG$/i, 'Flight Log'],
   [/^WIND INFORMATION$/i, 'Wind Information'],
   [/^\[\s*ATC FLIGHT PLAN\s*\]/i, 'ATC Flight Plan'],
   [/^\[?\s*RUNWAY ANALYSIS\s*\]?$/i, 'Runway Analysis'],
   [/^\[?\s*AIRPORT WX LIST\s*\]?$/i, 'Airport WX List'],
   [/^\[?\s*NOTAMS?\s*\]?$/i, 'NOTAM'],
  ];
  const seen = new Set();
  let lineOffset = 0;
  for (const line of text.split('\n')) {
   const heading = headings.find(([pattern]) => pattern.test(line.trim()));
   if (heading && !seen.has(heading[1])) {
    seen.add(heading[1]);
    chapters.push({label:heading[1], offset:lineOffset});
   }
   lineOffset += line.length + 1;
  }
 }
 return {text, chapters};
}
function init(){
 const $=id=>document.getElementById(id), form=$('cra-dispatch-form');
 if (!form) return;
 const dashboardKeys=window.CraDashboardModel.keys;
 const flightPlanCacheKey='cra.flight-plan-cache.v1';
 const input=$('cra-pilot'), status=$('cra-status');
 let controller;
 try{input.value=localStorage.getItem('cra.private.simbriefPilot')||'';}catch(e){}
 const ofp = $('cra-ofp'), ofpText = $('cra-ofp-text'), copyStatus = $('cra-ofp-copy-status');
 const outline = $('cra-ofp-outline'), chapterPanel = $('cra-ofp-chapters'), chapterList = $('cra-ofp-chapter-list');
 function showOutline(open) {
  chapterPanel.classList.toggle('is-open', open);
  outline.setAttribute('aria-expanded', String(open));
 }
 outline.addEventListener('click', () => showOutline(outline.getAttribute('aria-expanded') !== 'true'));
 chapterPanel.addEventListener('keydown', event => {
  if (event.key === 'Escape' && outline.getAttribute('aria-expanded') === 'true' && outline.getClientRects().length) {
   showOutline(false);
   outline.focus();
  }
 });
 function renderOutline(chapters) {
  for (const chapter of chapters) {
   const row = document.createElement('li'), button = document.createElement('button');
   if (chapter.depth) row.className = 'outline-subsection';
   button.type = 'button';
   button.textContent = chapter.label;
   button.addEventListener('click', () => {
    showOutline(false);
    ofpText.focus();
    const textNode = ofpText.firstChild;
    if (!textNode) return;
    const range = document.createRange();
    range.setStart(textNode, chapter.offset);
    range.setEnd(textNode, Math.min(chapter.offset + 1, textNode.length));
    const top = range.getBoundingClientRect().top - ofpText.getBoundingClientRect().top;
    ofpText.scrollTop += top - parseFloat(getComputedStyle(ofpText).paddingTop);
    ofpText.scrollLeft = 0;
   });
   row.append(button);
   chapterList.append(row);
  }
  outline.hidden = chapters.length === 0;
  chapterPanel.hidden = chapters.length === 0;
 }
 function clear(){
  $('cra-plan').replaceChildren(); $('cra-route').hidden=true; $('cra-raw').hidden=true;
  ofp.hidden=true; ofpText.textContent=''; copyStatus.textContent='';
  showOutline(false); outline.hidden=true; chapterPanel.hidden=true; chapterList.replaceChildren();
 }
 function renderLoadedPlan(plan) {
  clear();
  for (const [label,entry] of plan.rows || []) {
   const div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
   dt.textContent=label;dd.textContent=value(entry);div.append(dt,dd);$('cra-plan').append(div);
  }
  $('cra-route-text').textContent=value(plan.route);$('cra-route').hidden=false;
  if (plan.formatted?.trim()) {
   ofpText.textContent=plan.formatted;ofp.hidden=false;ofpText.scrollTop=0;ofpText.scrollLeft=0;
   renderOutline(Array.isArray(plan.chapters)?plan.chapters:[]);
  }
  if (plan.rawUrl) {$('cra-raw').href=plan.rawUrl;$('cra-raw').hidden=false;}
 }
 function readCachedPlan() {
  try {
   const plan=JSON.parse(localStorage.getItem(flightPlanCacheKey));
   return plan?.version===1&&Array.isArray(plan.rows)&&typeof plan.formatted==='string'?plan:undefined;
  } catch(e) { return undefined; }
 }
 function saveCachedPlan(plan) {
  try { localStorage.setItem(flightPlanCacheKey,JSON.stringify({version:1,...plan})); return true; }
  catch(e) { return false; }
 }
 $('cra-ofp-copy').addEventListener('click', async () => {
  const text = ofpText.textContent;
  if (!text) return;
  try {
   await navigator.clipboard.writeText(text);
   if (ofpText.textContent === text) copyStatus.textContent = 'Flight plan copied.';
  } catch {
   if (ofpText.textContent !== text) return;
   const selection = window.getSelection();
   if (!selection) return;
   ofpText.focus();
   const range = document.createRange();
   range.selectNodeContents(ofpText);
   selection.removeAllRanges();
   selection.addRange(range);
   copyStatus.textContent = 'Flight plan selected. Press Ctrl+C or Command+C to copy.';
  }
 });
 $('cra-forget').onclick=()=>{controller?.abort(); controller=undefined; input.value='';try{localStorage.removeItem('cra.private.simbriefPilot');localStorage.removeItem(flightPlanCacheKey);}catch(e){} clear();status.textContent='Pilot ID and cached flight plan forgotten.';};
 const value=(v)=>v==null||v===''?'—':String(v);
 form.addEventListener('submit',async e=>{e.preventDefault();const id=input.value.trim();if(!/^\d+$/.test(id))return;controller?.abort();const request=new AbortController();controller=request;clear();try{localStorage.setItem('cra.private.simbriefPilot',id);}catch(e){}const url='https://www.simbrief.com/api/xml.fetcher.php?userid='+encodeURIComponent(id)+'&json=v2';$('cra-raw').href=url;$('cra-raw').hidden=false;status.textContent='Requesting latest generated flight…';const timer=setTimeout(()=>request.abort(),20000);
 try{const res=await fetch(url,{signal:request.signal,credentials:'omit',cache:'no-store'});if(!res.ok)throw Error('HTTP '+res.status);const d=await res.json();if(controller!==request)return;if(!d.origin?.icao_code||!d.destination?.icao_code)throw Error(d.fetch?.status||'No generated flight found');const g=d.general||{},f=d.fuel||{},w=d.weights||{},t=d.times||{},u=d.params?.units||'';const unit=u?' '+u:'';const dur=Number(t.est_time_enroute);const duration=t.est_time_enroute&&Number.isFinite(dur)?Math.floor(dur/3600)+'h '+Math.floor(dur%3600/60)+'m':'—';const rows=[['Departure',d.origin.icao_code],['Arrival',d.destination.icao_code],['Flight',g.icao_airline&&g.flight_number?g.icao_airline+g.flight_number:g.flight_number],['Aircraft',d.aircraft?.icaocode||d.aircraft?.name],['Cruise altitude (ft)',g.initial_altitude],['Enroute time',duration],['Block fuel',f.plan_ramp!=null?f.plan_ramp+unit:null],['Trip fuel',f.enroute_burn!=null?f.enroute_burn+unit:null],['Passengers',w.pax_count],['Takeoff weight',w.est_tow!=null?w.est_tow+unit:null],['Landing weight',w.est_ldw!=null?w.est_ldw+unit:null]];
 const {text:formatted, chapters} = readOfp(d.text?.plan_html);
 const loadedAt=new Date().toISOString();
 const cached={rows,route:g.route||'',formatted,chapters,rawUrl:url,loadedAt,pilotId:id};
 renderLoadedPlan(cached);
 const cachedSuccessfully=saveCachedPlan(cached);
 try {
  const flight=g.icao_airline&&g.flight_number?g.icao_airline+g.flight_number:g.flight_number||'';
  const altitude=String(g.initial_altitude||'');
  const cruiseLevel=/^\d+$/.test(altitude)?'FL'+Math.round(Number(altitude)/100):altitude;
  localStorage.setItem(dashboardKeys.plan,JSON.stringify({
   flight,departure:d.origin.icao_code||'',arrival:d.destination.icao_code||'',
   departureRunway:d.origin.plan_rwy||'',sid:g.sid_ident||'',arrivalRunway:d.destination.plan_rwy||'',star:g.star_ident||'',
   cruiseLevel,route:g.route||'',source:'ofp',loadedAt,ofpLoaded:Boolean(formatted.trim())
  }));
 } catch(e) { /* optional dashboard status */ }
 status.textContent = formatted.trim()
  ? 'Latest plan loaded' + (cachedSuccessfully ? ' and saved in this browser' : ', but this browser could not cache the full OFP') + '. Verify it matches your intended flight. To fill briefing fields, use Import from SimBrief on the Before Flight page.'
  : 'Flight summary loaded, but SimBrief did not include a formatted OFP. Generate the flight with LIDO selected and try again.';
 }catch(err){if(controller===request)status.textContent='Could not load plan: '+(err.name==='AbortError'?'Request timed out or cancelled.':err.message)+'. Generate a flight in SimBrief, or use Open raw plan to check browser access.';}finally{clearTimeout(timer);}});
 const cachedPlan=readCachedPlan();
 if (cachedPlan) {
  renderLoadedPlan(cachedPlan);
  if (!input.value&&cachedPlan.pilotId) input.value=String(cachedPlan.pilotId);
  const loaded=new Date(cachedPlan.loadedAt);
  const loadedLabel=Number.isNaN(loaded.valueOf())?'previously':loaded.toLocaleString([],{dateStyle:'medium',timeStyle:'short'});
  status.textContent='Restored cached flight plan loaded '+loadedLabel+'. Use Load latest flight to check for a newer SimBrief OFP.';
 }
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
