"""Customer voice: 2026 Google Play reviews for Fazz apps and competitors (Indonesia storefront).

For each app, collects reviews newest-first back to 1 January 2026 (bounded per run), then:
- daily aggregates (count, average, 1-2 star count) merged across runs, so the 2026 timeline
  fills in over time even for very high-volume apps;
- monthly trend for the collected window;
- distinctive positive (4-5 star) and negative (1-2 star) words and phrases using a log-odds
  ratio with an informative prior, so generic words shared by both sides drop out;
- a few short, redacted example quotes. Full review text and reviewer identities are not stored.

Scope: Google Play only (the platform where these apps' Indonesian users are concentrated).
"""
import collections, datetime as dt, hashlib, json, math, re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from google_play_scraper import reviews as play_reviews, Sort

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'data/voice.json'
APPS_FILE = ROOT / 'data/apps.json'
HIST_FILE = ROOT / 'data/voice-history.json'   # per-day aggregates for every 2026 day (no review text)
NOW = dt.datetime.now(dt.timezone.utc)
STAMP = NOW.isoformat()
SINCE = dt.datetime(2026, 1, 1)
CAP = 3000          # reviews per app per run (15 pages of 200)
PAGE = 200

STOP = set('''
yang dan di ke dari ini itu untuk dengan ada tidak gak ga gk nggak ngga enggak tdk bisa sudah udah sdh belum blm saya aku sy gue gw kami kita kalian anda dia mereka nya ya yah aja saja juga lagi lg jadi jd karena krn kalau kalo klo kok sih dong deh nih tuh lah pun atau tapi tp namun agar supaya biar bagi pada oleh dalam akan masih mau bikin buat sangat sgt banget bgt bngt sekali paling lebih kurang cukup terus trus selalu sering kadang pernah baru lama sama dgn utk yg dg sm dr ke2 pas ketika saat waktu kali hari jam min mohon tolong pls please terima kasih makasih thanks thank good mantap oke ok okey apk app apps aplikasi aplikasinya aplikasi2 nya2 kok gimana bagaimana kenapa apa siapa mana sini situ semua semuanya setiap tiap satu dua tiga hal cara jangan tak bukan ini2 the and to a of is it in for this that i you my me we be are was with on not have has but so very app just can will they all your from at as an or do no its it's i'm dont don't
'''.split()) | set('''
malah padahal harus maupun jika karna karena kalau aneh hanya tanpa secara sehingga benar jauh tujuan ingin terasa lain lagi juga sudah mohon tolong seperti tetap memang langsung bahkan setelah sebelum sampai hingga sangat begitu gitu gini kayak kaya sama lebih masa kenapa udh udah sdh dah aja doang pake pakai make bisa dapat dapet kasih buat bikin jadi menjadi membuat digunakan selama karna krna tpi tapi trs terus sering kadang semoga biar agar walaupun meskipun kecuali apalagi pdhl pdhal mlh lgi lg gk ga gak tdk nggak engga enggak sy saya aku kamu kak min admin kaka mimin tolong mohon halo hallo hai hei sih deh dong kok kan nah ya yaa yah wkwk haha hehe aja ajah orang org nya nyaa itu ini tersebut hal semua apa mana gimana bagaimana kapan siapa
'''.split()) | set('''ada adalah adanya adapun agak agaknya agar akan akankah akhir akhiri akhirnya aku akulah amat amatlah anda andalah antar antara antaranya apa apaan apabila apakah apalagi apatah artinya asal asalkan atas atau ataukah ataupun awal awalnya bagai bagaikan bagaimana bagaimanakah bagaimanapun bagi bagian bahkan bahwa bahwasanya baik bakal bakalan balik banyak bapak baru bawah beberapa begini beginian beginikah beginilah begitu begitukah begitulah begitupun bekerja belakang belakangan belum belumlah benar benarkah benarlah berada berakhir berakhirlah berakhirnya berapa berapakah berapalah berapapun berarti berawal berbagai berdatangan beri berikan berikut berikutnya berjumlah berkali-kali berkata berkehendak berkeinginan berkenaan berlainan berlalu berlangsung berlebihan bermacam bermacam-macam bermaksud bermula bersama bersama-sama bersiap bersiap-siap bertanya bertanya-tanya berturut berturut-turut bertutur berujar berupa besar betul betulkah biasa biasanya bila bilakah bisa bisakah boleh bolehkah bolehlah buat bukan bukankah bukanlah bukannya bulan bung cara caranya cukup cukupkah cukuplah cuma dahulu dalam dan dapat dari daripada datang dekat demi demikian demikianlah dengan depan di dia diakhiri diakhirinya dialah diantara diantaranya diberi diberikan diberikannya dibuat dibuatnya didapat didatangkan digunakan diibaratkan diibaratkannya diingat diingatkan diinginkan dijawab dijelaskan dijelaskannya dikarenakan dikatakan dikatakannya dikerjakan diketahui diketahuinya dikira dilakukan dilalui dilihat dimaksud dimaksudkan dimaksudkannya dimaksudnya diminta dimintai dimisalkan dimulai dimulailah dimulainya dimungkinkan dini dipastikan diperbuat diperbuatnya dipergunakan diperkirakan diperlihatkan diperlukan diperlukannya dipersoalkan dipertanyakan dipunyai diri dirinya disampaikan disebut disebutkan disebutkannya disini disinilah ditambahkan ditandaskan ditanya ditanyai ditanyakan ditegaskan ditujukan ditunjuk ditunjuki ditunjukkan ditunjukkannya ditunjuknya dituturkan dituturkannya diucapkan diucapkannya diungkapkan dong dua dulu empat enggak enggaknya entah entahlah guna gunakan hal hampir hanya hanyalah hari harus haruslah harusnya hendak hendaklah hendaknya hingga ia ialah ibarat ibaratkan ibaratnya ibu ikut ingat ingat-ingat ingin inginkah inginkan ini inikah inilah itu itukah itulah jadi jadilah jadinya jangan jangankan janganlah jauh jawab jawaban jawabnya jelas jelaskan jelaslah jelasnya jika jikalau juga jumlah jumlahnya justru kala kalau kalaulah kalaupun kalian kami kamilah kamu kamulah kan kapan kapankah kapanpun karena karenanya kasus kata katakan katakanlah katanya ke keadaan kebetulan kecil kedua keduanya keinginan kelamaan kelihatan kelihatannya kelima keluar kembali kemudian kemungkinan kemungkinannya kenapa kepada kepadanya kesampaian keseluruhan keseluruhannya keterlaluan ketika khususnya kini kinilah kira kira-kira kiranya kita kitalah kok kurang lagi lagian lah lain lainnya lalu lama lamanya lanjut lanjutnya lebih lewat lima luar macam maka makanya makin malah malahan mampu mampukah mana manakala manalagi masa masalah masalahnya masih masihkah masing masing-masing mau maupun melainkan melakukan melalui melihat melihatnya memang memastikan memberi memberikan membuat memerlukan memihak meminta memintakan memisalkan memperbuat mempergunakan memperkirakan memperlihatkan mempersiapkan mempersoalkan mempertanyakan mempunyai memulai memungkinkan menaiki menambahkan menandaskan menanti menanti-nanti menantikan menanya menanyai menanyakan mendapat mendapatkan mendatang mendatangi mendatangkan menegaskan mengakhiri mengapa mengatakan mengatakannya mengenai mengerjakan mengetahui menggunakan menghendaki mengibaratkan mengibaratkannya mengingat mengingatkan menginginkan mengira mengucapkan mengucapkannya mengungkapkan menjadi menjawab menjelaskan menuju menunjuk menunjuki menunjukkan menunjuknya menurut menuturkan menyampaikan menyangkut menyatakan menyebutkan menyeluruh menyiapkan merasa mereka merekalah merupakan meski meskipun meyakini meyakinkan minta mirip misal misalkan misalnya mula mulai mulailah mulanya mungkin mungkinkah nah naik namun nanti nantinya nyaris nyatanya oleh olehnya pada padahal padanya pak paling panjang pantas para pasti pastilah penting pentingnya per percuma perlu perlukah perlunya pernah persoalan pertama pertama-tama pertanyaan pertanyakan pihak pihaknya pukul pula pun punya rasa rasanya rata rupanya saat saatnya saja sajalah saling sama sama-sama sambil sampai sampai-sampai sampaikan sana sangat sangatlah satu saya sayalah se sebab sebabnya sebagai sebagaimana sebagainya sebagian sebaik sebaik-baiknya sebaiknya sebaliknya sebanyak sebegini sebegitu sebelum sebelumnya sebenarnya seberapa sebesar sebetulnya sebisanya sebuah sebut sebutlah sebutnya secara secukupnya sedang sedangkan sedemikian sedikit sedikitnya seenaknya segala segalanya segera seharusnya sehingga seingat sejak sejauh sejenak sejumlah sekadar sekadarnya sekali sekali-kali sekalian sekaligus sekalipun sekarang sekecil seketika sekiranya sekitar sekitarnya sekurang-kurangnya sekurangnya sela selain selaku selalu selama selama-lamanya selamanya selanjutnya seluruh seluruhnya semacam semakin semampu semampunya semasa semasih semata semata-mata semaunya sementara semisal semisalnya sempat semua semuanya semula sendiri sendirian sendirinya seolah seolah-olah seorang sepanjang sepantasnya sepantasnyalah seperlunya seperti sepertinya sepihak sering seringnya serta serupa sesaat sesama sesampai sesegera sesekali seseorang sesuatu sesuatunya sesudah sesudahnya setelah setempat setengah seterusnya setiap setiba setibanya setidak-tidaknya setidaknya setinggi seusai sewaktu siap siapa siapakah siapapun sini sinilah soal soalnya suatu sudah sudahkah sudahlah supaya tadi tadinya tahu tahun tak tambah tambahnya tampak tampaknya tandas tandasnya tanpa tanya tanyakan tanyanya tapi tegas tegasnya telah tempat tengah tentang tentu tentulah tentunya tepat terakhir terasa terbanyak terdahulu terdapat terdiri terhadap terhadapnya teringat teringat-ingat terjadi terjadilah terjadinya terkira terlalu terlebih terlihat termasuk ternyata tersampaikan tersebut tersebutlah tertentu tertuju terus terutama tetap tetapi tiap tiba tiba-tiba tidak tidakkah tidaklah tiga tinggi toh tunjuk turut tutur tuturnya ucap ucapnya ujar ujarnya umum umumnya ungkap ungkapnya untuk usah usai waduh wah wahai waktu waktunya walau walaupun wong yaitu yakin yakni yang
the a an and or but if then so to of in on at by for with from as is are was were be been being have has had do does did not no yes this that these those it its i me my we our you your he she they them their his her what which who whom when where why how all any some more most very just also only can could would should will shall may might must than too into over under again further once here there both each few other such own same about above below up down out off nor don't can't won't it's i'm im ive dont cant wont pls plz thx tq thanks thank good nice ok okay great app apps application please
mantap mantab mantul oke okey ok ok banget bgt bngt bnget sangat sgt amat paling top keren kerennn josss jos sip siip sippp good best nice love like suka bintang star stars rating review ulasan komentar apk aplikasi aplikasinya aplikasi2 apps app versi update updatean terbaru'''.split()) | {'hati', 'mending', 'sengaja', 'isi', 'makin', 'sekarang', 'tiba', 'jelas', 'kali', 'banyak', 'sedikit', 'baru', 'lama', 'tidak bisa', 'pas'}
NEG = {'tidak', 'gak', 'ga', 'gk', 'nggak', 'ngga', 'enggak', 'tdk', 'belum', 'blm', 'not', 'no', "don't", 'dont'}
THEMES = [
    ('Transactions & balance', r'transaksi|saldo|transfer|top.?up|pembayaran|bayar|pulsa|token|tarik|withdraw|deposit|refund'),
    ('Login & verification', r'login|masuk|daftar|verifikasi|otp|akun|ktp|kyc|blokir|terblokir|selfie'),
    ('Reliability & speed', r'error|eror|lambat|lemot|loading|gangguan|gagal|crash|force close|bug|lag'),
    ('Customer support', r'\bcs\b|customer service|layanan|respon|bantuan|komplain|keluhan|hubungi|chat'),
    ('Fees & pricing', r'biaya|mahal|murah|harga|admin|potongan|fee|bunga|cashback|promo'),
    ('Fraud & security', r'penipu|tipu|scam|hack|dibobol|hilang|keamanan|aman'),
    ('Ease of use', r'mudah|gampang|praktis|simple|simpel|cepat|membantu|bermanfaat'),
]
APP_WORDS = re.compile(r'payfazz|fazza|fazz|kasir|pintar|bukalapak|mitra|shopee|shopeepay|bukuwarung|dana|ovo|gopay|gojek|flip|qasir|pintu|indodax|tokocrypto|reku|pluang', re.I)


