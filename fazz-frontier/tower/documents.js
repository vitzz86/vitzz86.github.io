export function registerDocuments(C){
 const {V,S,esc,card}=C;
 const pageImage=(doc,n)=>{const base=typeof location!=='undefined'&&location.hostname.endsWith('.chatgpt.site')?'https://vitzz86.github.io/fazz-frontier/tower/documents/':'documents/';return base+'pages/'+(doc.pagePrefix||(doc.id==='deck'?'deck-':'summary-'))+String(n).padStart(2,'0')+'.png';};
 V.documents=q=>{
  const data=S.documents,docs=data?.documents || [];
  if(!docs.length)return '<div class="empty">Strategy documents are unavailable. Reload the published data or open the original files.</div>';
  const selected=docs.find(d=>d.id===q.get('doc')) || docs[0];
  const web=d=>!d.web?'':typeof location==='undefined'?d.web:new URL(d.web,location.href.split('#')[0]).href;
  const cards=docs.map(d=>`<article class="doc-card ${d.id===selected.id?'on':''}"><a class="doc-thumb ${d.orientation||''}" href="#/documents?doc=${esc(d.id)}" aria-label="Read ${esc(d.title)} here"><img src="documents/${esc(d.thumbnail)}" alt="" loading="lazy"></a><div class="doc-meta"><p class="eyebrow">${esc(d.label||d.title)}</p><h3>${esc(d.title)}</h3><p class="tiny muted">${d.pages} page${d.pages>1?'s':''} · ${(d.bytes/1048576).toFixed(1)} MB PDF</p><div class="row" style="gap:6px;flex-wrap:wrap"><a class="btn sm ${d.id===selected.id?'primary':''}" href="#/documents?doc=${esc(d.id)}">Read here</a>${d.web?`<a class="btn sm" href="${esc(web(d))}" target="_blank" rel="noopener">Open in new tab ↗</a>`:''}<a class="btn sm" href="documents/${esc(d.file)}" target="_blank" rel="noopener" download>Download PDF ↓</a></div></div></article>`).join('');
  const pages=Array.from({length:selected.pages},(_,k)=>k+1);
  return `<div class="page-head"><div><p class="eyebrow">Source documents · strategy and product</p><h1>Strategy documents</h1><p class="lede">The product overview, the full Open Capital Network deck and the one-pager. Read them here as one continuous scroll, open the standalone page in a new tab, or download the unchanged PDF.</p></div></div>
  <div class="doc-cards no-print">${cards}</div>
  <section class="doc-reader" aria-label="${esc(selected.title)}"><div class="doc-bar"><b>${esc(selected.title)}</b><span class="tiny">${selected.pages} page${selected.pages>1?'s':''}</span>${selected.pages>1?`<select data-doc-jump aria-label="Jump to page">${pages.map(n=>`<option value="${n}">Page ${n} of ${selected.pages}</option>`).join('')}</select>`:''}<span style="flex:1"></span><button class="btn sm" data-document-open="${esc(selected.id)}" data-page="1">Full-screen reader</button>${selected.web?`<a class="btn sm" href="${esc(web(selected))}" target="_blank" rel="noopener">Open in new tab ↗</a>`:''}<a class="btn sm primary" href="documents/${esc(selected.file)}" target="_blank" rel="noopener" download>Download PDF ↓</a></div>
  <div class="doc-pages ${selected.orientation||''}">${pages.map(n=>`<figure class="doc-page" id="docpage-${n}"><img data-document-open="${esc(selected.id)}" data-page="${n}" tabindex="0" role="button" src="${esc(pageImage(selected,n))}" alt="${esc(selected.title)} — page ${n} of ${selected.pages}" loading="${n<3?'eager':'lazy'}" decoding="async"><figcaption><span>${esc(selected.label||selected.title)}</span><span>Page ${n} / ${selected.pages}</span></figcaption></figure>`).join('')}</div>
  <p class="tiny muted" style="text-align:center">Click a page to open the full-screen reader with zoom. The PDF keeps selectable text${selected.id==='overview'?' and clickable links to the live platform':''}.</p></section>
  ${selected.id!=='overview'?`<details class="card" style="margin-top:16px"><summary>Document checks and file integrity</summary><p class="small">${esc(data.method)}</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Check</th><th>Result</th><th>Scope</th></tr></thead><tbody>${(data.checks || []).map(c=>`<tr><td class="small"><b>${esc(c.area)}</b><br><a href="#/documents?doc=deck" data-doc-goto="${c.page}">Deck p${c.page}</a></td><td class="small">${esc(c.result)}</td><td><span class="pill ${c.status==='Checked'?'blue':'amber'}">${esc(c.status)}</span></td></tr>`).join('')}</tbody></table></div><p class="note">These checks establish selected document/model consistency. They do not verify every underlying claim, the forecast assumptions or regulatory applicability. Working records may change after this check.</p></details>`:''}
  ${selected.id==='deck'?`<details class="card" style="margin-top:16px" open><summary>Deck contents</summary><div class="doc-toc">${(data.chapters || []).map(c=>`<button class="btn sm" data-doc-goto="${c.page}">p${c.page} · ${esc(c.label)}</button>`).join('')}</div></details>`:''}`;
 };
 if(typeof document!=='undefined'){
  const go=n=>{const el=document.getElementById('docpage-'+n);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});};
  document.addEventListener('change',e=>{if(e.target.matches('[data-doc-jump]'))go(e.target.value);});
  document.addEventListener('click',e=>{const t=e.target.closest('[data-doc-goto]');if(!t)return;e.preventDefault();if(!document.getElementById('docpage-1')||!/doc=deck/.test(location.hash)){location.hash='#/documents?doc=deck';setTimeout(()=>go(t.dataset.docGoto),400);}else go(t.dataset.docGoto);});
 }
 let full=null;
 function imageFor(doc,page){return pageImage(doc,page);}
 function fullRender(){
  const d=document.querySelector('#document-reader'),doc=(S.documents?.documents || []).find(x=>x.id===full.doc);if(!doc)return;
  const maxWidth=full.zoom==='page'?'width:100%;height:100%;max-width:100%;object-fit:contain;object-position:center':full.zoom==='fit'?'width:100%;height:auto;max-width:100%':`width:${Number(full.zoom)}%;height:auto;max-width:none`;
  d.innerHTML=`<div class="mh" style="flex-wrap:wrap;gap:10px;flex-shrink:0"><h2 style="margin:0;font-size:18px">${esc(doc.title)}</h2><button class="btn sm" data-reader="close" aria-label="Close full-screen reader">Close ✕</button></div><div class="row" style="padding:10px 16px;gap:8px;flex-shrink:0;border-bottom:1px solid var(--line)"><button class="btn sm" data-reader="previous" ${full.page===1?'disabled':''}>Previous</button><select data-reader-page aria-label="Full-screen page">${Array.from({length:doc.pages},(_,k)=>`<option value="${k+1}" ${full.page===k+1?'selected':''}>${k+1} / ${doc.pages}</option>`).join('')}</select><button class="btn sm" data-reader="next" ${full.page===doc.pages?'disabled':''}>Next</button><button class="btn sm" data-reader="minus" aria-label="Zoom out">−</button><span class="small">${full.zoom==='fit'?'Fit width':full.zoom==='page'?'Fit page':full.zoom+'%'}</span><button class="btn sm" data-reader="plus" aria-label="Zoom in">+</button><button class="btn sm" data-reader="fit">Fit width</button><button class="btn sm" data-reader="page">Fit page</button><span class="tiny muted">← → pages · Zoom for small text · Esc closes</span></div><div id="document-reader-page" style="flex:1;min-height:0;min-width:0;overflow:auto;background:#343638;display:flex;align-items:flex-start;padding:12px;box-sizing:border-box"><img src="${esc(imageFor(doc,full.page))}" alt="${esc(doc.title)} page ${full.page}" draggable="false" style="display:block;flex-shrink:0;height:auto;margin:0 auto;${maxWidth}"></div>`;
 }
 function openFull(id,page){
  if(!document.querySelector('#document-reader')){const d=document.createElement('dialog');d.id='document-reader';d.setAttribute('aria-label','Full-screen document reader');d.style.cssText='position:fixed;inset:0;margin:auto;width:calc(100vw - 16px);height:calc(100dvh - 16px);max-width:none;max-height:none;padding:0;border:1px solid var(--line);border-radius:10px;background:var(--surface);color:var(--ink);overflow:hidden';document.body.append(d);}
  const d=document.querySelector('#document-reader');full={doc:id,page:+page || 1,zoom:'page'};fullRender();if(!d.open)d.showModal();d.style.display='flex';d.style.flexDirection='column';d.onclose=()=>{d.style.display='none';full=null;};
 }
 if(typeof document!=='undefined'){
  document.addEventListener('click',e=>{const button=e.target.closest('[data-document-open],[data-reader]');if(!button)return;e.preventDefault();
   if(button.dataset.documentOpen){openFull(button.dataset.documentOpen,button.dataset.page);return;}
   if(!full)return;const action=button.dataset.reader,doc=S.documents.documents.find(x=>x.id===full.doc);
   if(action==='close'){document.querySelector('#document-reader').close();return;}
   if(action==='previous')full.page=Math.max(1,full.page-1);if(action==='next')full.page=Math.min(doc.pages,full.page+1);
   if(action==='plus')full.zoom=Math.min(300,(typeof full.zoom==='number'?full.zoom:100)+25);
   if(action==='minus')full.zoom=Math.max(25,(typeof full.zoom==='number'?full.zoom:100)-25);
   if(action==='fit')full.zoom='fit';if(action==='page')full.zoom='page';fullRender();
  });
  document.addEventListener('change',e=>{if(e.target.matches('[data-reader-page]')&&full){full.page=+e.target.value;fullRender();}});
  document.addEventListener('keydown',e=>{if(e.target.matches('[data-document-open]')&&['Enter',' '].includes(e.key)){e.preventDefault();openFull(e.target.dataset.documentOpen,e.target.dataset.page);}if(full&&['ArrowLeft','ArrowRight'].includes(e.key)&&!e.target.matches('input,select,textarea')){e.preventDefault();const doc=S.documents.documents.find(x=>x.id===full.doc);full.page=Math.max(1,Math.min(doc.pages,full.page+(e.key==='ArrowRight'?1:-1)));fullRender();}});
 }
 return {openFull};
}
