"""Bounded daily checks of public ecosystem sources. No AI, secrets or inferred facts.

Link checks never renew a human fact-review date. Changed page fingerprints are
review leads only. Previous successful observations survive provider failures.
"""
import concurrent.futures, datetime as dt, hashlib, json, re, urllib.request
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
REGISTRY=ROOT/'tower/data/ecosystem.json'
DEST=ROOT/'data/ecosystem-checks.json'
MAX_BYTES=1_500_000

def check_source(source, previous=None, opener=urllib.request.urlopen):
    previous=previous or {}
    now=dt.datetime.now(dt.timezone.utc).isoformat()
    out={**previous,'sourceId':source['id'],'url':source['url'],'checkedAt':now}
    try:
        request=urllib.request.Request(source['url'],headers={'User-Agent':'FrontierPublicEvidence/1.0','Accept':'text/html,application/pdf'})
        with opener(request,timeout=12) as response:
            if not response.url.startswith('https://'):raise ValueError('Non-HTTPS redirect rejected')
            body=response.read(MAX_BYTES+1);content_type=response.headers.get('Content-Type','')
        if len(body)>MAX_BYTES:
            if 'pdf' in content_type:
                return {**out,'status':'link-only','lastSuccessAt':now,'reviewedAt':source.get('reviewedAt'),'error':None,'note':'PDF link responded; document exceeds bounded fingerprint size. No content-change conclusion.'}
            raise ValueError('Source exceeds bounded response size; review via original website')
        if 'pdf' not in content_type:
            text=body.decode('utf-8','replace')
            text=re.sub(r'<(script|style|nav|header|footer)\b[^>]*>[\s\S]*?</\1>',' ',text,flags=re.I)
            text=re.sub(r'<[^>]+>',' ',text);text=re.sub(r'\s+',' ',text).strip()
            if len(text)<120 or re.search(r'access denied|verify.{0,20}(human|robot)|just a moment|enable javascript and cookies',text,re.I):raise ValueError('No verifiable source body')
            body=text.encode()
        digest=hashlib.sha256(body).hexdigest()
        old=previous.get('contentHash')
        # A pending change remains pending until human review updates the registry.
        pending=previous.get('status')=='changed' and previous.get('reviewedAt')==source.get('reviewedAt')
        status='changed' if pending or old and old!=digest else 'unchanged' if old else 'baseline'
        return {**out,'status':status,'contentHash':digest,'lastSuccessAt':now,'reviewedAt':source.get('reviewedAt'),'error':None}
    except Exception as error:
        return {**out,'status':'unavailable','error':str(error)[:180]}

def main():
    registry=json.loads(REGISTRY.read_text())
    try:prior=json.loads(DEST.read_text())
    except FileNotFoundError:prior={}
    old={c['sourceId']:c for c in prior.get('checks',[])}
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        checks=list(pool.map(lambda s:check_source(s,old.get(s['id'])),registry['sources']))
    out={'checkedAt':dt.datetime.now(dt.timezone.utc).isoformat(),'checks':checks,'method':'Daily public source checks. A content difference requires human reassessment, not automatic fact replacement. Failed checks retain previous successful observations and never renew profile review dates.'}
    DEST.parent.mkdir(parents=True,exist_ok=True);DEST.write_text(json.dumps(out,indent=2)+'\n')
    print(json.dumps({'ecosystemSources':len(checks),'available':sum(c['status']!='unavailable' for c in checks),'changed':sum(c['status']=='changed' for c in checks)}))
if __name__=='__main__':main()
