import {relationshipStyle,evidenceDate} from './ecosystem-model.js?v=ce095d052c03';

const COLORS={'Stablecoins':'var(--blue)','Tokenised assets':'var(--violet)','Tokenised deposits':'var(--amber)','Fiat payments':'var(--accent)','Blockchain infrastructure':'var(--green)','Corporate affiliation':'var(--muted)'};
const shortCountry=c=>c==='United Kingdom'?'UK':c==='United States'?'US':c;
const country=n=>n.type==='Asset'?'Instruments':n.country || 'Unreviewed';
function wrap(text,limit=18){const words=String(text || '').split(/\s+/),lines=[''];for(const w of words){if((lines.at(-1)+' '+w).trim().length>limit&&lines.at(-1))lines.push(w);else lines[lines.length-1]=(lines.at(-1)+' '+w).trim();}return lines.slice(0,4);}
export function graphMarkup({nodes,edges,focus,width,esc,data,selectedEdge}) {
  const groups=[...new Set(nodes.map(country))],W=Math.max(320,Math.round(width),groups.length*156);
  const focal=nodes.find(n=>n.id===focus);groups.sort((a,b)=>Number(b===country(focal || {}))-Number(a===country(focal || {}))||a.localeCompare(b));
  const maxRows=Math.max(1,...groups.map(g=>nodes.filter(n=>country(n)===g).length)),lane=W/groups.length,H=Math.max(370,maxRows*168+100);
  const nodeW=Math.min(178,Math.max(94,lane-26)),nodeH=112,positions=new Map();
  for(const g of groups){const group=nodes.filter(n=>country(n)===g),col=groups.indexOf(g);group.sort((a,b)=>Number(b.id===focus)-Number(a.id===focus)||a.name.localeCompare(b.name));group.forEach((n,i)=>positions.set(n.id,{x:lane*col+lane/2,y:76+(H-98)*(i+.5)/group.length}));}
  const paths=edges.map((edge,i)=>{
    const a=positions.get(edge.from),b=positions.get(edge.to),style=relationshipStyle(edge,data),color=COLORS[style.domain];
    let ax,ay,bx,by,d;
    if(Math.abs(a.x-b.x)<1){const down=b.y>a.y;ax=a.x;ay=a.y+(down?nodeH/2:-nodeH/2);bx=b.x;by=b.y+(down?-nodeH/2:nodeH/2);d=`M${ax},${ay} C${ax+45},${ay+(by-ay)*.3} ${bx+45},${by-(by-ay)*.3} ${bx},${by}`;}
    else{const right=b.x>a.x;ax=a.x+(right?nodeW/2:-nodeW/2);ay=a.y;bx=b.x+(right?-nodeW/2:nodeW/2);by=b.y;const mx=(ax+bx)/2;d=`M${ax},${ay} C${mx},${ay} ${mx},${by} ${bx},${by}`;}
    const dash=style.pattern==='pilot'?'8 5':style.pattern==='historical'?'2 5':'';
    const label=style.domain==='Tokenised deposits'?'Deposit POC':style.domain==='Corporate affiliation'?'Group affiliation':style.domain==='Tokenised assets'?'Asset / distribution':style.domain==='Stablecoins'?'Stablecoin rails':style.domain==='Blockchain infrastructure'?'Network infrastructure':'Payment rails';
    const lx=(ax+bx)/2+(Math.abs(a.x-b.x)<1?30:0),ly=(ay+by)/2-12+(i%2)*24;
    return `<defs><marker id="ei-arrow-${i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${color}"/></marker></defs><path d="${d}" fill="none" stroke="${color}" stroke-width="${edge.id===selectedEdge?3.5:2.5}" ${dash?`stroke-dasharray="${dash}"`:''} marker-end="url(#ei-arrow-${i})"/><path class="ei-graph-edge-hit" d="${d}" fill="none" stroke="transparent" stroke-width="18" data-eco="graph-edge" data-id="${esc(edge.id)}"><title>${esc(edge.label+' · '+edge.status)}</title></path><g data-eco="graph-edge" data-id="${esc(edge.id)}" class="ei-graph-edge-label" transform="translate(${lx},${ly})"><rect x="-66" y="-12" width="132" height="25" rx="6"/><text text-anchor="middle" y="5" fill="${color}">${i+1} · ${label}</text></g>`;
  }).join('');
  const nodeMarkup=nodes.map(n=>{const p=positions.get(n.id),lines=wrap(n.type==='Asset'?(n.symbol || n.name):n.name,nodeW<120?13:20),tx=p.x-nodeW/2,ty=p.y-nodeH/2;
    const logo=n.logo?`<rect x="${nodeW/2-36}" y="9" width="72" height="29" rx="5" fill="${n.logoVariant==='dark'?'#102827':'#fff'}"/><image href="../${esc(n.logo)}" x="${nodeW/2-32}" y="12" width="64" height="23" preserveAspectRatio="xMidYMid meet"/>`:'';
    const top=n.logo?55:27;return `<g class="ei-country-graph-node ${n.id===focus?'focused':''}" transform="translate(${tx},${ty})"><rect width="${nodeW}" height="${nodeH}" rx="10"/><a href="#/${n.type==='Asset'?'asset':'company'}/${encodeURIComponent(n.name)}" aria-label="Open ${esc(n.name)} profile">${logo}<text x="${nodeW/2}" y="${top}" text-anchor="middle">${lines.map((l,i)=>`<tspan x="${nodeW/2}" dy="${i?16:0}">${esc(l)}</tspan>`).join('')}</text><title>${esc(n.name+' · '+(n.type==='Asset'?n.category:country(n)))}</title></a><text class="ei-country-graph-meta" x="${nodeW/2}" y="${nodeH-10}" text-anchor="middle">${esc(n.type==='Asset'?'Instrument / product':n.id===focus?'Selected organisation':'Open profile')}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="ei-country-graph" role="img" aria-label="Country-grouped documented relationships for ${esc(focal?.name || 'the ecosystem')}"><title>Connected relationships by country</title><desc>Colour identifies the relationship type. Solid means documented, dashed means plan or pilot, dotted means historical. Select an arrow or numbered label to inspect source evidence. Nodes open full profiles. The equivalent relationship table is also available.</desc>${groups.map((g,i)=>`<rect class="ei-country-lane ${i%2?'alternate':''}" x="${i*lane+3}" y="3" width="${lane-6}" height="${H-6}" rx="10"/><text class="ei-country-lane-title" x="${i*lane+lane/2}" y="31" text-anchor="middle">${esc(shortCountry(g))}</text>`).join('')}${paths}${nodeMarkup}</svg>`;
}

export function mountCountryGraphs(C) {
  for(const host of document.querySelectorAll('[data-country-graph]')){
    const {focus,edge}=host.dataset,d=C.S.ecosystem;if(!d)continue;
    const edges=d.relationships.filter(e=>e.from===focus||e.to===focus),ids=new Set(edges.flatMap(e=>[e.from,e.to]));ids.add(focus);
    const nodes=[...d.companies,...d.assets].filter(n=>ids.has(n.id));
    const paint=()=>{host.innerHTML=graphMarkup({nodes,edges,focus,width:host.clientWidth,esc:C.esc,data:d,selectedEdge:edge});};paint();
    const observer=new ResizeObserver(()=>{if(host.isConnected)paint();else observer.disconnect();});observer.observe(host);
  }
}
