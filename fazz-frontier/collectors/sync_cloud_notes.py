"""Copy the owner-authorized public research feed into the GitHub dashboard.

No model APIs, account credentials, browser state or private Drive files are used.
"""
import datetime as dt
import ipaddress
import json
import os
import re
from pathlib import Path
import urllib.parse
import urllib.request

FEED = 'https://docs.google.com/document/d/1QXOmD-OZGZLBlPTmy2qD_SN8vR9nR5w05CvVMNiRm4g/export?format=txt'
UTC = dt.timezone.utc

def stamp(value):
    if not isinstance(value, str) or 'T' not in value:
        raise ValueError('A UTC review timestamp is required')
    parsed = dt.datetime.fromisoformat(value.replace('Z', '+00:00'))
    if parsed.tzinfo is None:
        raise ValueError('Review timestamp must include its timezone')
    return parsed.astimezone(UTC)

def plain(value, limit):
    if not isinstance(value, str) or not value.strip() or len(value) > limit or re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', value):
        raise ValueError('Invalid bounded plain-text field')
    return value.strip()

def public_url(value):
    u = urllib.parse.urlsplit(plain(value, 2000))
    host = u.hostname or ''
    if u.scheme != 'https' or u.username or u.password or not host or '.' not in host or host.endswith(('.local', '.internal', '.localhost')) or host == 'localhost':
        raise ValueError('Source must be a public HTTPS URL')
    try:
        if not ipaddress.ip_address(host).is_global:
            raise ValueError('Private source addresses are not allowed')
    except ValueError as err:
        if str(err) == 'Private source addresses are not allowed':
            raise
    return value

def validate(data, now=None):
    now = now or dt.datetime.now(UTC)
    if not isinstance(data, dict) or set(data) != {'reviewedAt', 'headline', 'items', 'coverageNote'}:
        raise ValueError('Unexpected research-feed schema')
    at = stamp(data['reviewedAt'])
    if at > now + dt.timedelta(minutes=5) or at < now - dt.timedelta(hours=6):
        raise ValueError('Research feed is future-dated or older than six hours')
    items = data['items']
    if not isinstance(items, list) or len(items) > 4:
        raise ValueError('At most four developments are allowed')
    clean = []
    for row in items:
        if not isinstance(row, dict) or set(row) != {'title','date','fact','implication','sources'}:
            raise ValueError('Unexpected development fields')
        date = dt.date.fromisoformat(row['date'])
        if date.isoformat() != row['date'] or date > (now + dt.timedelta(hours=14)).date():
            raise ValueError('Invalid publication date')
        refs = row['sources']
        if not isinstance(refs, list) or not 1 <= len(refs) <= 4:
            raise ValueError('Each development needs one to four sources')
        clean.append({'title':plain(row['title'],240),'date':row['date'],'fact':plain(row['fact'],1800),
                      'implication':plain(row['implication'],1200),
                      'sources':[{'label':plain(s['label'],150),'url':public_url(s['url'])} for s in refs]})
    return {'reviewedAt':data['reviewedAt'],'headline':plain(data['headline'],300),'items':clean,
            'coverageNote':plain(data['coverageNote'],2500)}

def sync(data_dir, fetch=None, now=None):
    data_dir = Path(data_dir)
    now = now or dt.datetime.now(UTC)
    target = data_dir / 'session-brief.json'
    previous = json.loads(target.read_text()) if target.exists() else None
    receipt = {'attemptedAt':now.isoformat(),'sourceUrl':FEED,'method':'Validated public cloud research feed; no runtime AI API calls'}
    try:
        if fetch is None:
            request = urllib.request.Request(FEED, headers={'User-Agent':'FrontierCloudPublisher/1.0','Cache-Control':'no-cache'})
            with urllib.request.urlopen(request, timeout=25) as response:
                body = response.read(50001)
                final = urllib.parse.urlsplit(response.url)
                if final.scheme != 'https' or not (final.hostname in ('docs.google.com','drive.google.com') or (final.hostname or '').endswith('.googleusercontent.com')):
                    raise ValueError('Unexpected feed redirect')
        else:
            body = fetch()
        if len(body) > 50000:
            raise ValueError('Feed exceeds bounded size')
        current = validate(json.loads(body.decode('utf-8-sig')), now)
        receipt['sourceReviewedAt'] = current['reviewedAt']
        if previous and stamp(current['reviewedAt']) <= stamp(previous['reviewedAt']):
            receipt['status'] = 'unchanged'
        else:
            temp = target.with_suffix('.json.tmp')
            temp.write_text(json.dumps(current,ensure_ascii=False,indent=2)+'\n')
            os.replace(temp,target)
            receipt['status'] = 'published'
    except Exception as error:
        receipt.update(status='retained',reason=type(error).__name__+': '+str(error)[:200])
    receipt['publishedReviewedAt'] = json.loads(target.read_text()).get('reviewedAt') if target.exists() else None
    (data_dir/'cloud-publisher.json').write_text(json.dumps(receipt,indent=2)+'\n')
    return receipt

def main():
    root = Path(__file__).resolve().parents[1]
    data_dir = root/'data' if (root/'data').exists() else root/'dist/data'
    print(json.dumps(sync(data_dir)))

if __name__ == '__main__':
    main()
