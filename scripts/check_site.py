#!/usr/bin/env python3
"""Read-only acceptance for the current public snapshot, in preview or active mode.

The checker never renders a candidate, reads the private ledger, or confirms a
remote deployment. Undated active records are allowed in the validated build-only
projection, but must not claim a confirmed publication. Optional owner-upload
hash checks do not make GitHub runners depend on a Manus upload directory.
"""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
from datetime import datetime, timezone
import xml.etree.ElementTree as ET
import argparse
import hashlib
import json
import re

ROOT = Path(__file__).resolve().parents[1]
TOKEN = 'UB6TYAeo6hsKeLQulmCe3B8-j4nvPDBTcK0HWeY-PWA'
DOMAIN = 'https://kakobuyspreadsheetwithqc.com'
ANALYTICS_ID = '3SJGIsrQ8XuZ7lNu'
ANALYTICS_INIT = 'LA.init({id:"' + ANALYTICS_ID + '",ck:"' + ANALYTICS_ID + '"})'
SOURCE_HASH = '6f2f4979f2230872adcde3b6d33dc0db3dbc08d8fcbc2b9d09e9c1f9eb21af5b'
QC_HASH = '1d2d4fe23152f8112e9891171dffc2ff7847e912ba26404e23331f9f02e0a75c'
EDITORIAL = {'/', '/spreadsheet-guide', '/qc-photo-guide', '/arrival-checks', '/guide', '/about', '/privacy-policy'}
INTERNAL = {'README', 'requirements', 'architecture', 'plan', 'TODO'}
PRIVATE_FILES = {'catalogue-source.json', 'qc-source.json', 'catalogue-release-state.json', 'catalogue-pending-release.json', 'catalogue-finalization-recovery.json', 'catalogue-automation.json', 'catalogue-route-manifest.json'}


class Document(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tags = []
        self.h1s = 0
        self.titles = []
        self.in_title = False
        self.in_body = False
        self.hidden = 0
        self.body = []
        self.times = []
        self.update_records = []
        self.record = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        self.tags.append((tag, attrs))
        self.h1s += tag == 'h1'
        if tag == 'title': self.in_title = True
        if tag == 'body': self.in_body = True
        if tag in {'script', 'style'}: self.hidden += 1
        if tag == 'article' and 'update-record' in attrs.get('class', '').split():
            self.record = {'item': None, 'dates': []}
            self.update_records.append(self.record)
        if tag == 'a' and self.record is not None:
            path = urlsplit(attrs.get('href', '')).path
            if path.startswith('/items/'): self.record['item'] = path.split('/')[-1]
        if tag == 'time':
            self.times.append(attrs.get('datetime', ''))
            if self.record is not None: self.record['dates'].append(attrs.get('datetime', ''))

    def handle_endtag(self, tag):
        if tag == 'title': self.in_title = False
        if tag == 'body': self.in_body = False
        if tag in {'script', 'style'}: self.hidden = max(0, self.hidden - 1)
        if tag == 'article': self.record = None

    def handle_data(self, data):
        if self.in_title: self.titles.append(data)
        if self.in_body and not self.hidden: self.body.append(data)

    def meta(self, key, value):
        return [attrs for tag, attrs in self.tags if tag == 'meta' and attrs.get(key) == value]

    @property
    def visible_text(self):
        return ' '.join(' '.join(self.body).split())


def instant(value):
    """Strict ISO instant with timezone: no null, rolled dates or local dates."""
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})', value):
        raise AssertionError(f'Invalid publication timestamp: {value!r}')
    try:
        parsed = datetime.fromisoformat(value.replace('Z', '+00:00'))
    except ValueError as exc:
        raise AssertionError(f'Invalid publication timestamp: {value!r}') from exc
    return parsed.astimezone(timezone.utc)


def image_urls(card):
    def source(value):
        return value if isinstance(value, str) else next((value.get(key) for key in ('url', 'src', 'image') if isinstance(value.get(key), str)), '') if isinstance(value, dict) else ''
    return {source(value) for value in [card.get('image'), *(card.get('gallery') or [])]} - {''}


