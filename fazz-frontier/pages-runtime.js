import {normalizeFeed,validateInitiative,validateResearch,isRelevantNews} from './domain.js?v=535a8fbb585a';
export const PAGES = typeof document!=='undefined' && document.documentElement.dataset.hosting==='github-pages';
export const CLOUD_WORKSPACE='https://fazz-frontier.samudravito4.chatgpt.site';
const KEY='fazz-frontier:pages-workspace:v1';
export function createPagesClient({fetchImpl=globalThis.fetch,storage=globalThis.localStorage,base='./',gateway='https://fazz-frontier-public-data.samudravito4.chatgpt.site',publicBase='https://raw.githubusercontent.com/vitzz86/vitzz86.github.io/main/fazz-frontier/'}={}){
 const cache=new Map(),cachedAt=new Map();
 const stamp=()=>new Date().toISOString();
 const readState=()=>{let r;try{r=JSON.parse(storage.getItem(KEY)||'{}');}catch{throw Error('Browser workspace cannot be read. No existing records have been replaced.');}return {records:[],research:[],newsReviews:{},regReviews:{},receipts:[],...r};};
 const saveState=s=>{try{storage.setItem(KEY,JSON.stringify(s));}catch{throw Error('Browser storage is unavailable. Export your records before closing this tab.');}};
 const locked=fn=>typeof window!=='undefined'&&globalThis.navigator?.locks?navigator.locks.request(KEY,fn):fn();
 const receipt=(s,action,id)=>{const r={id:crypto.randomUUID(),action,entity_id:id,created_at:stamp(),scope:'This browser only'};s.receipts=[r,...s.receipts].slice(0,100);return r;};
 async function json(url,options={}){const r=await fetchImpl(url,{...options,signal:options.signal||AbortSignal.timeout(25000)});if(!r.ok)throw Error('Source unavailable (HTTP '+r.status+')');return r.json();}
 async function data(name,fresh=false){const key='data/'+name+'.json';if(!fresh&&cache.has(key)&&Date.now()-(cachedAt.get(key)||0)<60000)return cache.get(key);let r;try{r=await json(publicBase+key+'?v='+Math.floor(Date.now()/60000),{cache:'no-store'});}catch{r=await json(base+key,{cache:'no-store'});}cache.set(key,r);cachedAt.set(key,Date.now());return r;}
 async function evidence(){const names=['intelligence','regulations','companies','news','learning','reviews','briefings'];const files=await Promise.all(names.map(n=>data(n)));const [i,r,c,n,l,v,b]=files;return [...i.signals,...i.products,...r.items,...c.items,...n.items,...l.modules,...b.items,...v.apps.flatMap(a=>[{...a,id:'app-'+a.id,title:a.name+' Google Play sample'},...a.items.map(x=>({...x,title:a.name+' · '+x.excerpt}))])];}
 async function publishedMonitor(fresh=false){try{return await data('public-monitor',fresh);}catch{return {news:{items:(await data('news',fresh)).items,updates:[],runs:[]},regulations:{checks:[],updates:[]}};}}
 async function newsMonitor(fresh=false){const p=await publishedMonitor(fresh),s=readState();return {...p.news,updates:(p.news.updates||[]).map(u=>({...u,reviewed_at:s.newsReviews[u.id]?.at||null,review_note:s.newsReviews[u.id]?.note||null}))};}
 async function monitor(fresh=false){const p=await publishedMonitor(fresh),s=readState();return {...p.regulations,updates:(p.regulations.updates||[]).map(u=>({...u,reviewed_at:s.regReviews[u.id]?.at||null,review_note:s.regReviews[u.id]?.note||null})),receipts:s.receipts};}
 async function provider(key){try{return await json(gateway+'/api/provider/'+encodeURIComponent(key),{cache:'no-store'});}catch(error){
  // Public browser-readable providers remain a direct fallback; no arbitrary URL proxy.
  const urls={chains:'https://api.llama.fi/chains',stablecoins:'https://stablecoins.llama.fi/stablecoins?includePrices=true',supplyHistory:'https://stablecoins.llama.fi/stablecoincharts/all'};
  if(urls[key]){const raw=await json(urls[key]);return {data:normalizeFeed(key,raw,stamp()),retrievedAt:stamp(),sourceUrl:urls[key]};}
  throw Error('Live provider unavailable. The last dated observation is retained.');
 }}
 async function tool(name,args){
  if(name==='search_evidence'){const q=String(args.query||'').toLowerCase(),rows=await evidence();return {results:rows.filter(r=>isRelevantNews(r.title||'',r.entity)&&JSON.stringify(r).toLowerCase().includes(q)).slice(0,30),basis:'Public evidence; local task adapter, no model inference.'};}
  if(name==='get_delivery_context'){const i=await data('intelligence'),s=readState();return {products:i.products,workstreams:i.workstreams,records:s.records,savedResearch:s.research,scope:'Browser-local workspace'};}
  if(name==='get_news_monitor')return newsMonitor();
  if(name==='get_source_monitor')return monitor();
  if(name==='check_news_updates'){const collection=await request('api/news/check',{method:'PUT'});return {...collection,executionScope:'Read live public collection; workspace review notes stay in this browser'};}
  throw Error('This action requires the authenticated cloud workspace. Open the private app to use connected agent tools.');
 }
 async function request(path,options={}){
  if(path.startsWith('data/'))return data(path.slice(5,-5));
  const s=readState(),body=options.body?JSON.parse(options.body):{},id=decodeURIComponent(path.split('/').at(-1));
  if(path.startsWith('api/provider/'))return provider(id);
  if(path==='api/workspace')return {records:s.records,storage:'Browser-local'};
  if(path==='api/research')return {records:s.research};
  if(path==='api/notifications')return monitor();
  if(path==='api/news/monitor')return newsMonitor();
  if(path==='api/news'||path==='api/news/check'){
   let collection;try{collection=await json(gateway+'/api/news',{cache:'no-store',signal:AbortSignal.timeout(55000)});cache.set('data/news.json',collection);}catch{collection=await data('news',true);}
   return {collection,detail:{baseline:false,newHeadlines:0,feeds:collection.feeds,collector:'Read-only public collection'},executionScope:'Live public retrieval; no private server record written'};
  }
  if(path==='api/regulations/check'){const m=await monitor(true),ids=body.sourceIds||[];return {results:m.checks.filter(x=>ids.includes(x.source_id)),scope:'Latest scheduled public fingerprints; no browser legal-source check is inferred'};}
  if(path.startsWith('api/news/review/')||path.startsWith('api/regulations/review/'))return locked(()=>{const current=readState(),key=path.startsWith('api/news/')?'newsReviews':'regReviews';if(typeof body.note!=='string'||body.note.trim().length<10||body.note.length>3000)throw Error('Provide a review note of 10–3000 characters');current[key][id]={note:body.note.trim(),at:stamp()};receipt(current,'local_source_review',id);saveState(current);return {ok:true};});
  if(path.startsWith('api/initiatives/'))return locked(()=>{const current=readState(),prior=current.records.find(r=>r.id===id);if((prior?.revision||0)!==(body.revision||0))throw Error('This record changed in another tab. Reload before editing.');const clean=validateInitiative(body),record={...clean,id,revision:(prior?.revision||0)+1,createdAt:prior?.createdAt||stamp(),updatedAt:stamp(),storageScope:'This browser only'};current.records=[...current.records.filter(r=>r.id!==id),record];receipt(current,'local_assessment_saved',id);saveState(current);return {record};});
  if(path.startsWith('api/research/')){const clean=validateResearch(body),index=new Map((await evidence()).map(x=>[x.id,x]));if(clean.evidenceIds.some(x=>!index.has(x)))throw Error('Select known public evidence.');return locked(()=>{const current=readState(),prior=current.research.find(r=>r.id===id);if((prior?.revision||0)!==(body.revision||0))throw Error('This research record changed. Reload before editing.');const record={...clean,id,revision:(prior?.revision||0)+1,createdAt:prior?.createdAt||stamp(),updatedAt:stamp(),evidence:clean.evidenceIds.map(x=>{const r=index.get(x);return {id:r.id,title:r.title||r.code||r.name,sourceUrl:r.sourceUrl,date:r.date||r.publishedAt||null,basis:'Source-linked public evidence; saved in this browser'};}),storageScope:'This browser only'};current.research=[...current.research.filter(r=>r.id!==id),record];receipt(current,'local_research_saved',id);saveState(current);return {record};});}
  if(path==='mcp'){try{const result=await tool(body.params?.name,body.params?.arguments||{});return {jsonrpc:'2.0',id:body.id,result:{content:[{type:'text',text:JSON.stringify(result)}]}};}catch(e){return {jsonrpc:'2.0',id:body.id,error:{message:e.message}};}}
  throw Error('This operation requires the authenticated cloud workspace.');
 }
 return {request};
}
