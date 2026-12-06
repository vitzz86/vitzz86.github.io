"""Builds dist/data/news-sources.json: the full competitor & ecosystem watchlist.

One place to maintain coverage. Each company has a group, an English (and where useful a Bahasa
Indonesia) Google News query, a must-match pattern (the headline has to name the company) and
optional homonym exclusions. Official newsrooms and industry media feeds are added with a
watchlist filter so only relevant headlines are kept. Run: python3 scripts/build_sources.py
"""
import json, urllib.parse, re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / 'data/news-sources.json'
# Registry names that are also common words or other organisations: their leadership feed also needs a finance term.
AMBIGUOUS = {'Wise','Aspire','Circle','Flip','Ripple','Agora','Gate','Gemini','Base','Anchorage','Stripe','Bibit','Pintu','DANA','OVO','Thunes','MAS','BIS','Morpho','Reku','Qasir','majoo','Superstate','Marketnode'}
FIN_CONTEXT = r'fintech|payment|bank|crypto|exchange|stablecoin|money|transfer|remittance|wallet|card|financ|token|blockchain|digital asset|treasury|invest|capital|fund|ledger|\bpay\b'


def gnews(q, lang='en'):
    return 'https://news.google.com/rss/search?' + urllib.parse.urlencode({'q': q + ' when:90d', 'hl': 'en-ID' if lang == 'en' else 'id', 'gl': 'ID', 'ceid': 'ID:en' if lang == 'en' else 'ID:id'})


