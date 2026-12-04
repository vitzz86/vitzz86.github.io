// Public Google Play chart positions, never estimated download counts.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

export function rankApps(apps, charts, at) {
  return apps.map(a=>{
    const category=a.genreId || null;
    const chart=charts.find(c=>c.category===category);
    const old=a.previousRank;
    const base={id:a.id,name:a.name,category,country:'ID',collection:'Top free',attemptedAt:at,sourceUrl:chart?.sourceUrl || null};
    if(chart?.status!=='retrieved')return {...base,status:'unavailable',rank:null,observedAt:null,reason:chart?.error || 'Category chart unavailable; no rank inferred.'};
    const index=chart.appIds.indexOf(a.id);
    return {...base,status:index<0?'not_observed':'ranked',rank:index<0?null:index+1,observedAt:chart.retrievedAt,chartSize:chart.appIds.length,
      change:old?.status==='ranked' && old.category===category && index>=0 ? old.rank-index-1 : null};
  });
}

export async function main() {
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
  const data=path.join(root,'data');
  const apps=JSON.parse(await readFile(path.join(data,'apps.json'),'utf8')).apps;
  let prior={apps:[],history:{}};
  try{prior=JSON.parse(await readFile(path.join(data,'rankings.json'),'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}
  const {default:gplay}=await import('./play-charts/node_modules/google-play-scraper/index.js');
  const at=new Date().toISOString();
  const categories=[...new Set(apps.map(a=>a.genreId).filter(Boolean))];
  const charts=[];
  // Two simultaneous requests keep the public endpoint load bounded.
  for(let i=0;i<categories.length;i+=2)charts.push(...await Promise.all(categories.slice(i,i+2).map(async category=>{
    const sourceUrl='https://play.google.com/store/apps/top/category/'+encodeURIComponent(category)+'?hl=id&gl=ID';
    try{
      const rows=await gplay.list({category,collection:gplay.collection.TOP_FREE,country:'id',lang:'id',num:200,requestOptions:{timeout:{request:25000},retry:{limit:1}}});
      const appIds=rows.map(r=>r.appId);
      if(!appIds.length || appIds.some(id=>typeof id!=='string') || new Set(appIds).size!==appIds.length)throw Error('Chart parse validation failed');
      return {category,country:'ID',collection:'Top free',status:'retrieved',retrievedAt:at,sourceUrl,appIds};
    }catch(e){return {category,country:'ID',collection:'Top free',status:'unavailable',attemptedAt:at,sourceUrl,appIds:[],error:String(e.message || e).slice(0,180)};}
  })));
  const ranked=rankApps(apps.map(a=>({...a,previousRank:prior.apps?.find(p=>p.id===a.id)})),charts,at);
  const history=prior.history || {};
  for(const row of ranked)if(row.status!=='unavailable')history[row.id]=[...(history[row.id] || []).filter(p=>p.at.slice(0,13)!==at.slice(0,13)),{at,rank:row.rank,status:row.status,category:row.category,chartSize:row.chartSize}].slice(-744);
  const out={collectedAt:at,status:charts.every(c=>c.status==='retrieved')?'retrieved':charts.some(c=>c.status==='retrieved')?'partial':'unavailable',cadenceMinutes:60,charts,apps:ranked,history,
    method:'Google Play Indonesia Top free category charts, up to 200 entries returned by the public storefront. Position is chart order, not verified download volume, market share or a ranking calculated from install counts. Not observed means the app was not returned in this bounded chart; its exact rank is unavailable. Positive change means movement toward position 1. Hourly history begins with actual collection; no historical positions are reconstructed.'};
  await writeFile(path.join(data,'rankings.json'),JSON.stringify(out,null,1)+'\n');
  console.log(JSON.stringify({collector:'rankings',at,charts:charts.map(c=>({category:c.category,status:c.status,n:c.appIds.length})),ranked:ranked.filter(r=>r.status==='ranked').length,apps:ranked.length}));
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
