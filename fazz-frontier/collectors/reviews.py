"""Free Google Play collection. Install requirements-research.txt; session refresh only.
No reviewer names, avatars or user profiles are retained. Quoted excerpts are bounded.
"""
import datetime as dt, hashlib, json, re, sys, urllib.request
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from google_play_scraper import app, reviews, Sort
ROOT=Path(__file__).resolve().parents[1]
DEST=ROOT/'data/reviews.json'
STAMP=dt.datetime.now(dt.timezone.utc).isoformat()
PRIOR=json.loads(DEST.read_text()) if DEST.exists() else {'apps':[]}
APPS=[('com.payfazz.android','Payfazz','https://fazz.com/payfazz/'),('com.fazz.fazza_android','Fazza','https://fazz.com/fazza/'),('org.owline.kasirpintar','Kasir Pintar','https://kasirpintar.co.id/')]
THEMES=[('Transaction & balance',r'transaksi|saldo|transfer|top.?up|pembayaran|pulsa|token'),('Access & verification',r'login|masuk|daftar|verifikasi|otp|akun|ktp'),('Reliability & speed',r'error|lambat|lemot|loading|gangguan|gagal|cepat'),('Support & resolution',r'cs\b|customer|layanan|respon|bantuan|komplain'),('Price & fees',r'biaya|mahal|murah|harga|admin|gratis')]
def collect(spec):
 aid,name,identity=spec; source='https://play.google.com/store/apps/details?id='+aid+'&hl=id&gl=ID'
 try:
  meta=app(aid,lang='id',country='id'); rows,_=reviews(aid,lang='id',country='id',sort=Sort.NEWEST,count=60)
  if name.lower().split()[0] not in meta['title'].lower():raise ValueError('App identity mismatch')
  items=[]; seen=set()
  for r in rows:
   when=r.get('at'); score=r.get('score'); rid=r.get('reviewId')
   if not rid or rid in seen or not when or when>dt.datetime.now()+dt.timedelta(minutes=5) or score not in range(1,6):continue
   seen.add(rid);text=str(r.get('content') or '').strip(); themes=[t for t,pat in THEMES if re.search(pat,text,re.I)]
   # Bound each independent quotation, redact common contact data, retain original language.
   excerpt=' '.join(text.split());excerpt=re.sub(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', '[email redacted]', excerpt);excerpt=re.sub(r'(?<!\w)\+?\d[\d\s-]{8,}\d','[number redacted]',excerpt)
   words=excerpt.split();short=' '.join(words[:35]);short=short[:220];short+= '…' if len(short)<len(excerpt) else ''
   items.append({'id':'review-'+hashlib.sha256(rid.encode()).hexdigest()[:20],'score':score,'date':when.date().isoformat(),'excerpt':short,'version':r.get('reviewCreatedVersion'),'developerReplied':bool(r.get('replyContent')),'themes':themes,'sourceUrl':source+'&reviewId='+rid})
  icon=meta.get('icon');iconPath=None
  if icon and 'googleusercontent.com/' in icon:
   try:
    payload=urllib.request.urlopen(icon,timeout=20).read();iconPath='assets/'+aid+'.png';(ROOT/iconPath).write_bytes(payload)
   except Exception:pass
  return {'id':aid,'name':name,'storeName':meta['title'],'developer':meta.get('developer'),'sourceUrl':source,'identitySource':identity,'rating':meta.get('score'),'ratingCount':meta.get('ratings'),'storeReviewCount':meta.get('reviews'),'storeUpdatedAt':dt.datetime.fromtimestamp(meta['updated'],dt.timezone.utc).isoformat() if meta.get('updated') else None,'logo':iconPath,'retrievedAt':STAMP,'status':'retrieved','items':items,'sampleSize':len(items),'sampleOrder':'Newest, 60 requested','language':'id','country':'ID','distribution':{str(i):sum(r['score']==i for r in items) for i in range(1,6)}}
 except Exception as err:
  old=next((a for a in PRIOR['apps'] if a['id']==aid),None)
  return {**(old or {'id':aid,'name':name,'sourceUrl':source,'identitySource':identity,'items':[],'sampleSize':0}), 'status':'retained' if old else 'unavailable','lastAttemptAt':STAMP,'error':'Public store response could not be validated: '+type(err).__name__}
def main():
 with ThreadPoolExecutor(max_workers=3) as pool: apps=list(pool.map(collect,APPS))
 result={'collectedAt':STAMP,'provider':'Google Play public storefront, not an official review API','collector':'google-play-scraper; direct Google requests','method':'Indonesia storefront; Indonesian language; newest order; up to 60 reviews per app. Convenience sample, not representative. No App Store or StraitsX app rating inferred. Store metadata and review RPC can differ by locale. Themes are explicit Indonesian keyword matches; multiple themes can match. No AI sentiment score. Dates are source calendar dates; source timezone unavailable. Excerpts truncated; no reviewer identity retained.','themes':[t for t,_ in THEMES],'apps':apps}
 DEST.write_text(json.dumps(result,indent=2,ensure_ascii=False,allow_nan=False));print([(a['name'],a['status'],a['sampleSize']) for a in apps])
if __name__=='__main__':main()