FAZZ_NOT = r'dubai|sheikh|hamdan|crown prince|para.?cycling|championship|uae|emirat|voli|volley|timnas|apotek|farma|amdk|air minum|asian games|rama fazza'
# (name, group, english query, bahasa query or None, must regex, not regex or None)
C = [
    # Fazz group
    ('Fazz', 'Fazz group', 'Fazz OR Payfazz OR Fazza fintech', 'Payfazz OR Fazza OR "Fazz Business"', r'payfazz|\bfazz\b|fazza.{0,40}(aplikasi|app|tabungan|nabung|pinjam|wallet|dompet|keuangan)|(aplikasi|app|tabungan|wallet|dompet).{0,40}fazza', FAZZ_NOT),
    ('Kasir Pintar', 'Fazz group', None, '"Kasir Pintar"', r'kasir pintar', None),
    ('StraitsX', 'Fazz group', 'StraitsX OR XSGD OR XUSD OR XIDR', 'StraitsX OR XSGD', r'straitsx|xsgd|xusd|xidr', None),
    # Indonesia: wallets & consumer payments
    ('DANA', 'Indonesia competitors', '"DANA Indonesia" OR "DANA e-wallet" OR "DANA wallet"', '"aplikasi DANA" OR "saldo DANA" OR "DANA Indonesia"', r'\bdana\b', r'dana white|ufc|dana pensiun|dana desa|dana hibah|dana bos|dana bansos|penyaluran dana|dana publik'),
    ('OVO', 'Indonesia competitors', 'OVO e-wallet Indonesia', '"OVO" dompet digital OR "aplikasi OVO"', r'\bovo\b', r'ovo cooker|ovovegetarian'),
    ('GoPay', 'Indonesia competitors', 'GoPay Indonesia OR "GoTo Financial"', 'GoPay OR "GoTo Financial"', r'gopay|goto financial', None),
    ('ShopeePay', 'Indonesia competitors', 'ShopeePay OR SeaMoney OR "Monee"', 'ShopeePay OR SPayLater', r'shopeepay|seamoney|\bmonee\b|spaylater', None),
    ('LinkAja', 'Indonesia competitors', 'LinkAja', 'LinkAja', r'linkaja', None),
    ('Flip', 'Indonesia competitors', 'Flip fintech Indonesia transfer', '"Flip" transfer antar bank OR "aplikasi Flip"', r'\bflip\b', r'backflip|flip phone|galaxy z flip|flip-flop|flipkart'),
    ('Kredivo', 'Indonesia competitors', 'Kredivo', 'Kredivo', r'kredivo', None),
    ('Akulaku', 'Indonesia competitors', 'Akulaku', 'Akulaku', r'akulaku', None),
    # Indonesia: payment gateways & B2B
    ('Xendit', 'Indonesia competitors', 'Xendit', 'Xendit', r'xendit', None),
    ('DOKU', 'Indonesia competitors', 'DOKU payment gateway', '"DOKU" payment gateway OR "DOKU" pembayaran', r'\bdoku\b', None),
    ('Midtrans', 'Indonesia competitors', 'Midtrans', 'Midtrans', r'midtrans', None),
    ('iPaymu', 'Indonesia competitors', None, 'iPaymu', r'ipaymu', None),
    ('Durianpay', 'Indonesia competitors', 'Durianpay', 'Durianpay', r'durianpay', None),
    # Indonesia: agents, merchants & POS
    ('Mitra Bukalapak', 'Indonesia competitors', '"Mitra Bukalapak" OR Bukalapak fintech', '"Mitra Bukalapak"', r'bukalapak', None),
    ('Mitra Shopee', 'Indonesia competitors', None, '"Mitra Shopee"', r'mitra shopee', None),
    ('BukuWarung', 'Indonesia competitors', 'BukuWarung', 'BukuWarung', r'bukuwarung', None),
    ('majoo', 'Indonesia competitors', None, 'majoo aplikasi kasir', r'\bmajoo\b', None),
    ('Qasir', 'Indonesia competitors', None, '"Qasir" aplikasi kasir', r'\bqasir\b', None),
    ('Moka POS', 'Indonesia competitors', None, '"Moka POS" OR "Moka" GoTo kasir', r'moka pos|\bmoka\b.{0,20}(kasir|pos|goto)', None),
    # Indonesia: crypto & investing
    ('Pintu', 'Indonesia competitors', '"Pintu" crypto exchange Indonesia', '"Pintu" kripto OR "aplikasi Pintu"', r'\bpintu\b', r'pintu masuk|pintu tol|pintu air|pintu rumah|buka pintu|pintu gerbang|depan pintu'),
    ('Indodax', 'Indonesia competitors', 'Indodax', 'Indodax', r'indodax', None),
    ('Tokocrypto', 'Indonesia competitors', 'Tokocrypto', 'Tokocrypto', r'tokocrypto', None),
    ('Reku', 'Indonesia competitors', 'Reku crypto Indonesia', '"Reku" kripto', r'\breku\b', None),
    ('Pluang', 'Indonesia competitors', 'Pluang', 'Pluang', r'pluang', None),
    ('Bibit', 'Indonesia competitors', '"Bibit" investment app Indonesia', '"aplikasi Bibit" OR "Bibit.id"', r'\bbibit\b', r'bibit (padi|tanaman|unggul|ikan|sawit|pohon|jagung)|benih'),
    ('Ajaib', 'Indonesia competitors', 'Ajaib Indonesia investing', '"Ajaib" saham OR kripto', r'\bajaib\b', None),
    ('Nanovest', 'Indonesia competitors', 'Nanovest', 'Nanovest', r'nanovest', None),
    # Indonesia: banks' digital arms (partners and competitors)
    ('BCA digital', 'Indonesia competitors', None, '"blu BCA" OR "BCA Digital" OR "myBCA"', r'blu by bca|blu bca|bca digital|mybca', None),
    ('Bank Jago', 'Indonesia competitors', '"Bank Jago"', '"Bank Jago"', r'bank jago', None),
    ('SeaBank', 'Indonesia competitors', 'SeaBank Indonesia', 'SeaBank', r'seabank', None),
    # Regional & global payments
    ('Airwallex', 'Regional & global payments', 'Airwallex', None, r'airwallex', None),
    ('Aspire', 'Regional & global payments', 'Aspire business account fintech', None, r'\baspire\b', None),
    ('Wise', 'Regional & global payments', 'Wise payments cross-border', None, r'\bwise\b', r'otherwise|wise men|penny.?wise|street.?wise|wise words'),
    ('Nium', 'Regional & global payments', 'Nium payments', None, r'\bnium\b', None),
    ('Thunes', 'Regional & global payments', 'Thunes payments', None, r'thunes', None),
    ('Rapyd', 'Regional & global payments', 'Rapyd payments', None, r'rapyd', None),
    ('Payoneer', 'Regional & global payments', 'Payoneer', None, r'payoneer', None),
    ('Ant International', 'Regional & global payments', '"Ant International" OR Alipay+', None, r'ant international|alipay', None),
    ('Grab Financial', 'Regional & global payments', 'GrabPay OR "Grab Financial" OR GXS', 'GrabPay OR "Grab Financial"', r'grabpay|grab financial|\bgxs\b|grab.{0,30}(payment|fintech|stablecoin|wallet|bank)', None),
    ('Coins.ph', 'Regional & global payments', 'Coins.ph', None, r'coins\.ph', None),
    ('2C2P', 'Regional & global payments', '2C2P payments', None, r'2c2p', None),
    ('Stripe', 'Regional & global payments', 'Stripe stablecoin OR Bridge payments', None, r'\bstripe\b', None),
    ('Visa', 'Regional & global payments', 'Visa stablecoin OR "Visa Direct" OR agentic', None, r'\bvisa\b', r'visa (application|free|policy|on arrival|waiver)|golden visa|student visa|work visa'),
    ('Mastercard', 'Regional & global payments', 'Mastercard stablecoin OR crypto OR agentic', None, r'mastercard', None),
    ('PayPal', 'Regional & global payments', 'PayPal PYUSD OR stablecoin', None, r'paypal|pyusd', None),
    # Stablecoins & digital assets
    ('Circle', 'Stablecoins & digital assets', 'Circle USDC stablecoin', None, r'\bcircle\b|usdc', None),
    ('Tether', 'Stablecoins & digital assets', 'Tether USDT', None, r'tether|usdt', None),
    ('Paxos', 'Stablecoins & digital assets', 'Paxos stablecoin', None, r'paxos|usdg', None),
    ('Ripple', 'Stablecoins & digital assets', 'Ripple RLUSD OR payments', None, r'ripple|rlusd', None),
    ('First Digital', 'Stablecoins & digital assets', '"First Digital" FDUSD', None, r'fdusd|first digital', None),
    ('Agora', 'Stablecoins & digital assets', 'Agora AUSD stablecoin', None, r'\bausd\b|agora.{0,20}stablecoin', None),
    ('Aave', 'Stablecoins & digital assets', 'Aave lending stablecoin', None, r'\baave\b', None),
    ('Uniswap', 'Stablecoins & digital assets', 'Uniswap', None, r'uniswap', None),
    ('Morpho', 'Stablecoins & digital assets', 'Morpho lending', None, r'morpho', None),
    ('Chainlink', 'Stablecoins & digital assets', 'Chainlink CCIP institutional', None, r'chainlink|ccip', None),
    ('Solana', 'Stablecoins & digital assets', 'Solana stablecoin OR payments', None, r'solana', None),
    ('Tokenisation', 'Stablecoins & digital assets', 'tokenized deposits OR "Project Guardian" OR "tokenised deposits" OR "real-world assets"', None, r'tokeni[sz]|guardian|real.world asset', None),
    # Top crypto exchanges (global + Asia): business, licensing, stablecoin and payments moves
    ('Binance', 'Crypto exchanges', 'Binance', 'Binance Indonesia OR Tokocrypto Binance', r'binance', None),
    ('Coinbase', 'Crypto exchanges', 'Coinbase', None, r'coinbase', None),
    ('OKX', 'Crypto exchanges', 'OKX exchange', None, r'\bokx\b', None),
    ('Bybit', 'Crypto exchanges', 'Bybit', None, r'bybit', None),
    ('Kraken', 'Crypto exchanges', 'Kraken crypto exchange', None, r'kraken', None),
    ('Bitget', 'Crypto exchanges', 'Bitget', None, r'bitget', None),
    ('KuCoin', 'Crypto exchanges', 'KuCoin', None, r'kucoin', None),
    ('Crypto.com', 'Crypto exchanges', '"Crypto.com"', None, r'crypto\.com', None),
    ('Gate', 'Crypto exchanges', '"Gate.io" OR "Gate exchange"', None, r'gate\.io|gate exchange|\bgate\b.{0,20}(crypto|exchange)', None),
    ('Upbit', 'Crypto exchanges', 'Upbit OR Dunamu', 'Upbit Indonesia', r'upbit|dunamu', None),
    ('HTX', 'Crypto exchanges', 'HTX exchange OR Huobi', None, r'\bhtx\b|huobi', None),
    ('Gemini', 'Crypto exchanges', 'Gemini crypto exchange', None, r'gemini.{0,40}(exchange|crypto|stablecoin|winklevoss|gusd|ipo)|winklevoss', None),
    ('Bitkub', 'Crypto exchanges', 'Bitkub', None, r'bitkub', None),
    ('Coinhako', 'Crypto exchanges', 'Coinhako', None, r'coinhako', None),
    # Infrastructure (custody, compliance, treasury)
    ('Fireblocks', 'Infrastructure', 'Fireblocks', None, r'fireblocks', None),
    ('Chainalysis', 'Infrastructure', 'Chainalysis', None, r'chainalysis', None),
    ('Elliptic', 'Infrastructure', 'Elliptic crypto compliance', None, r'elliptic', None),
    ('BitGo', 'Infrastructure', 'BitGo', None, r'bitgo', None),
    ('Anchorage', 'Infrastructure', 'Anchorage Digital', None, r'anchorage digital', None),
    ('Modern Treasury', 'Infrastructure', '"Modern Treasury"', None, r'modern treasury', None),
    # AI & operations
    ('Agentic payments', 'AI & operations', '"agentic payments" OR "agentic commerce" OR "AI agent payments"', None, r'agentic|ai agent', None),
    ('Intercom Fin', 'AI & operations', 'Intercom Fin AI agent customer service', None, r'intercom|\bfin\b', None),
    # Regulators & policy
    ('Bank Indonesia', 'Regulators & policy', '"Bank Indonesia" payment OR rupiah OR QRIS OR "digital rupiah"', '"Bank Indonesia" QRIS OR "sistem pembayaran" OR "rupiah digital" OR BI-FAST', r'bank indonesia|\bbi\b|qris|rupiah|bi-fast', r'volley|spikers|football|sepak bola|liga|kurs .{0,12} hari ini'),
    ('OJK', 'Regulators & policy', 'OJK crypto OR "digital asset" OR fintech OR stablecoin', 'OJK "aset kripto" OR "aset keuangan digital" OR stablecoin OR pinjol', r'\bojk\b|otoritas jasa keuangan|financial services authority', None),
    ('MAS', 'Regulators & policy', '"Monetary Authority of Singapore" stablecoin OR "digital asset" OR payments', None, r'monetary authority of singapore|\bmas\b', r'christmas|xmas|\bmas\b (selamat|ganteng)'),
    ('FATF', 'Regulators & policy', 'FATF virtual assets OR stablecoin OR "travel rule"', None, r'\bfatf\b', None),
    ('QRIS', 'Regulators & policy', 'QRIS cross-border', 'QRIS antarnegara OR "QRIS cross border" OR "transaksi QRIS"', r'\bqris\b', None),
    ('Stablecoin policy', 'Regulators & policy', 'stablecoin regulation OR "stablecoin law" OR "stablecoin Indonesia" OR "rupiah stablecoin"', 'stablecoin rupiah OR "aturan stablecoin"', r'stablecoin|rupiah digital', None),
    ('BIS', 'Regulators & policy', '"Bank for International Settlements" stablecoin OR tokenisation', None, r'\bbis\b|bank for international settlements', None),
]
MEDIA_PAT = {
    'DANA': r'(aplikasi|dompet digital|e-wallet|saldo|uang elektronik|dompet) dana\b|\bdana indonesia|\bdana (e-wallet|wallet)',
    'Flip': r'flip\.id|aplikasi flip|flip (fintech|transfer)', 'Pintu': r'pintu (kripto|crypto|exchange)|aplikasi pintu|pintu\.co',
    'Bibit': r'bibit\.id|aplikasi bibit|bibit (reksa dana|investasi)', 'Ajaib': r'ajaib (sekuritas|kripto|app)|aplikasi ajaib',
    'Wise': r'\bwise (plc|platform|payments)|wise\.com', 'Aspire': r'aspire (fintech|business|app)',
    'Visa': r'\bvisa\b.{0,40}(stablecoin|crypto|kripto|payment|pembayaran|card|kartu|fintech|tokeni|agentic)|(stablecoin|crypto|payment|agentic).{0,40}\bvisa\b',
    'Circle': r'usdc|\bcrcl\b|circle (internet|ceo|payments|arc|stock|shares)|circle.{0,25}(stablecoin|charter|licen)',
    'Bank Indonesia': r'bank indonesia.{0,80}(stablecoin|rupiah digital|digital|qris|pembayaran|payment|bi-fast|kripto|crypto|fintech|pjp|e-money|uang elektronik|transfer|remit)|(stablecoin|rupiah digital|digital|qris|pembayaran|payment|kripto|crypto|fintech|uang elektronik).{0,80}bank indonesia|rupiah digital|digital rupiah|proyek garuda|bi-fast|qris.{0,40}(transaksi|tumbuh|naik|antarnegara|cross|lintas negara|merchant|pengguna|biaya|mdr|tarif|volume)', 'MAS': r'monetary authority of singapore',
    'OJK': r'(\bojk\b|otoritas jasa keuangan).{0,80}(kripto|crypto|aset digital|aset keuangan digital|fintech|pinjol|pindar|p2p|stablecoin|inovasi|sandbox|iakd|digital|e-wallet|pembayaran|paylater|bursa kripto|tokeni)|(kripto|crypto|aset digital|aset keuangan digital|fintech|pinjol|pindar|p2p|stablecoin|paylater|bursa kripto).{0,80}(\bojk\b|otoritas jasa keuangan)',
    'QRIS': r'qris.{0,40}(transaksi|tumbuh|naik|antarnegara|cross|lintas negara|merchant|pengguna|biaya|mdr|tarif|volume|jepang|china|arab|india|korea)',
    'BIS': r'bank for international settlements', 'Intercom Fin': None, 'Agentic payments': r'agentic (payment|commerce)|ai agent.{0,30}(pay|commerce|stablecoin)',
    'Solana': r'solana.{0,40}(stablecoin|payment|tokeni|etf|institution|bank)', 'Stablecoin policy': r'stablecoin.{0,60}(indonesia|rupiah)|(indonesia|rupiah).{0,60}stablecoin',
    'Gemini': r'winklevoss|gemini (exchange|trust|space station)|\bgusd\b', 'Gate': r'gate\.io|gate exchange', 'Stripe': r'\bstripe\b',
}
media_pat = lambda c: MEDIA_PAT.get(c[0], c[4])
# Top exchanges' own announcement feeds: keep strategic moves only (stablecoins, payments, licences, regional, tokenisation, partnerships)
EXCH_KEEP = r'stablecoin|usdc|usdt|usd1|fdusd|rlusd|pyusd|xsgd|xusd|xidr|\bidr\b|rupiah|indonesia|singapore|southeast asia|asia|thailand|philippines|vietnam|malaysia|licen[cs]|regulat|complian|vasp|\bmica\b|payment|\bpay\b|card|remittance|fiat|on-?ramp|off-?ramp|tokeni[sz]|\brwa\b|real-world|bstocks?|stocks?\b|securities|institution|custody|treasury|\bbank|travel rule|proof of reserve|\bai\b|agent|partner|acqui|launch|introduc'
EXCH_DROP = r'airdrop|maintenance|suspend|resum(e|ption)|delist|removal|websocket|api update|rewards? distribution|referral|tournament|leaderboard|red packet|quiz|copy trad|contract swap|network upgrade|hard fork|launchpool|megadrop|hodler|giveaway|carnival|competition|campaign|word of the day|\bvip\b|trading bot|grid|perpetual|futures|margin|options|pre-market|alpha|square|year-end gift|monthly|weekly|reward|voucher|bonanza|affiliate|dividend|challenge|\bshare (up to|a|in)\b|cashback|\bapr\b|yield boost|gacha|deposit|withdraw|trading pairs?|maker fee|promotion|promo\b|celebrate|black friday|holiday|scheduled upgrade|\bwin\b|prize|lucky|new users?|invite|bonus|\bearn up|as collateral|convert:|zero.fee|trading (contest|challenge)|stake|staking|launchpad|bounty|ama\b|community hero|blockchain week|carnival|festive|monitoring tag|seed tag|stock split|adr fees?|university|share [\d,]+|balance adjustment|fee update'
EXCHANGES = [
    ('Binance', 'https://www.binance.com/bapi/composite/v1/public/cms/article/list/query?type=1&pageNo=1&pageSize=50', 'binance'),
    ('OKX', 'https://www.okx.com/api/v5/support/announcements', 'okx'),
    ('Bitget', 'https://api.bitget.com/api/v2/public/annoucements?language=en_US', 'bitget'),
    ('KuCoin', 'https://api.kucoin.com/api/v3/announcements?pageSize=100&lang=en_US', 'kucoin'),
    ('Kraken', 'https://blog.kraken.com/feed', 'rss'),
]
WATCH = '|'.join([media_pat(c) for c in C if media_pat(c)] + [r'stablecoin', r'e-wallet|dompet digital', r'payment gateway', r'fintech', r'aset kripto|crypto asset', r'pembayaran digital|digital payment', r'tokeni[sz]', r'cross-border payment', r'bursa kripto|crypto exchange|exchange kripto', r'remittance|remitansi'])

