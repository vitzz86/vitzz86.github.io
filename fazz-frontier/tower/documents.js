export function registerDocuments(C){
 const {V,S,esc,card}=C;
 V.documents=q=>{
  const data=S.documents,docs=data?.documents || [];
  if(!docs.length)return '<div class="empty">Strategy documents are unavailable. Reload the published data or open the original files.</div>';
  const selected=docs.find(d=>d.id===q.get('doc')) || docs.find(d=>d.id==='summary') || docs[0];
  const page=Math.max(1,Math.min(selected.pages,parseInt(q.get('page'),10)||1));
  const zoom=['fit','100','150'].includes(q.get('zoom'))?q.get('zoom'):'fit';
  const privateHost=typeof location!=='undefined'&&location.hostname.endsWith('.chatgpt.site');
  const imageBase=privateHost?'https://vitzz86.github.io/fazz-frontier/tower/documents/':'documents/';
  const image=imageBase+'pages/'+(selected.id==='deck'?'deck-'+String(page).padStart(2,'0'):'summary-01')+'.png';
  const file='documents/'+selected.file;
  const jump=n=>'#/documents?doc='+selected.id+'&page='+n+(zoom!=='fit'?'&zoom='+zoom:'');
  return `<div class="page-head"><div><p class="eyebrow">Source strategy · November 2026</p><h1>Strategy documents</h1><p class="lede">Choose the deck or one-pager, read a page, or download the unchanged original PDF.</p></div></div>
  <div class="seg no-print" role="group" aria-label="Choose document" style="margin-bottom:16px">${docs.map(d=>`<a class="btn ${d.id===selected.id?'primary':''}" href="#/documents?doc=${esc(d.id)}&page=1" ${d.id===selected.id?'aria-current="true"':''}>${d.id==='deck'?'Full deck':'One-pager'}</a>`).join('')}</div>
  <section class="card"><div class="card-h"><h2>${esc(selected.title)}</h2><span class="small">${page}/${selected.pages} · ${(selected.bytes/1048576).toFixed(2)} MB PDF</span></div>
  <div class="row no-print" style="margin-bottom:14px">${selected.pages>1?`<a class="btn sm" href="${jump(Math.max(1,page-1))}" ${page===1?'aria-disabled="true"':''}>Previous</a><select data-qk="page" aria-label="Document page">${Array.from({length:selected.pages},(_,k)=>`<option value="${k+1}" ${k+1===page?'selected':''}>Page ${k+1} of ${selected.pages}</option>`).join('')}</select><a class="btn sm" href="${jump(Math.min(selected.pages,page+1))}" ${page===selected.pages?'aria-disabled="true"':''}>Next</a>`:''}<select data-qk="zoom" aria-label="Page zoom"><option value="fit" ${zoom==='fit'?'selected':''}>Fit width</option><option value="100" ${zoom==='100'?'selected':''}>Actual size</option><option value="150" ${zoom==='150'?'selected':''}>Enlarge 150%</option></select><button class="btn sm primary" data-document-open="${esc(selected.id)}" data-page="${page}">Full-screen reader</button><a class="btn sm" href="${esc(file+'#page='+page)}" target="_blank" rel="noopener">Open original PDF</a><a class="btn sm primary" href="${esc(file)}" download>Download PDF</a></div>
  <div class="tbl-wrap" style="max-height:80vh;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:8px"><img data-document-page data-document-open="${esc(selected.id)}" data-page="${page}" tabindex="0" role="button" src="${esc(image)}" alt="${esc(selected.title)} — page ${page} of ${selected.pages}" style="display:block;height:auto;${zoom==='fit'?'width:100%;max-width:100%':zoom==='100'?'width:auto;max-width:none':'width:150%;max-width:none'}" decoding="async"></div>
  <p class="tiny muted">Click the page or Full-screen reader to expand. Use the zoom controls for small text; the original PDF supports text selection and search.</p></section>
  <details class="card" style="margin-top:16px"><summary>Document checks and file integrity</summary><p class="small">${esc(data.method)}</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Check</th><th>Result</th><th>Scope</th></tr></thead><tbody>${(data.checks || []).map(c=>`<tr><td class="small"><b>${esc(c.area)}</b><br><a href="#/documents?doc=deck&page=${c.page}">Deck p${c.page}</a></td><td class="small">${esc(c.result)}</td><td><span class="pill ${c.status==='Checked'?'blue':'amber'}">${esc(c.status)}</span></td></tr>`).join('')}</tbody></table></div><p class="note">These checks establish selected document/model consistency. They do not verify every underlying claim, the forecast assumptions or regulatory applicability. Working records may change after this check.</p><p class="tiny muted">Checked ${esc(data.checkedAt)}. Original SHA-256: <span style="overflow-wrap:anywhere">${esc(selected.sha256)}</span>.</p><a class="small" href="#/strategy">Working programme</a> · <a class="small" href="#/reporting?for=ic">Current decision pack</a></details>
  ${selected.id==='deck'?`<details class="card" style="margin-top:16px"><summary>Deck contents</summary><div class="tbl-wrap"><table class="tbl"><tbody>${(data.chapters || []).map(c=>`<tr><td class="nowrap"><a href="#/documents?doc=deck&page=${c.page}">Page ${c.page}</a></td><td class="small">${esc(c.label)}</td></tr>`).join('')}</tbody></table></div></details>`:''}`;
 };
 let full=null;
 function imageFor(doc,page){const base=location.hostname.endsWith('.chatgpt.site')?'https://vitzz86.github.io/fazz-frontier/tower/documents/':'documents/';return base+'pages/'+(doc.id==='deck'?'deck-'+String(page).padStart(2,'0'):'summary-01')+'.png';}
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
