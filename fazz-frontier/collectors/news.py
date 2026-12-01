"""Free, direct, bounded newsroom/RSS collection; no generated article summaries."""
import concurrent.futures, datetime as dt, email.utils, hashlib, html, json, re, urllib.request, xml.etree.ElementTree as ET
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]; DEST=ROOT/'data/news.json'; PRIOR=json.loads(DEST.read_text()); NOW=dt.datetime.now(dt.timezone.utc); STAMP=NOW.isoformat()
SOURCES=[(r['entity'],r['url'],r['sourceType'],r['format']) for r in json.loads((ROOT/'data/news-sources.json').read_text())['items']]
NOT={r['entity']:re.compile(r['not'],re.I) for r in json.loads((ROOT/'data/news-sources.json').read_text())['items'] if r.get('not')}
MUST={r['entity']:re.compile(r['must'],re.I) for r in json.loads((ROOT/'data/news-sources.json').read_text())['items'] if r.get('must')}
GROUPS={r['entity']:(r.get('group'),r.get('language','en')) for r in json.loads((ROOT/'data/news-sources.json').read_text())['items']}
MONTH=r'(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}'
def clean(s):return re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>',' ',re.sub(r'<(style|script)\b[^>]*>[\s\S]*?</\1>',' ',s,flags=re.I)))).strip()
def topic(t):
 t=t.lower()
 return next((label for label,pat in [('Stablecoins',r'stablecoin|usdc|usdt|rlusd|xusd|xsgd|circle'),('Payments',r'payment|settlement|wallet|cross.border'),('AI & operations',r'\bai\b|agent|automation|saas'),('Regulation',r'regulat|\bsec\b|\bmas\b|banking|compliance'),('DeFi & infrastructure',r'aave|morpho|defi|liquidity|ethereum|blockchain|tokeniz|tokenis|custody')] if re.search(pat,t)),'Digital assets')
def run(spec):
 name,url,kind,fmt=spec; items=[]
 try:
  req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0 (Fazz Frontier public research)'})
  raw=urllib.request.urlopen(req,timeout=25).read(8_000_001)
  if len(raw)>8_000_000:raise ValueError('Response limit')
  doc=raw.decode('utf-8'); candidates=[];publishers={}
  if fmt=='rss':
   root=ET.fromstring(doc)
   for r in root.findall('.//item'):
    publishers[r.findtext('link') or '']=r.findtext('source') or name
    candidates.append((r.findtext('title') or '',r.findtext('link') or '',r.findtext('pubDate') or ''))
  else:
   for link,body in re.findall(r'<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)</a>',doc,re.I):
    if name=='StraitsX' and '/blog-post/' in link:
     text=clean(body);d=re.search(MONTH+'$',text)
     if d:candidates.append((re.sub(r'^(Announcements|Transparency|Cards)\s*','',text[:d.start()]),link,d[0]))
    elif name=='Ripple' and '/insights/' in link:
     text=clean(body);d=re.search(MONTH+'$',text)
     if d:candidates.append((re.sub(r'^\d+\s*','',text[:d.start()]),link,d[0]))
    elif name=='Airwallex' and '/newsroom/' in link:
     p=[clean(x) for x in re.findall(r'<(?:h[1-6]|p)\b[^>]*>([\s\S]*?)</(?:h[1-6]|p)>',body,re.I)]
     if len(p)>=2:candidates.append((p[1],link,p[0]))
  seen=set()
  for title,link,d in candidates:
   title=clean(title);link=urllib.parse.urljoin(url,link)
   try:
    when=email.utils.parsedate_to_datetime(d) if fmt=='rss' else dt.datetime.strptime(d,'%B %d, %Y').replace(tzinfo=dt.timezone.utc)
   except Exception:continue
   if not title or len(title)<15 or when>NOW+dt.timedelta(minutes=5) or when<NOW-dt.timedelta(days=120) or link in seen or not link.startswith('https://'):continue
   if re.search(r'^convert \d|\bconverter\b|exchange rate today|kurs .{0,12} hari ini',title,re.I):continue  # currency-converter / rate pages are not news
   if kind in ['media','discovery'] and re.search(r'price (prediction|forecast|target|analysis)|weekly forecast|support near|resistance level|hold live stream|top \d+ business accounts|\bpresale\b|\bairdrop\b',title,re.I):continue
   if kind=='discovery' and re.search(r'^(Bitcoin|Ethereum|Chainlink|Aave|Uniswap|Morpho|XRP) price',title,re.I):continue
   if name in MUST and not MUST[name].search(re.sub(r'\s+-\s+[^-]+$','',title)):continue
   if name in NOT and NOT[name].search(title):continue  # known homonyms (e.g. 'Fazza' = Dubai's crown prince)  # discovery result must actually name the subject (publisher suffix excluded)
   if kind=='media' and topic(title)=='Digital assets':continue
   seen.add(link);items.append({'id':'news-'+hashlib.sha256(link.encode()).hexdigest()[:22],'entity':name,'publisher':publishers.get(link,name) if kind=='discovery' else name,'sourceType':kind,'title':title,'date':when.date().isoformat(),'category':topic(title),'sourceUrl':link,'sourceName':name,'evidence':'Aggregator lead; publisher article not reviewed' if kind=='discovery' else 'Publisher headline; not independently verified' if kind=='media' else 'Primary-source headline','retrievedAt':STAMP,'logo':name.lower(),'group':GROUPS.get(name,(None,'en'))[0],'language':GROUPS.get(name,(None,'en'))[1]})
  if kind=='discovery':items=sorted(items,key=lambda r:r['date'],reverse=True)[:25]
  if not items:raise ValueError('No dated relevant headlines validated')
  return items,{'entity':name,'sourceUrl':url,'sourceType':kind,'status':'retrieved','count':len(items),'retrievedAt':STAMP}
 except Exception as err:
  old=[r for r in PRIOR['items'] if r.get('publisher',r['entity'])==name]
  return old,{'entity':name,'sourceUrl':url,'sourceType':kind,'status':'retained' if old else 'unavailable','count':len(old),'attemptedAt':STAMP,'error':type(err).__name__}
def main():
 with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:results=list(pool.map(run,SOURCES))
 rows={r['sourceUrl']:r for items,_ in results for r in items};rows.update({r['sourceUrl']:r for r in PRIOR['items'] if r.get('collectionMode')=='ChatGPT session review'});feeds=[f for _,f in results]
 DEST.write_text(json.dumps({'retrievedAt':STAMP,'items':sorted(rows.values(),key=lambda r:r['date'],reverse=True)[:1500],'feeds':feeds,'method':'Direct publisher HTML and RSS. Dated headlines only; official, governance and media sources labeled. Media topic filter uses headline keywords. Google News discovery links are aggregator leads, not reviewed publisher facts. Reviewed decision briefs are refreshed separately in ChatGPT sessions. Failed feeds retain prior original timestamps. Coverage is curated, not exhaustive.'},ensure_ascii=False,indent=2));print([(f['entity'],f['status'],f['count']) for f in feeds])
if __name__=='__main__':main()