OFFICIAL = [  # company newsrooms with dedicated parsers in news.py
    {'entity': 'StraitsX', 'url': 'https://www.straitsx.com/blog', 'sourceType': 'official', 'format': 'html', 'group': 'Fazz group', 'language': 'en'},
    {'entity': 'Airwallex', 'url': 'https://www.airwallex.com/newsroom', 'sourceType': 'official', 'format': 'html', 'group': 'Regional & global payments', 'language': 'en'},
    {'entity': 'Ripple', 'url': 'https://ripple.com/insights/', 'sourceType': 'official', 'format': 'html', 'group': 'Stablecoins & digital assets', 'language': 'en'},
    {'entity': 'Stripe', 'url': 'https://stripe.com/blog/feed.rss', 'sourceType': 'official', 'format': 'rss', 'group': 'Regional & global payments', 'language': 'en'},
    {'entity': 'Aave governance', 'url': 'https://governance.aave.com/latest.rss', 'sourceType': 'governance', 'format': 'rss', 'group': 'Stablecoins & digital assets', 'language': 'en'},
]
MEDIA = [
    ('Cointelegraph', 'https://cointelegraph.com/rss', 'Industry media'), ('Decrypt', 'https://decrypt.co/feed', 'Industry media'),
    ('CoinDesk', 'https://www.coindesk.com/arc/outboundfeeds/rss/', 'Industry media'), ('The Block', 'https://www.theblock.co/rss.xml', 'Industry media'),
    ('Blockworks', 'https://blockworks.co/feed', 'Industry media'), ('Ledger Insights', 'https://www.ledgerinsights.com/feed/', 'Industry media'),
    ('Fintech Singapore', 'https://fintechnews.sg/feed/', 'Industry media'), ('Tech in Asia', 'https://www.techinasia.com/feed', 'Industry media'),
    ('PYMNTS', 'https://www.pymnts.com/feed/', 'Industry media'), ('DailySocial', 'https://dailysocial.id/feed', 'Industry media'),
    ('CNBC Indonesia Tech', 'https://www.cnbcindonesia.com/tech/rss', 'Industry media'), ('CNBC Indonesia Market', 'https://www.cnbcindonesia.com/market/rss', 'Industry media'),
    ('Kontan Keuangan', 'https://keuangan.kontan.co.id/rss', 'Industry media'), ('Kontan Investasi', 'https://investasi.kontan.co.id/rss', 'Industry media'),
    ('Detik Finance', 'https://finance.detik.com/rss', 'Industry media'), ('Liputan6 Bisnis', 'https://feed.liputan6.com/rss/bisnis', 'Industry media'),
    ('CNN Indonesia Ekonomi', 'https://www.cnnindonesia.com/ekonomi/rss', 'Industry media'), ('Tempo Bisnis', 'https://rss.tempo.co/bisnis', 'Industry media'),
    ('IDX Channel', 'https://www.idxchannel.com/rss', 'Industry media'), ('CNBC Indonesia News', 'https://www.cnbcindonesia.com/news/rss', 'Industry media'),
    ('DL News', 'https://www.dlnews.com/arc/outboundfeeds/rss/', 'Industry media'), ('The Defiant', 'https://thedefiant.io/api/feed', 'Industry media'),
    ('CryptoSlate', 'https://cryptoslate.com/feed/', 'Industry media'), ('Fintech Philippines', 'https://fintechnews.ph/feed/', 'Industry media'),
    ('Vulcan Post', 'https://vulcanpost.com/feed/', 'Industry media'), ('Business Times SG', 'https://www.businesstimes.com.sg/rss/companies-markets', 'Industry media'),
    ('Straits Times Business', 'https://www.straitstimes.com/news/business/rss.xml', 'Industry media'), ('Katadata', 'https://katadata.co.id/rss', 'Industry media'),
    ('Antara Ekonomi', 'https://www.antaranews.com/rss/ekonomi-finansial.xml', 'Industry media'),
]