def tokens(text):
    t = re.sub(r'https?://\S+', ' ', text.lower())
    t = re.sub(r'[^a-zÀ-ɏ\s]', ' ', t)
    t = re.sub(r'(.)\1{2,}', r'\1\1', t)  # bagusss -> baguss
    return [w for w in t.split() if 2 < len(w) < 20]


def terms(text):
    toks = tokens(text)
    out = [w for w in toks if w not in STOP and not APP_WORDS.fullmatch(w)]
    for a, b in zip(toks, toks[1:]):
        if APP_WORDS.fullmatch(a) or APP_WORDS.fullmatch(b):
            continue
        if (a in NEG and b not in STOP) or (a not in STOP and b not in STOP):
            out.append(a + ' ' + b)
    return set(out)  # document frequency: count once per review


def distinctive(pos_df, neg_df, n_pos, n_neg, k=45, min_count=3):
    """Log-odds ratio with informative Dirichlet prior (Monroe et al. 2008), z-scored."""
    prior = collections.Counter()
    prior.update(pos_df); prior.update(neg_df)
    a0 = sum(prior.values()) or 1
    alpha = {w: 0.01 + 10 * c / a0 for w, c in prior.items()}
    A = sum(alpha.values())
    res = []
    for w in prior:
        yp, yn, aw = pos_df.get(w, 0), neg_df.get(w, 0), alpha[w]
        if yp + yn < min_count:
            continue
        lp = math.log((yp + aw) / (n_pos + A - yp - aw))
        ln = math.log((yn + aw) / (n_neg + A - yn - aw))
        var = 1 / (yp + aw) + 1 / (yn + aw)
        res.append((w, yp, yn, (lp - ln) / math.sqrt(var)))
    pos = sorted([r for r in res if r[3] > 1.0 and r[1] >= min_count], key=lambda r: -r[3])[:k]
    neg = sorted([r for r in res if r[3] < -1.0 and r[2] >= min_count], key=lambda r: r[3])[:k]
    return [[w, yp, round(z, 2)] for w, yp, yn, z in pos], [[w, yn, round(-z, 2)] for w, yp, yn, z in neg]


