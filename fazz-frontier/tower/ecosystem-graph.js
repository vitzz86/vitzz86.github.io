import {relationshipStyle,evidenceDate} from './ecosystem-model.js?v=51ac1440a808';

const COLORS={'Stablecoins':'var(--blue)','Tokenised assets':'var(--violet)','Tokenised deposits':'var(--amber)','Fiat payments':'var(--accent)','Blockchain infrastructure':'var(--green)','Corporate affiliation':'var(--muted)'};
const shortCountry=c=>c==='United Kingdom'?'UK':c==='United States'?'US':c;
const country=n=>n.type==='Asset'?'Instruments':n.country || 'Unreviewed';
function wrap(text,limit=20){
  const words=String(text||'').split(/\s+/).flatMap(w=>w.length>limit?w.match(new RegExp('.{1,'+limit+'}','g')):[w]),lines=[''];
  for(const w of words){if((lines.at(-1)+' '+w).trim().length>limit&&lines.at(-1))lines.push(w);else lines[lines.length-1]=(lines.at(-1)+' '+w).trim();}return lines;
}
function roundedPath(points,radius=10){
  let d=`M${points[0].x},${points[0].y}`;
  for(let i=1;i<points.length-1;i++){
    const a=points[i-1],b=points[i],c=points[i+1],ab=Math.hypot(b.x-a.x,b.y-a.y),bc=Math.hypot(c.x-b.x,c.y-b.y),r=Math.min(radius,ab/2,bc/2);
    if(!ab||!bc){d+=` L${b.x},${b.y}`;continue;}
    d+=` L${b.x-(b.x-a.x)*r/ab},${b.y-(b.y-a.y)*r/ab} Q${b.x},${b.y} ${b.x+(c.x-b.x)*r/bc},${b.y+(c.y-b.y)*r/bc}`;
  }
  return d+` L${points.at(-1).x},${points.at(-1).y}`;
}
export function countryGraphLayout({nodes,edges,focus,width}){
  const focal=nodes.find(n=>n.id===focus),groups=[...new Set(nodes.map(country))];
  groups.sort((a,b)=>Number(b===country(focal||{}))-Number(a===country(focal||{}))||a.localeCompare(b));
  const W=Math.max(320,Math.round(width)||320,groups.length*260),lane=W/Math.max(1,groups.length),nodeW=180;
  const names=new Map(nodes.map(n=>[n.id,wrap(n.type==='Asset'?(n.symbol&&n.name.includes(n.symbol)?n.name:n.symbol?n.symbol+' · '+n.name:n.name):n.name)]));
  const nodeH=Math.max(132,...nodes.map(n=>(n.logo?64:42)+names.get(n.id).length*16+22)),rowGap=40;
  const top=70+edges.length*30,maxRows=Math.max(1,...groups.map(g=>nodes.filter(n=>country(n)===g).length)),body=maxRows*(nodeH+rowGap),H=top+body+26,positions=new Map();
  for(const [col,g]of groups.entries()){
    const group=nodes.filter(n=>country(n)===g).sort((a,b)=>Number(b.id===focus)-Number(a.id===focus)||a.name.localeCompare(b.name));
    group.forEach((n,i)=>positions.set(n.id,{id:n.id,x:lane*(col+.5),y:top+body*(i+.5)/group.length,w:nodeW,h:nodeH,lines:names.get(n.id)}));
  }
  const routes=edges.map((edge,i)=>{
    const a=positions.get(edge.from),b=positions.get(edge.to),same=a.x===b.x,right=b.x>=a.x,dir=right?1:-1;
    const port=(id)=>{const attached=edges.filter(e=>e.from===id||e.to===id),index=attached.findIndex(e=>e.id===edge.id);return (index-(attached.length-1)/2)*Math.min(14,70/Math.max(1,attached.length-1));};
    const ax=a.x+dir*nodeW/2,ay=a.y+port(a.id),bx=b.x-dir*nodeW/2,by=b.y+port(b.id),trackY=65+i*30,offset=14+(i%3)*3;
    const points=same?[{x:ax,y:ay},{x:ax+offset,y:ay},{x:ax+offset,y:by},{x:b.x+nodeW/2,y:by}]:[{x:ax,y:ay},{x:ax+dir*offset,y:ay},{x:ax+dir*offset,y:trackY},{x:bx-dir*offset,y:trackY},{x:bx-dir*offset,y:by},{x:bx,y:by}];
    return {edge,number:i+1,points,path:roundedPath(points),badge:{x:same?ax+offset:(ax+bx)/2,y:same?(ay+by)/2:trackY,r:12}};
  });
  return {width:W,height:H,lane,groups,nodes:[...positions.values()],routes};
}
export function graphMarkup({nodes,edges,focus,width,esc,data,selectedEdge}){
  const layout=countryGraphLayout({nodes,edges,focus,width}),focal=nodes.find(n=>n.id===focus),positions=new Map(layout.nodes.map(n=>[n.id,n]));
  const paths=layout.routes.map(({edge,number,points,path,badge},i)=>{
    const style=relationshipStyle(edge,data),color=COLORS[style.domain],dash=style.pattern==='pilot'?'8 5':style.pattern==='historical'?'2 5':'';
    const on=edge.id===selectedEdge,state=selectedEdge?(on?'is-selected':'is-dimmed'):'';
    return `<g class="ei-graph-route ${state}" data-route="${esc(edge.id)}"><defs><marker id="ei-arrow-${i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${color}"/></marker></defs><path class="ei-graph-line" d="${path}" fill="none" stroke="${color}" stroke-width="${on?4:2.5}" ${dash?`stroke-dasharray="${dash}"`:''} marker-end="url(#ei-arrow-${i})"/><path class="ei-graph-edge-hit" d="${path}" fill="none" stroke="transparent" stroke-width="18" data-eco="graph-edge" data-id="${esc(edge.id)}"><title>${number}. ${esc(edge.label+' · '+edge.status)}</title></path></g>`;
  }).join('');
  const nodeMarkup=nodes.map(n=>{
    const p=positions.get(n.id),tx=p.x-p.w/2,ty=p.y-p.h/2,logo=n.logo?`<rect x="${p.w/2-36}" y="10" width="72" height="29" rx="5" fill="${n.logoVariant==='dark'?'#102827':'#fff'}"/><image href="../${esc(n.logo)}" x="${p.w/2-32}" y="13" width="64" height="23" preserveAspectRatio="xMidYMid meet"/>`:`<rect x="${p.w/2-36}" y="10" width="72" height="29" rx="5" fill="#eef2f2"/><text class="ei-graph-mono" x="${p.w/2}" y="29" text-anchor="middle">${esc(n.type==='Asset'&&n.symbol?String(n.symbol).slice(0,6):String(n.name||'?').replace(/\([^)]*\)/g,'').trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase())}</text>`,top=58;
    return `<g class="ei-country-graph-node ${n.id===focus?'focused':''}" transform="translate(${tx},${ty})"><rect width="${p.w}" height="${p.h}" rx="10"/><a href="#/${n.type==='Asset'?'asset':'company'}/${encodeURIComponent(n.name)}" aria-label="Open ${esc(n.name)} profile">${logo}<text x="${p.w/2}" y="${top}" text-anchor="middle">${p.lines.map((l,i)=>`<tspan x="${p.w/2}" dy="${i?16:0}">${esc(l)}</tspan>`).join('')}</text><title>${esc(n.name+' · '+(n.type==='Asset'?n.category:country(n)))}</title></a><text class="ei-country-graph-meta" x="${p.w/2}" y="${p.h-13}" text-anchor="middle">${esc(n.type==='Asset'?'Instrument / product':n.id===focus?'Selected organisation':'Open profile')}</text></g>`;
  }).join('');
  const badges=layout.routes.map(({edge,number,badge})=>{const color=COLORS[relationshipStyle(edge,data).domain],on=edge.id===selectedEdge,state=selectedEdge?(on?'is-selected':'is-dimmed'):'';return `<g data-eco="graph-edge" data-id="${esc(edge.id)}" role="button" tabindex="0" aria-pressed="${on}" aria-label="Relationship ${number}: ${esc(edge.label)}" class="ei-graph-edge-label ${state}" transform="translate(${badge.x},${badge.y})"><circle r="${on?14:12}" stroke="${color}" style="fill:${on?color:'var(--surface)'}"/><text text-anchor="middle" y="4" style="fill:${on?'#fff':color}">${number}</text></g>`;}).join('');
  return `<svg viewBox="0 0 ${layout.width} ${layout.height}" width="${layout.width}" height="${layout.height}" class="ei-country-graph" role="img" aria-label="Country-grouped documented relationships for ${esc(focal?.name||'the ecosystem')}"><desc>Numbered arrows correspond to the relationship key beneath the map. Colour identifies relationship type; dashed means plan or pilot and dotted means historical. Each institution and instrument opens a full profile.</desc>${layout.groups.map((g,i)=>`<rect class="ei-country-lane ${i%2?'alternate':''}" x="${i*layout.lane+3}" y="3" width="${layout.lane-6}" height="${layout.height-6}" rx="10"/><text class="ei-country-lane-title" x="${i*layout.lane+layout.lane/2}" y="30" text-anchor="middle">${esc(shortCountry(g))}</text>`).join('')}${paths}${nodeMarkup}${badges}</svg>`;
}