def main():
    items = [dict(x, label=x['entity'] + (' newsroom' if x['sourceType'] == 'official' else '')) for x in OFFICIAL]
    for name, url, group in MEDIA:
        items.append({'entity': name, 'url': url, 'sourceType': 'media', 'format': 'rss', 'group': group, 'label': name, 'language': 'id' if 'Indonesia' in name or name.split()[0] in ('Kontan', 'Katadata', 'Antara', 'DailySocial', 'Detik', 'Liputan6', 'Tempo', 'IDX') else 'en', 'must': WATCH, 'attribute': True})
    items.append({'entity': 'Grab', 'url': 'https://www.grab.com/sg/press/feed/', 'sourceType': 'official', 'format': 'rss', 'group': 'Regional & global payments', 'language': 'en', 'must': r'pay|financ|fintech|bank|wallet|stablecoin|merchant|digital|ai\b'})
    for name, url, fmt in EXCHANGES:
        items.append({'entity': name, 'url': url, 'sourceType': 'official', 'format': fmt, 'group': 'Crypto exchanges', 'language': 'en', 'must': EXCH_KEEP, 'not': EXCH_DROP, 'label': name + ' announcements' if fmt != 'rss' else name + ' blog'})
    items.append({'entity': 'Chainalysis', 'url': 'https://blog.chainalysis.com/feed/', 'sourceType': 'official', 'format': 'rss', 'group': 'Infrastructure', 'language': 'en'})
    for name, group, en, idq, must, not_ in C:
        for q, lang in ((en, 'en'), (idq, 'id')):
            if not q:
                continue
            row = {'entity': name, 'label': name + (' · Google News EN' if lang == 'en' else ' · Google News ID'), 'url': gnews(q, lang), 'sourceType': 'discovery', 'format': 'rss', 'group': group, 'language': lang, 'must': must}
            if not_:
                row['not'] = not_
            items.append(row)
    companies = [{'name': c[0], 'group': c[1], 'must': c[4], 'not': c[5], 'media': media_pat(c)} for c in C]
    # The evidence registry is also the canonical extension of the news universe.
    # Rebuilding sources must not silently drop researched banks or asset providers.
    registry_path=ROOT/'tower/data/ecosystem.json'
    registry_hash=None
    if registry_path.exists():
        registry=json.loads(registry_path.read_text())
        registry_hash=__import__('hashlib').sha256(json.dumps(registry.get('companies',[]),sort_keys=True).encode()).hexdigest()[:16]
        all_names={n.lower() for c in registry['companies'] for n in [c['name'],*c.get('aliases',[])]}
        for c in registry['companies']:
            # Derived aliases: headlines rarely use legal suffixes, parentheticals or a trailing country
            # ("CIMB Niaga Indonesia" is reported as "CIMB Niaga"). A country suffix is only dropped when the
            # shorter name is not another organisation in the registry.
            derived=[]
            base=re.sub(r'\s*\([^)]*\)','',c['name']).strip()
            base=re.sub(r'^(PT\.?\s+)|\s+(Tbk\.?|Limited|Ltd\.?|Pte\.?|Inc\.?|Berhad|Bhd\.?|PLC|LLC)$','',base,flags=re.I).strip()
            if base and base.lower()!=c['name'].lower():derived.append(base)
            short=re.sub(r'\s+(Indonesia|Malaysia|Singapore|Thailand|Philippines|Vietnam)$','',base,flags=re.I).strip()
            if short and short.lower()!=base.lower() and len(short.split())>=2 and short.lower() not in all_names and short.lower() not in {'bank negara','bank central','bank islam'}:derived.append(short)
            c=dict(c,aliases=[*c.get('aliases',[]),*[d for d in derived if d.lower() not in {x.lower() for x in c.get('aliases',[])}]])
            # Leadership coverage: appointments and departures only (not executive commentary). Reuse the
            # company's curated news pattern and homonym exclusions when it already has one.
            ex=next((x for x in companies if x['name'] in [c['name'],*c.get('aliases',[])]),None)
            company_pat=ex['must'] if ex and ex.get('must') else '|'.join(re.escape(n) for n in [c['name']]+[n for n in c.get('aliases',[]) if len(n)>=4])
            moves=r'appoint|names?\b.{0,40}\b(ceo|chief|president|head|director|chair)|new (ceo|chief|president|head|chair)|resign|steps? down|step down|joins? as|hires?\b|promoted|promotes|successor|succeed|depart|to lead|mengangkat|menunjuk|direktur utama baru|mundur|reshuffle'
            lead={'entity':c['name'],'label':c['name']+' · leadership','url':gnews('"'+(c.get('newsQuery') or (derived[-1] if derived else c['name']))+'" (appoints OR appointed OR "new CEO" OR resigns OR "steps down" OR hires OR names)', 'en'),'sourceType':'discovery','format':'rss','group':'Regional & global payments' if c['category']=='Banks' else 'Stablecoins & digital assets','language':'en','must':'(?=.*('+company_pat+r'))(?=.*('+moves+'))'+(r'(?=.*('+FIN_CONTEXT+'))' if c['name'] in AMBIGUOUS else ''),'purpose':'leadership'}
            if ex and ex.get('not'):lead['not']=ex['not']
            items.append(lead)
            names=[c['name'],*c.get('aliases',[])]
            existing=next((x for x in companies if x['name'] in names),None)
            if existing:
                existing.update(entityId=c['id'],familyId=c.get('familyId'),entityLevel=c.get('entityLevel'))
                continue
            if not c.get('sourceIds'):continue
            group='Regional & global payments' if c['category']=='Banks' or c['id']=='lightnet' else 'Stablecoins & digital assets'
            # Broad brand mentions remain at group scope. A subsidiary must be named.
            exact=[c['name']]+[n for n in c.get('aliases',[]) if len(n)>=4]
            must='|'.join(re.escape(n) for n in exact)
            exclusion=None
            if c['id']=='maybank-group':exclusion=r'maybank indonesia|maybank singapore limited|maybank singapore branch'
            row={'name':c['name'],'group':group,'must':must,'media':must,'not':exclusion,'entityId':c['id'],'familyId':c.get('familyId'),'entityLevel':c.get('entityLevel')}
            companies.append(row)
            focus='(stablecoin OR tokenization OR tokenisation OR "cross border" OR payments OR treasury OR blockchain OR custody OR "digital assets" OR securities)'
            query='"'+(c.get('newsQuery') or (derived[-1] if derived else c['name']))+'" '+focus
            for lang in (['en','id'] if c.get('country')=='Indonesia' else ['en']):
                feed={'entity':c['name'],'label':c['name']+' · ecosystem '+lang.upper(),'url':gnews(query,lang),'sourceType':'discovery','format':'rss','group':group,'language':lang,'must':must}
                if exclusion:feed['not']=exclusion
                items.append(feed)
            # Primary-site discovery complements media without claiming article review.
            if c.get('website'):
                host=urllib.parse.urlparse(c['website']).hostname
                if host and not host.endswith(('google.com','googleusercontent.com')):
                    items.append({'entity':c['name'],'label':c['name']+' · official-site discovery','url':gnews('site:'+host+' '+query),'sourceType':'discovery','format':'rss','group':group,'language':'en','must':must,**({'not':exclusion} if exclusion else {})})
    out = {'updatedAt': __import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat(), 'registryHash': registry_hash, 'companies': companies, 'items': items,
           'method': 'Watchlist of ' + str(len(companies)) + ' organisations and topics. News discovery supplements public company feeds with English, Bahasa Indonesia and official-site searches. Legal entities, groups and networks remain distinct. Generic group news does not establish subsidiary activity. A headline is kept only when it passes the named-entity and homonym filters; discovery is not primary-source fact validation.'}
    DEST.write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
    print(len(companies), 'companies;', len(items), 'feeds (', sum(x['sourceType'] == 'discovery' for x in items), 'discovery,', sum(x['sourceType'] == 'media' for x in items), 'media,', sum(x['sourceType'] in ('official', 'governance') for x in items), 'official/governance )')


if __name__ == '__main__':
    main()
