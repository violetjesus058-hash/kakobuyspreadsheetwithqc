#!/usr/bin/env python3
"""Read-only static acceptance checks for the KakoBuy preview build."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
import json
import re
import hashlib

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / '.vitepress/dist'
DATA = ROOT / '.vitepress/theme/data'
snapshot = json.loads((DATA / 'catalogue-snapshot.json').read_text())
source = json.loads((DATA / 'catalogue-source.json').read_text())
manifest = json.loads((ROOT / 'public/manus-routes.json').read_text())
TOKEN = 'UB6TYAeo6hsKeLQulmCe3B8-j4nvPDBTcK0HWeY-PWA'
DOMAIN = 'https://kakobuyspreadsheetwithqc.com'
checks = 0
ANALYTICS_ID = '3SJGIsrQ8XuZ7lNu'
ANALYTICS_INIT = 'LA.init({id:"' + ANALYTICS_ID + '",ck:"' + ANALYTICS_ID + '"})'

def check(condition, message):
    global checks
    assert condition, message
    checks += 1

class Document(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []
        self.h1s = 0
        self.titles = []
        self.in_title = False
    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))
        self.h1s += tag == 'h1'
        self.in_title = tag == 'title' or self.in_title
    def handle_endtag(self, tag):
        if tag == 'title': self.in_title = False
    def handle_data(self, data):
        if self.in_title: self.titles.append(data)
    def meta(self, key, value):
        return [attrs for tag, attrs in self.tags if tag == 'meta' and attrs.get(key) == value]

visible_ids = {str(item['weidianId']) for item in snapshot['products']}
check(len(snapshot['products']) == snapshot['release']['parentCount'], 'Parent counts differ')
check(len(snapshot['cards']) == snapshot['release']['styleCount'], 'Style counts differ')
check(snapshot['release']['mode'] == 'preview', 'Actual state must stay preview')
check(len({card['cardId'] for card in snapshot['cards']}) == len(snapshot['cards']), 'Duplicate style IDs')
check({card['productId'] for card in snapshot['cards']} == {p['productId'] for p in snapshot['products']}, 'Style-parent coverage differs')
expected = {'/', '/catalogue', '/new-arrivals', '/spreadsheet-guide', '/qc-photo-guide', '/arrival-checks', '/guide', '/about', '/privacy-policy'} | {'/items/' + item for item in visible_ids}
check({route['path'] for route in manifest['routes']} == expected, 'Manifest routes differ from current snapshot')
texts = []
docs = {}
for route in sorted(expected):
    file = DIST / ('index.html' if route == '/' else route.lstrip('/') + '.html')
    check(file.is_file(), f'Missing static page: {route}')
    text = file.read_text(); texts.append(text)
    doc = Document(); doc.feed(text); docs[route] = doc
    check(doc.h1s == 1, f'{route} must have one H1, found {doc.h1s}')
    check(bool(doc.titles), f'{route} missing title')
    canonical = [a.get('href') for t,a in doc.tags if t == 'link' and a.get('rel') == 'canonical']
    check(canonical == [DOMAIN + route], f'{route} canonical mismatch: {canonical}')
    check(len(doc.meta('name', 'description')) == 1, f'{route} missing/duplicate description')
    check([m['content'] for m in doc.meta('property','og:url')] == [DOMAIN + route], f'{route} OG URL mismatch')
    check([m['content'] for m in doc.meta('property','og:title')] == [''.join(doc.titles)], f'{route} OG title mismatch')
    check([m['content'] for m in doc.meta('name','twitter:title')] == [''.join(doc.titles)], f'{route} Twitter title mismatch')
    tokens = doc.meta('name', 'google-site-verification')
    if route == '/':
        check([m.get('content') for m in tokens] == [TOKEN], 'Home Google token differs')
        check(text.index(TOKEN) < text.index('</head>'), 'Google token outside head')
        check('FAQPage' in text, 'Visible FAQ schema missing')
    else: check(not tokens, f'Google token unexpectedly duplicated on {route}')
    if route in {'/catalogue','/new-arrivals'} or route.startswith('/items/'):
        check([m['content'].replace(' ','') for m in doc.meta('name','robots')] == ['noindex,nofollow'], f'{route} preview robots mismatch')
    ids = [attrs['id'] for _,attrs in doc.tags if attrs.get('id')]
    check(len(ids) == len(set(ids)), f'{route} duplicate DOM ids')
    head = text.split('</head>', 1)[0]
    analytics = [a for t,a in doc.tags if t == 'script' and a.get('id') == 'LA_COLLECT']
    check(len(analytics) == 1, f'{route} must contain one 51.LA SDK')
    check(analytics[0].get('src') == '//sdk.51.la/js-sdk-pro.min.js' and analytics[0].get('charset') == 'UTF-8', f'{route} 51.LA SDK differs')
    check(text.count(ANALYTICS_INIT) == 1 and ANALYTICS_INIT in head, f'{route} missing/duplicate/wrong analytics init')
    check('LA_COLLECT' in head and head.index('LA_COLLECT') < head.index(ANALYTICS_INIT), f'{route} SDK must precede init within head')
    check('__kakobuy51laInitialized' in head and 'addEventListener("load"' in head, f'{route} missing SDK load handling or initialization deduplication')
    for tag, attrs in doc.tags:
        if tag == 'img':
            check(bool(attrs.get('alt')), f'{route} empty meaningful image alt')
            if attrs.get('src','').startswith('/'):
                check((DIST / urlsplit(attrs['src']).path.lstrip('/')).is_file(), f'{route} missing image')
        if tag == 'a':
            href = attrs.get('href', '')
            check('productsite-8wf.pages.dev' not in href, f'{route} still redirects discovery to ProductSite')
            if href.startswith('https://kakobuy.com/'):
                check(attrs.get('target') == '_blank', f'{route} Kako link not new-tab')
                check(set(attrs.get('rel','').split()) == {'nofollow','sponsored','noopener','noreferrer'}, f'{route} Kako rel mismatch')
                check(href in {p['primaryUrl'] for p in snapshot['products']}, f'{route} handmade Kako destination')
            if href.startswith('https://discord.gg/'):
                check(href == 'https://discord.gg/jtc399kUQV' and attrs.get('target') == '_blank', f'{route} Discord changed')
    if route.startswith('/items/'):
        item = next(p for p in snapshot['products'] if str(p['weidianId']) == route.split('/')[-1])
        check(item['name'] in text, f'{route} missing SSR product content')
        check(item['primaryUrl'].replace('&','&amp;') in text, f'{route} missing exact Kako destination')
        for card in [c for c in snapshot['cards'] if c['productId'] == item['productId']]:
            check(card['targetUrl'] == item['primaryUrl'], 'Sibling exit URL differs')
        if item.get('qc', {}).get('status', '').startswith('withheld'):
            check(not item['qc'].get('images'), f'{route} withheld QC URL exposed')

for route, doc in docs.items():
    for tag, attrs in doc.tags:
        href = attrs.get('href','')
        if tag != 'a' or not href or href.startswith(('http:', 'https:', 'mailto:')): continue
        parsed = urlsplit(href)
        target = parsed.path or route
        if not target.startswith('/'): continue
        check(target in expected, f'{route} broken internal path {href}')
        if parsed.fragment:
            check(unquote(parsed.fragment) in [a.get('id') for _,a in docs[target].tags], f'{route} broken internal anchor {href}')

sitemap = (DIST / 'sitemap.xml').read_text()
check(all('/' + name not in sitemap for name in ['README','requirements','architecture','plan','TODO','catalogue','new-arrivals','items/']), 'Internal/draft routes leaked into sitemap')
check(len(re.findall(r'<loc>', sitemap)) == 7, 'Expected seven existing editorial sitemap routes')
all_public = '\n'.join(texts) + '\n'.join(p.read_text(errors='ignore') for p in (DIST/'assets').glob('*.js'))
for product in source['products']:
    if str(product['weidianId']) not in visible_ids:
        check(product['primaryUrl'] not in all_public and product['primaryUrl'].replace('&','&amp;') not in all_public, 'Future destination in public bundle')
check('3SJCXa7aGEzP6NlZ' not in all_public, 'Shoe tracker ID must not be copied')
check(set(re.findall(r'LA\.init\(\{id:"(.*?)"', all_public)) == {ANALYTICS_ID}, 'Unexpected 51.LA tracking ID')
check(not any((DIST / (name + '.html')).exists() for name in ['README','requirements','architecture','plan','TODO']), 'Internal document publicly built')
qc_source = json.loads((DATA / 'qc-source.json').read_text())
check(source['meta']['sourceSha256'] == '6f2f4979f2230872adcde3b6d33dc0db3dbc08d8fcbc2b9d09e9c1f9eb21af5b', 'Owner JSON provenance changed')
check(qc_source['provenance']['sha256'] == '1d2d4fe23152f8112e9891171dffc2ff7847e912ba26404e23331f9f02e0a75c', 'Owner workbook provenance changed')
for name, expected_hash in [('pasted_file_2tFX6O_style_cards.json', source['meta']['sourceSha256']), ('pasted_file_20wQe2_qc_products.xlsx', qc_source['provenance']['sha256'])]:
    original = Path('/home/ubuntu/upload') / name
    if original.is_file():
        check(hashlib.sha256(original.read_bytes()).hexdigest() == expected_hash, 'Owner attachment changed: ' + name)
print(json.dumps({'checks':checks,'routes':len(expected),'parents':len(snapshot['products']),'styles':len(snapshot['cards']),'mode':snapshot['release']['mode'],'status':'passed'}, indent=2))