const graphState=new WeakMap();
// Paint one map. Only the SVG inside the host changes; the rest of the page is untouched.
export function paintCountryGraph(C,host,{force=false}={}){
  const st=graphState.get(host),d=C.S.ecosystem;if(!st||!d)return;
  const width=host.clientWidth,edge=host.dataset.edge||'';
  if(!force&&width===st.width&&edge===st.edge)return;
  st.width=width;st.edge=edge;
  host.innerHTML=graphMarkup({nodes:st.nodes,edges:st.edges,focus:st.focus,width,esc:C.esc,data:d,selectedEdge:edge});
}
export function mountCountryGraphs(C,root=document) {
  for(const host of root.querySelectorAll('[data-country-graph]')){
    const {focus}=host.dataset,d=C.S.ecosystem;if(!d)continue;
    const prev=graphState.get(host);
    if(prev&&prev.focus===focus&&prev.data===d){paintCountryGraph(C,host);continue;}
    prev?.observer?.disconnect();
    const edges=d.relationships.filter(e=>e.from===focus||e.to===focus),ids=new Set(edges.flatMap(e=>[e.from,e.to]));ids.add(focus);
    const nodes=[...d.companies,...d.assets].filter(n=>ids.has(n.id));
    const st={focus,data:d,edges,nodes,width:-1,edge:null,frame:0};graphState.set(host,st);
    paintCountryGraph(C,host,{force:true});
    // Repaint on real width changes only, at most once per animation frame.
    st.observer=new ResizeObserver(()=>{if(!host.isConnected){st.observer.disconnect();return;}cancelAnimationFrame(st.frame);st.frame=requestAnimationFrame(()=>paintCountryGraph(C,host));});
    st.observer.observe(host);
  }
}