def check_site(root=ROOT, now=None):
    root = Path(root)
    dist = root / '.vitepress/dist'
    data = root / '.vitepress/theme/data'
    snapshot = json.loads((data / 'catalogue-snapshot.json').read_text())
    source = json.loads((data / 'catalogue-source.json').read_text())
    qc_source = json.loads((data / 'qc-source.json').read_text())
    manifest = json.loads((root / 'public/manus-routes.json').read_text())
    checks = 0
    now = now or datetime.now(timezone.utc)

    def check(condition, message):
        nonlocal checks
        if not condition: raise AssertionError(message)
        checks += 1

    products, cards, release = snapshot['products'], snapshot['cards'], snapshot['release']
    preview = release['mode'] == 'preview'
    check(release['mode'] in {'preview', 'active'}, 'Unknown snapshot release mode')
    check(release['timezone'] == 'Asia/Shanghai' and release['dailyLimit'] == 2, 'Release timezone or daily limit changed')
    check(len(products) == release['parentCount'], 'Parent counts differ')
    check(len(cards) == release['styleCount'], 'Style counts differ')
    visible_ids = {str(item['weidianId']) for item in products}
    parent_ids = {p['productId'] for p in products}
    check(len(visible_ids) == len(parent_ids) == len(products), 'Duplicate parent identity')
    check(len({card['cardId'] for card in cards}) == len(cards), 'Duplicate style IDs')
    check({card['productId'] for card in cards} == parent_ids, 'Style-parent coverage differs')
    check(source['meta']['sourceSha256'] == snapshot['meta']['sourceSha256'] == SOURCE_HASH, 'Owner JSON provenance changed')
    check(qc_source['provenance']['sha256'] == QC_HASH, 'Owner workbook provenance changed')
    check(len(source['products']) == 267 and len(source['cards']) == 6798, 'Immutable source counts changed')
    check(len({p['category']['l2'] for p in source['products']}) == 12, 'Immutable source groups changed')
    original_parents = {p['productId']: p for p in source['products']}
    original_cards = {c['cardId']: c for c in source['cards']}
    qc_records = {r['productId']: r for r in qc_source['records']}
    check(len(qc_records) == len(qc_source['records']), 'Duplicate QC parent identity')
    blocked_qc = {url for record in qc_source['records'] if record.get('sourceAudit') in {'MISMATCH', 'DEAD'} for url in record.get('images', [])}
    allowed_dates = set()
    dated_parents = {}
    confirmed_ids = set()
    confirmed_events = []
    projected_ids = set()
    latest_confirmed = None
    for product in products:
        original = original_parents.get(product['productId'])
        check(original is not None, 'Unknown visible source parent')
        for key, value in original.items():
            if key not in {'originalPrimaryUrl', 'legacyProductId', 'qc', 'firstPublishedAt', 'updatedAt'}:
                check(product.get(key) == value, f'Immutable parent {product["productId"]} field changed: {key}')
        check('originalPrimaryUrl' not in product and 'legacyProductId' not in product, 'Private source identity exposed')
        siblings = [card for card in cards if card['productId'] == product['productId']]
        expected_siblings = {c['cardId'] for c in source['cards'] if c['productId'] == product['productId']}
        check({c['cardId'] for c in siblings} == expected_siblings and len(siblings) == product['styleCount'], 'Sibling styles were omitted or changed')
        for card in siblings:
            original_card = original_cards.get(card['cardId'])
            check(original_card is not None, 'Unknown source style')
            for key, value in original_card.items():
                if key not in {'sourceCardId', 'qc'}:
                    check(card.get(key) == value, f'Immutable style {card["cardId"]} field changed: {key}')
            check(card.get('qc') is None and 'sourceCardId' not in card, 'Style-specific or private QC identity exposed')
            check(card['targetUrl'] == product['primaryUrl'], 'Sibling exit URL differs')
        record = qc_records.get(product['productId'])
        if record:
            check(record['weidianId'] == product['weidianId'] and record['sourceUrl'] == original['sourceUrl'] and record['originalPrimaryUrl'] == original['originalPrimaryUrl'], 'QC provenance does not exactly match parent')
        audit = record.get('sourceAudit') if record else None
        withheld = {'MISMATCH': 'withheld-mismatch', 'DEAD': 'withheld-dead'}.get(audit)
        images = [] if withheld else list(dict.fromkeys(url for url in (record.get('images', []) if record else []) if url not in blocked_qc))
        expected_qc = {'status': withheld or ('supplied' if images else 'missing'), 'images': images, 'scope': 'parent', 'sourceAudit': audit, 'sourceRow': record.get('sourceRow') if record else None}
        check(product.get('qc') == expected_qc, f'Exact parent QC differs for {product["productId"]}')
        first, updated = product.get('firstPublishedAt'), product.get('updatedAt')
        if preview:
            check(first is None and updated is None, 'Preview must not claim publication dates')
        elif first is None:
            check(updated is None, 'Undated active candidate cannot claim an update date')
        else:
            first_time, updated_time = instant(first), instant(updated)
            check(first_time <= updated_time <= now, 'Publication dates are future-dated or out of order')
            dated_parents[product['productId']] = first
    events = release.get('events', [])
    if preview:
        check(not events and release.get('latestPublishedAt') is None, 'Preview must not claim release history')
    else:
        event_ids = []
        previous = None
        local_days = set()
        from zoneinfo import ZoneInfo
        for index, event in enumerate(events):
            timestamp = instant(event['publishedAt'])
            check(timestamp <= now and (previous is None or timestamp >= previous), 'Release events must be real chronological dates')
            previous = timestamp
            day = timestamp.astimezone(ZoneInfo('Asia/Shanghai')).date()
            check(day not in local_days, 'Multiple publication batches on one Asia/Shanghai day')
            local_days.add(day)
            ids = event['productIds']
            check(bool(ids) and len(ids) == len(set(ids)), 'Release event has duplicate/empty parents')
            check(event['type'] == ('initial' if index == 0 else 'release'), 'Unexpected release event type')
            check(len(ids) == 24 if index == 0 else len(ids) <= 2, 'Initial or daily release limit differs')
            check(all(dated_parents.get(pid) == event['publishedAt'] for pid in ids), 'Release event dates differ from visible parents')
            if event.get('deployedAt') is not None or event.get('deploymentUrl') is not None:
                check(event.get('deployedAt') == event['publishedAt'], 'Publication must use confirmed deployment completion time')
                check(bool(re.fullmatch(r'https://[a-f0-9]{8}\.kakobuyspreadsheetwithqc\.pages\.dev/?', event.get('deploymentUrl', ''))), 'Release provenance must name the immutable exact-project deployment')
                check(not projected_ids, 'A confirmed event cannot follow an unconfirmed projection')
                confirmed_ids.update(ids)
                confirmed_events.append(event)
            else:
                check(index == len(events) - 1 and not projected_ids, 'Only the last exact candidate event may be projected without confirmation')
                projected_ids.update(ids)
            event_ids.extend(ids)
        check(len(event_ids) == len(set(event_ids)) and set(event_ids) == set(dated_parents), 'Confirmed publication events do not cover dated parents exactly once')
        latest = release.get('latestPublishedAt')
        check(latest == (events[-1]['publishedAt'] if events else None), 'Latest publication differs from real event history')
        if latest:
            check(instant(latest) == max(instant(value) for value in dated_parents.values()), 'Latest publication does not match latest parent publication')
        # The build-only validated nextState may contain a final prepared event.
        # Use only receipt-backed events for all visible dates; never read or
        # import the private candidate to make this distinction.
        dated_parents = {pid: value for pid, value in dated_parents.items() if pid in confirmed_ids}
        latest_confirmed = confirmed_events[-1]['publishedAt'] if confirmed_events else None
        for product in products:
            if product['productId'] in confirmed_ids:
                allowed_dates.update((product['firstPublishedAt'], product['updatedAt']))

    expected = EDITORIAL | {'/catalogue', '/new-arrivals'} | {'/items/' + item for item in visible_ids}
    manifest_paths = [route['path'] for route in manifest['routes']]
    check(len(manifest_paths) == len(set(manifest_paths)) and set(manifest_paths) == expected, 'Manifest routes differ from current snapshot')
    html_paths = {'/' if file.relative_to(dist).as_posix() == 'index.html' else '/' + file.relative_to(dist).as_posix()[:-5] for file in dist.rglob('*.html')}
    check(html_paths - {'/404'} == expected, 'Stale, future, internal or missing static routes')
    texts, docs = [], {}
    destinations = {p['primaryUrl'] for p in products}
    for route in sorted(expected):
        file = dist / ('index.html' if route == '/' else route.lstrip('/') + '.html')
        check(file.is_file(), f'Missing static page: {route}')
        text = file.read_text()
        texts.append(text)
        doc = Document(); doc.feed(text); docs[route] = doc
        check(doc.h1s == 1, f'{route} must have one H1, found {doc.h1s}')
        check(bool(doc.titles), f'{route} missing title')
        canonical = [a.get('href') for t, a in doc.tags if t == 'link' and a.get('rel') == 'canonical']
        check(canonical == [DOMAIN + route], f'{route} canonical mismatch: {canonical}')
        check(len(doc.meta('name', 'description')) == 1, f'{route} missing/duplicate description')
        check([m.get('content') for m in doc.meta('property', 'og:url')] == [DOMAIN + route], f'{route} OG URL mismatch')
        check([m.get('content') for m in doc.meta('property', 'og:title')] == [''.join(doc.titles)], f'{route} OG title mismatch')
        check([m.get('content') for m in doc.meta('name', 'twitter:title')] == [''.join(doc.titles)], f'{route} Twitter title mismatch')
        tokens = doc.meta('name', 'google-site-verification')
        if route == '/':
            check([m.get('content') for m in tokens] == [TOKEN], 'Home Google token differs')
            check(text.index(TOKEN) < text.index('</head>'), 'Google token outside head')
            check('FAQPage' in text, 'Visible FAQ schema missing')
        else:
            check(not tokens, f'Google token unexpectedly duplicated on {route}')
        robots = [m.get('content', '').lower().replace(' ', '') for m in doc.meta('name', 'robots')]
        draft_route = route in {'/catalogue', '/new-arrivals'} or route.startswith('/items/')
        if preview and draft_route:
            check(robots == ['noindex,nofollow'], f'{route} preview robots mismatch')
        else:
            check(not any(set(value.split(',')) & {'noindex', 'nofollow', 'none'} for value in robots), f'{route} must be indexable in {release["mode"]} mode')
        ids = [attrs['id'] for _, attrs in doc.tags if attrs.get('id')]
        check(len(ids) == len(set(ids)), f'{route} duplicate DOM ids')
        head = text.split('</head>', 1)[0]
        analytics = [a for t, a in doc.tags if t == 'script' and a.get('id') == 'LA_COLLECT']
        check(len(analytics) == 1, f'{route} must contain one 51.LA SDK')
        check(analytics[0].get('src') == '//sdk.51.la/js-sdk-pro.min.js' and analytics[0].get('charset') == 'UTF-8', f'{route} 51.LA SDK differs')
        check(text.count(ANALYTICS_INIT) == 1 and ANALYTICS_INIT in head, f'{route} missing/duplicate/wrong analytics init')
        check('LA_COLLECT' in head and head.index('LA_COLLECT') < head.index(ANALYTICS_INIT), f'{route} SDK must precede init within head')
        check('__kakobuy51laInitialized' in head and 'addEventListener("load"' in head and 'typeof LA' in head, f'{route} missing blocked/delayed SDK handling or initialization deduplication')
        for value in doc.times:
            check(not preview and value in allowed_dates and instant(value) <= now, f'{route} invented or preview publication date: {value}')
        if route in {'/', '/catalogue', '/new-arrivals'}:
            stale_copy = ['Browse the full preview', 'preview selection', 'See the prepared preview records', 'All preview records', 'products in this preview']
            if not preview:
                check(not any(phrase in doc.visible_text for phrase in stale_copy), f'{route} active UI still claims preview')
                if route != '/':
                    check('preview' not in ''.join(doc.titles).lower() and all('preview' not in meta.get('content', '').lower() for meta in doc.meta('name', 'description')), f'{route} active metadata still claims preview')
                    check('product catalogue preview' not in doc.visible_text.lower(), f'{route} active section still claims preview')
            elif route != '/':
                check('Prepared for preview' in doc.visible_text, f'{route} missing honest preview label')
        for tag, attrs in doc.tags:
            if tag == 'img':
                check(bool(attrs.get('alt')), f'{route} empty meaningful image alt')
                src = attrs.get('src', '')
                if src.startswith('/') and not src.startswith('//'):
                    path = dist / unquote(urlsplit(src).path).lstrip('/')
                    check(path.is_relative_to(dist) and '..' not in path.parts and path.is_file(), f'{route} missing/unsafe image')
                if '/qc_image/' in src:
                    allowed = {url for p in products for url in p['qc']['images']}
                    if route.startswith('/items/'):
                        allowed = set(next(p for p in products if str(p['weidianId']) == route.split('/')[-1])['qc']['images'])
                    check(src in allowed, f'{route} altered, unrelated or withheld QC image')
            if tag == 'a':
                href = attrs.get('href', '')
                check('productsite-8wf.pages.dev' not in href, f'{route} still redirects discovery to ProductSite')
                host = urlsplit(href).hostname or ''
                if host == 'kakobuy.com' or host.endswith('.kakobuy.com'):
                    check(attrs.get('target') == '_blank', f'{route} Kako link not new-tab')
                    check(set(attrs.get('rel', '').split()) == {'nofollow', 'sponsored', 'noopener', 'noreferrer'}, f'{route} Kako rel mismatch')
                    check(href in destinations, f'{route} handmade Kako destination')
                if href.startswith('https://discord.gg/'):
                    check(href == 'https://discord.gg/jtc399kUQV' and attrs.get('target') == '_blank', f'{route} Discord changed')
        if route.startswith('/items/'):
            item = next(p for p in products if str(p['weidianId']) == route.split('/')[-1])
            check(item['name'] in doc.visible_text, f'{route} missing SSR product content')
            check(item['primaryUrl'].replace('&', '&amp;') in text, f'{route} missing exact Kako destination')
            check(set(item['qc']['images']) <= {a.get('src') for t, a in doc.tags if t == 'img'}, f'{route} missing original QC gallery')
            if not preview:
                if item['productId'] in confirmed_ids:
                    check(item['firstPublishedAt'] in doc.times, f'{route} missing actual publication date')
                else:
                    check('Awaiting publication confirmation' in doc.visible_text and not doc.times, f'{route} undated candidate claims publication')
    for route, doc in docs.items():
        for tag, attrs in doc.tags:
            href = attrs.get('href', '')
            if tag != 'a' or not href: continue
            parsed = urlsplit(href)
            if parsed.scheme or parsed.netloc:
                if not href.startswith(DOMAIN + '/'): continue
            target = unquote(parsed.path) or route
            if not target.startswith('/'): continue
            check(target in expected, f'{route} broken/future internal path {href}')
            if parsed.fragment:
                check(unquote(parsed.fragment) in [a.get('id') for _, a in docs[target].tags], f'{route} broken internal anchor {href}')
    for route in {'/', '/new-arrivals'}:
        ordered = list(products)
        if not preview:
            ordered.sort(key=lambda p: instant(p.get('updatedAt') or p['firstPublishedAt']) if p['productId'] in confirmed_ids else datetime.min.replace(tzinfo=timezone.utc), reverse=True)
        if route == '/': ordered = ordered[:3]
        entries = docs[route].update_records
        check([entry['item'] for entry in entries] == [str(p['weidianId']) for p in ordered], f'{route} shelf must show each latest real parent once, not synthetic daily history')
        for entry, product in zip(entries, ordered):
            stamp = product.get('updatedAt') or product.get('firstPublishedAt')
            check(entry['dates'] == ([] if preview or product['productId'] not in confirmed_ids else [stamp]), f'{route} shelf publication date differs from actual record')
    if not preview and latest_confirmed:
        for route in {'/', '/catalogue', '/about'}:
            check(latest_confirmed in docs[route].times, f'{route} missing latest real publication date')
    check('51.LA' in docs['/privacy-policy'].visible_text and 'block' in docs['/privacy-policy'].visible_text.lower(), 'Privacy must disclose third-party analytics and content blocking')
    headers = (root / 'public/_headers').read_text()
    script_src = next(d for d in headers.split(';') if d.strip().startswith('script-src ')).split()
    connect_src = next(d for d in headers.split(';') if d.strip().startswith('connect-src ')).split()
    check('https://sdk.51.la' in script_src, 'CSP script-src must allow sdk.51.la or the SDK is blocked in production')
    check({'https://sdk.51.la', 'https://collect-v6.51.la'} <= set(connect_src), 'CSP connect-src must allow 51.LA collect endpoints')

    sitemap = ET.fromstring((dist / 'sitemap.xml').read_text())
    locations = [node.text for node in sitemap.iter() if node.tag.split('}')[-1] == 'loc']
    sitemap_expected = {DOMAIN + route for route in (EDITORIAL if preview else expected)}
    check(len(locations) == len(set(locations)) and set(locations) == sitemap_expected, 'Sitemap must contain exactly current indexable routes for this mode')
    public_files = list(dist.rglob('*'))
    check(not any(file.is_file() and (file.name in PRIVATE_FILES or (file.parent == dist and file.stem in INTERNAL)) for file in public_files), 'Private source, pending candidate or internal document publicly served')
    all_public = '\n'.join(file.read_text(errors='ignore') for file in public_files if file.is_file() and file.suffix in {'.html', '.js', '.mjs', '.json', '.css', '.map', '.xml'})
    listing_urls = set().union(*(image_urls(card) for card in cards)) if cards else set()
    visible_qc = {url for p in products for url in p['qc']['images']}
    for product in source['products']:
        if str(product['weidianId']) not in visible_ids:
            values = [product['primaryUrl'], f'/items/{product["weidianId"]}', product['productId']]
            check(not any(value in all_public or value.replace('&', '&amp;') in all_public for value in values), 'Future destination or parent identity in public bundle')
    for card in source['cards']:
        if card['productId'] not in parent_ids:
            check(card['cardId'] not in all_public, 'Future style identity in public bundle')
            for url in image_urls(card) - listing_urls:
                check(url not in all_public and url.replace('&', '&amp;') not in all_public, 'Future listing image in public bundle')
    for url in {url for record in qc_source['records'] for url in record.get('images', [])} - visible_qc:
        check(url not in all_public and url.replace('&', '&amp;') not in all_public, 'Future, shared-bad or withheld QC image in public bundle')
    cache_file = data / 'listing-image-cache.json'
    if cache_file.is_file():
        cache = json.loads(cache_file.read_text())
        check(set(cache.get('images', {})) <= listing_urls, 'Future original listing image in cache')
        cached_paths = set()
        for original, record in cache.get('images', {}).items():
            path = record.get('path', '')
            check(bool(re.fullmatch(r'/images/items/listing/[a-f0-9]{24}\.webp', path)), 'Invalid original listing cache path')
            check(record.get('kind') == 'listing' and bool(re.fullmatch(r'[a-f0-9]{64}', record.get('sourceSha256', ''))), 'Listing cache must preserve original-source provenance')
            check((dist / path.lstrip('/')).is_file(), 'Current cached listing image missing from build')
            cached_paths.add(path)
        actual_paths = {'/' + file.relative_to(dist).as_posix() for file in (dist / 'images/items/listing').rglob('*') if file.is_file()}
        check(actual_paths == cached_paths, 'Stale or future listing assets publicly served')
    check('3SJCXa7aGEzP6NlZ' not in all_public, 'Shoe tracker ID must not be copied')
    check(set(re.findall(r'LA\.init\(\{id:"(.*?)"', all_public)) == {ANALYTICS_ID}, 'Unexpected 51.LA tracking ID')
    check(set(re.findall(r'LA\.init\(\{id:"[^"]+",ck:"(.*?)"', all_public)) == {ANALYTICS_ID}, 'Unexpected 51.LA tracking ck')
    for name, expected_hash in [('pasted_file_2tFX6O_style_cards.json', SOURCE_HASH), ('pasted_file_20wQe2_qc_products.xlsx', QC_HASH)]:
        original = Path('/home/ubuntu/upload') / name
        if original.is_file():
            check(hashlib.sha256(original.read_bytes()).hexdigest() == expected_hash, 'Owner attachment changed: ' + name)
    return {'checks': checks, 'routes': len(expected), 'parents': len(products), 'styles': len(cards), 'mode': release['mode'], 'datedParents': len(dated_parents), 'projectedParents': len(projected_ids), 'status': 'passed'}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT, help='Read-only build root; defaults to this repository. Useful for isolated /tmp regression fixtures.')
    args = parser.parse_args()
    print(json.dumps(check_site(args.root), indent=2))


if __name__ == '__main__':
    main()