def redact(s):
    s = re.sub(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', '[email]', s)
    s = re.sub(r'(?<!\w)\+?\d[\d\s-]{8,}\d', '[number]', s)
    s = ' '.join(s.split())
    return (s[:180] + '…') if len(s) > 180 else s


ISSUE_THEMES = [t for t in THEMES if t[0] != 'Ease of use'] + [('Other / unclear', r'.')]
ISSUES_FILE = DEST.parent / 'review-issues.json'


def redact_long(s, n=420):
    s = re.sub(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', '[email]', s or '')
    s = re.sub(r'(?<!\w)\+?\d[\d\s-]{8,}\d', '[number]', s)
    s = re.sub(r'\b\d{10,}\b', '[number]', s)
    s = ' '.join(s.split())
    return (s[:n] + '…') if len(s) > n else s


def write_issues(apps, raw):
    """Fazz apps only: recent 1-2 star reviews as a triage queue (redacted text, no reviewer identity).
    Accumulates across runs (kept 180 days, newest 600 per app)."""
    prior = json.loads(ISSUES_FILE.read_text()) if ISSUES_FILE.exists() else {'items': []}
    keep = {r['id']: r for r in prior.get('items', [])}
    cutoff = (dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=180)).date().isoformat()
    for a in apps:
        if a['group'] != 'Fazz' or a['id'] not in raw:
            continue
        for r in raw[a['id']]:
            if r.get('score') not in (1, 2) or len((r.get('content') or '').split()) < 3:
                continue
            text = r.get('content') or ''
            th = [t for t, p in ISSUE_THEMES[:-1] if re.search(p, text, re.I)] or ['Other / unclear']
            rid = hashlib.sha1(str(r.get('reviewId')).encode()).hexdigest()[:14]
            keep[rid] = {'id': rid, 'app': a['id'], 'appName': a['name'], 'date': r['at'].date().isoformat(), 'score': r['score'], 'text': redact_long(text),
                         'version': r.get('reviewCreatedVersion') or r.get('appVersion') or None, 'thumbs': r.get('thumbsUpCount') or 0,
                         'replied': bool(r.get('replyContent')), 'repliedAt': r['repliedAt'].date().isoformat() if r.get('repliedAt') else None, 'themes': th}
    items = [r for r in keep.values() if r['date'] >= cutoff]
    by_app = collections.defaultdict(list)
    for r in sorted(items, key=lambda r: r['date'], reverse=True):
        by_app[r['app']].append(r)
    items = [r for rs in by_app.values() for r in rs[:600]]
    ISSUES_FILE.write_text(json.dumps({'collectedAt': STAMP, 'themes': [t for t, _ in ISSUE_THEMES], 'items': sorted(items, key=lambda r: r['date'], reverse=True),
        'method': 'Google Play public 1-2 star reviews of Fazz apps (Indonesian storefront), newest first, kept 180 days. Text is redacted (emails, phone and account numbers) and shortened; no reviewer names or identities are stored. Themes come from keyword rules in Bahasa Indonesia and English.'}, ensure_ascii=False, separators=(',', ':')))
    print('review issues:', len(items))


def day_vectors(items):
    """Per-day aggregate: [n, sum of stars, 1-2 star count, 1★..5★ counts, 1-2★ mentions per theme, 4-5★ mentions per theme]."""
    out = {}
    for r in items:
        d = r['at'].date().isoformat()
        v = out.setdefault(d, [0] * (8 + 2 * len(THEMES)))
        sc, text = r['score'], r.get('content') or ''
        v[0] += 1; v[1] += sc; v[2] += sc <= 2; v[2 + sc] += 1
        for k, (_, pat) in enumerate(THEMES):
            if re.search(pat, text, re.I):
                if sc <= 2: v[8 + k] += 1
                elif sc >= 4: v[8 + len(THEMES) + k] += 1
    return out


def history_summary(days):
    """Full-period figures from the per-day history: totals, shares, star mix, months and complaint themes."""
    days = {d: v for d, v in days.items() if d >= SINCE.date().isoformat() and v[0]}
    if not days:
        return None
    n = sum(v[0] for v in days.values()); stars = [sum(v[2 + k] for v in days.values()) for k in range(1, 6)]
    months = collections.defaultdict(lambda: [0, 0, 0])
    for d, v in days.items():
        m = months[d[:7]]; m[0] += v[0]; m[1] += v[1]; m[2] += v[2]
    T = len(THEMES)
    return {'n': n, 'from': min(days), 'to': max(days), 'avg': round(sum(v[1] for v in days.values()) / n, 2),
            'positiveShare': round((stars[3] + stars[4]) / n, 3), 'negativeShare': round((stars[0] + stars[1]) / n, 3),
            'distribution': {str(k + 1): stars[k] for k in range(5)},
            'monthly': [{'month': m, 'n': v[0], 'avg': round(v[1] / v[0], 2), 'negativeShare': round(v[2] / v[0], 3)} for m, v in sorted(months.items())],
            'themes': {t: {'neg': sum(v[8 + k] for v in days.values()), 'pos': sum(v[8 + T + k] for v in days.values())} for k, (t, _) in enumerate(THEMES)}}


def merge_history(entry, items, reached):
    """Overwrite complete days from this window (the oldest collected day can be partial unless 1 Jan was reached)."""
    vec = day_vectors(items)
    days = sorted(vec)
    complete = days if reached else days[1:]
    store = entry.setdefault('days', {})
    if complete and store and not reached:
        latest = max(store)
        gap_from = (dt.date.fromisoformat(latest) + dt.timedelta(days=1)).isoformat()
        if complete[0] > gap_from:  # window did not reach back to the last stored day: record the gap honestly
            entry.setdefault('gaps', []).append({'from': gap_from, 'to': (dt.date.fromisoformat(complete[0]) - dt.timedelta(days=1)).isoformat(), 'detectedAt': STAMP})
    for d in complete:
        store[d] = vec[d]
    if reached:
        entry['complete'] = True; entry['gaps'] = []; entry['backfilledAt'] = STAMP
    entry['updatedAt'] = STAMP


def fetch(aid, cap=CAP):
    rows, token, reached, seen = [], None, False, set()
    while len(rows) < cap:
        batch, token = play_reviews(aid, lang='id', country='id', sort=Sort.NEWEST, count=PAGE, continuation_token=token)
        if not batch:
            break
        for r in batch:
            rid = r.get('reviewId')
            if not r.get('at') or r['at'].date() > NOW.date() or (rid and rid in seen): continue
            if r.get('at') and r['at'] < SINCE:
                reached = True
                break
            rows.append(r)
            if rid: seen.add(rid)
        if reached or not token:
            break
    return rows, reached


def analyse(rows):
    items = [r for r in rows if r.get('score') in range(1, 6) and r.get('at')]
    n = len(items)
    if not n:
        return None
    pos = [r for r in items if r['score'] >= 4]
    neg = [r for r in items if r['score'] <= 2]
    pos_df, neg_df = collections.Counter(), collections.Counter()
    for r in pos:
        pos_df.update(terms(r.get('content') or ''))
    for r in neg:
        neg_df.update(terms(r.get('content') or ''))
    pterms, nterms = distinctive(pos_df, neg_df, max(1, len(pos)), max(1, len(neg)))
    # Up to 3 short, redacted example quotes per top term (no reviewer identity), newest first.
    def examples_for(term_rows, side_rows):
        out = {}
        for term, *_ in term_rows[:25]:
            hits = [r for r in side_rows if term in terms(r.get('content') or '') and len((r.get('content') or '').split()) >= 5]
            out[term] = [{'score': r['score'], 'date': r['at'].date().isoformat(), 'text': redact(r['content'])} for r in hits[:3]]
        return out
    term_examples = {'pos': examples_for(pterms, pos), 'neg': examples_for(nterms, neg)}
    months = collections.defaultdict(lambda: [0, 0, 0])
    for r in items:
        m = months[r['at'].strftime('%Y-%m')]
        m[0] += 1; m[1] += r['score']; m[2] += r['score'] <= 2
    themes = {t: {'neg': sum(bool(re.search(p, r.get('content') or '', re.I)) for r in neg), 'pos': sum(bool(re.search(p, r.get('content') or '', re.I)) for r in pos)} for t, p in THEMES}
    dates = sorted(r['at'] for r in items)
    def ex(rs, k):
        rs = [r for r in rs if len((r.get('content') or '').split()) >= 6]
        return [{'score': r['score'], 'date': r['at'].date().isoformat(), 'text': redact(r['content'])} for r in rs[:k]]
    return {'n': n, 'from': dates[0].date().isoformat(), 'to': dates[-1].date().isoformat(), 'avg': round(sum(r['score'] for r in items) / n, 2),
            'positiveShare': round(len(pos) / n, 3), 'negativeShare': round(len(neg) / n, 3),
            'distribution': {str(k): sum(r['score'] == k for r in items) for k in range(1, 6)},
            'devReplyRate': round(sum(bool(r.get('replyContent')) for r in items) / n, 3),
            'monthly': [{'month': m, 'n': v[0], 'avg': round(v[1] / v[0], 2), 'negativeShare': round(v[2] / v[0], 3)} for m, v in sorted(months.items())],
            'positiveTerms': pterms, 'negativeTerms': nterms, 'themes': themes,
            'examples': {'positive': ex(pos, 2), 'negative': ex(neg, 3)}, 'termExamples': term_examples}, items


def main():
    apps = json.loads(APPS_FILE.read_text())['apps']
    prior = json.loads(DEST.read_text()) if DEST.exists() else {'apps': {}, 'daily': {}}
    daily = prior.get('daily', {})
    hist = json.loads(HIST_FILE.read_text()) if HIST_FILE.exists() else {'apps': {}}
    hist.setdefault('apps', {})
    import sys
    backfill = '--backfill' in sys.argv
    out_apps, raw = {}, {}

    def one(a):
        try:
            entry = hist['apps'].get(a['id'], {})
            rows, reached = fetch(a['id'], cap=10**7 if backfill and not entry.get('complete') else CAP)
            return a, rows, reached, None
        except Exception as err:
            return a, [], False, type(err).__name__

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(one, apps))
    for a, rows, reached, err in results:
        if err or not rows:
            out_apps[a['id']] = {**(prior.get('apps', {}).get(a['id']) or {}), 'name': a['name'], 'group': a['group'], 'status': 'retained' if prior.get('apps', {}).get(a['id']) else 'unavailable', 'error': err or 'No public reviews returned', 'lastAttemptAt': STAMP}
            continue
        res = analyse(rows[:CAP])  # words, quotes and reply rate: newest window only
        if not res:
            continue
        summary, items = res
        entry = hist['apps'].setdefault(a['id'], {})
        merge_history(entry, [r for r in rows if r.get('score') in range(1, 6) and r.get('at')], reached)
        # Words, phrases, quotes and reply rate describe the recent window; totals, shares, months and themes use the full history.
        summary['termsWindow'] = {'n': summary['n'], 'from': summary['from'], 'to': summary['to']}
        full = history_summary(entry['days'])
        complete = entry.get('complete') and not entry.get('gaps')
        if full and (complete or full['n'] > summary['n']):
            summary.update(full)
        summary.update({'name': a['name'], 'group': a['group'], 'segment': a['segment'], 'coverage': 'full-2026' if complete else 'partial-2026', 'gaps': entry.get('gaps', [])[-5:], 'status': 'retrieved', 'retrievedAt': STAMP})
        out_apps[a['id']] = summary
        raw[a['id']] = items
        # Merge complete days into the persistent 2026 daily timeline (the oldest collected day may be partial).
        by_day = collections.defaultdict(lambda: [0, 0, 0])
        for r in items:
            d = by_day[r['at'].date().isoformat()]
            d[0] += 1; d[1] += r['score']; d[2] += r['score'] <= 2
        days = sorted(by_day)
        complete = days if reached else days[1:]
        tl = daily.setdefault(a['id'], {})
        for d in complete:
            tl[d] = by_day[d]
        for d, v in entry.get('days', {}).items():
            tl[d] = v[:3]
        daily[a['id']] = dict(sorted(tl.items())[-400:])
    # Group views: all Fazz apps vs all competitors.
    groups = {}
    for g in ['Fazz', 'Competitor']:
        items = [r for aid, rs in raw.items() if out_apps[aid].get('group') == g for r in rs]
        res = analyse(items) if items else None
        if res:
            groups[g] = res[0]
            groups[g]['termsWindow'] = {'n': res[0]['n'], 'from': res[0]['from'], 'to': res[0]['to'], 'basis': f'newest {CAP:,} reviews per app'}
            merged = {}
            for aid, e in hist['apps'].items():
                if out_apps.get(aid, {}).get('group') != g: continue
                for d, v in e.get('days', {}).items():
                    m = merged.setdefault(d, [0] * len(v))
                    for k, x in enumerate(v): m[k] += x
            full = history_summary(merged)
            if full: groups[g].update(full)
    out = {'collectedAt': STAMP, 'cadenceMinutes': 60, 'coverage': {'retrievedApps': sum(a.get('status')=='retrieved' for a in out_apps.values()), 'totalApps': len(apps)}, 'since': SINCE.date().isoformat(), 'platforms': ['Google Play (Indonesia)'],
           'method': 'Google Play public reviews, Indonesian storefront, every review since 1 Jan 2026. A one-off backfill read each app back to 1 January; each hourly run then re-reads the newest ' + str(CAP) + ' reviews and updates per-day counts, so totals, star mix, months and complaint themes cover the whole year. Distinctive words, quotes and reply rate use the most recent window (termsWindow), because full review text is not stored. Words and phrases are counted once per review; positive = 4-5 stars, negative = 1-2 stars; ranking uses a log-odds ratio with an informative prior so words common to both sides are excluded. Example quotes are short and redacted; no reviewer identity or full text is stored.',
           'apps': out_apps, 'groups': groups, 'daily': daily}
    out['coverage'].update({'full2026Apps': sum(v.get('coverage') == 'full-2026' for v in out_apps.values()), 'reviews2026': sum(v.get('n') or 0 for v in out_apps.values() if v.get('status') == 'retrieved')})
    hist.update({'since': SINCE.date().isoformat(), 'updatedAt': STAMP, 'fields': 'n, star sum, 1-2 star count, 1-5 star counts, 1-2 star theme mentions, 4-5 star theme mentions', 'themes': [t for t, _ in THEMES]})
    HIST_FILE.write_text(json.dumps(hist, separators=(',', ':')))
    DEST.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print([(v.get('name'), v.get('n'), v.get('coverage')) for v in out_apps.values()])
    try:
        write_issues(apps, raw)
    except Exception as err:
        print('review issues unavailable:', type(err).__name__, err)


if __name__ == '__main__':
    main()
