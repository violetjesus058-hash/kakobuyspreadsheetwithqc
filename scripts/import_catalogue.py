#!/usr/bin/env python3
"""Build the KakoBuy source and parent-level QC sidecars; never alter originals.

QC joins use exact Weidian ID, source URL and original Oopbuy URL only. Names,
legacy row IDs, style counts and image filename IDs are not identity evidence.
"""
import argparse
from collections import Counter
from copy import deepcopy
import hashlib
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.parse import parse_qs, unquote, urlsplit

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / '.vitepress/theme/data'
SOURCE = Path('/home/ubuntu/upload/pasted_file_2tFX6O_style_cards.json')
WORKBOOK = Path('/home/ubuntu/upload/pasted_file_20wQe2_qc_products.xlsx')
SITE_ID = 'kakobuyspreadsheetwithqc'
SHEET = 'QC Products'
COLUMNS = ('Product ID', 'Weidian Item ID', 'Weidian Source URL', 'Primary Buy URL (Oopbuy)',
           'QC Link 1', 'QC Link 2', 'QC Link 3', 'Extra QC Links', 'QC Count', 'QC Spot-check')
AUDITS = frozenset(('not-checked', 'MATCH', 'LIKELY', 'MISMATCH', 'DEAD'))
IMAGE_HOST = 'pub-6f79687d857b4bdabb0365db0b4dcddf.r2.dev'
BAD_TEXT = re.compile(r'[\s\x00-\x1f\x7f\\]')
BAD_ENCODED = re.compile(r'%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)', re.I)


def checked_url(value, host):
    if not isinstance(value, str) or not value or BAD_TEXT.search(value) or BAD_ENCODED.search(value):
        raise ValueError('Unsafe URL: whitespace, controls or escapes')
    if not value.startswith(f'https://{host}/'):
        raise ValueError(f'Expected exact HTTPS authority {host}, without credentials or ports')
    url = urlsplit(value)
    if url.scheme != 'https' or url.netloc != host or url.fragment or '#' in value:
        raise ValueError('Unsafe URL authority or fragment')
    decoded = unquote(url.path)
    if BAD_TEXT.search(decoded) or any(p in ('.', '..') for p in decoded.split('/')):
        raise ValueError('Unsafe URL path')
    return url


def buying_identity(item_id, source_url, original_url):
    if isinstance(item_id, int) and not isinstance(item_id, bool):
        item_id = str(item_id)
    if not isinstance(item_id, str) or not re.fullmatch(r'[1-9][0-9]*', item_id):
        raise ValueError('Invalid Weidian Item ID')
    source = checked_url(source_url, 'weidian.com')
    if source.path != '/item.html' or parse_qs(source.query, keep_blank_values=True).get('itemID') != [item_id]:
        raise ValueError('Source URL disagrees with Weidian Item ID')
    original = checked_url(original_url, 'oopbuy.com')
    if original.path != f'/product/weidian/{item_id}':
        raise ValueError('Original Oopbuy URL disagrees with Weidian Item ID')
    return item_id


def kako_url(parent, item_id):
    links = [x for x in parent.get('links', []) if x.get('platform') == 'Kakobuy']
    if len(links) != 1:
        raise ValueError(f'{item_id}: expected one original Kakobuy link')
    value = links[0].get('url')
    url = checked_url(value, 'kakobuy.com')
    query = parse_qs(url.query, keep_blank_values=True)
    if url.path != '/item/details' or query.get('affcode') != ['vxxss'] or len(query.get('url', [])) != 1:
        raise ValueError(f'{item_id}: invalid original Kakobuy destination or affcode')
    nested = query['url'][0]
    source = checked_url(nested, 'weidian.com')
    if source.path != '/item.html' or parse_qs(source.query, keep_blank_values=True).get('itemID') != [item_id]:
        raise ValueError(f'{item_id}: Kakobuy nested Weidian ID mismatch')
    if nested != parent['sourceUrl']:
        raise ValueError(f'{item_id}: nested Weidian source URL differs from original source')
    return value  # Exact original string; never reserialize or manufacture an affiliate URL.


def category_group(category):
    l1, l2, l3 = (category.get(k) for k in ('l1', 'l2', 'l3'))
    if l1 == 'Footwear': return 'sneakers'
    if l1 == 'Bags': return 'bags'
    if l1 == 'Electronics': return 'electronics'
    if l2 == 'Sets': return 'sets'
    if l2 == 'Bottoms': return 'pants'
    if l2 == 'Underwear & Socks': return 'basics'
    if l3 in ('Hoodies', 'Zip-Up Hoodies', 'Crewneck Sweatshirts'): return 'hoodies'
    if l3 in ('T-Shirts', 'Polo Shirts', 'Jerseys', 'Vests'): return 'tees'
    if l3 in ('Jackets', 'Down Jackets', 'Down Vests'): return 'jackets'
    if l3 == 'Knit Sweaters': return 'knitwear'
    if l2 == 'Watches' or l3 == 'Watches': return 'watches'
    if l1 == 'Accessories': return 'accessories'
    raise ValueError(f'Unmapped source category: {category!r}')


def normalize_catalogue(source_path):
    raw = json.loads(source_path.read_text(encoding='utf-8'))
    if not isinstance(raw, dict) or not isinstance(raw.get('products'), list) or not isinstance(raw.get('cards'), list):
        raise ValueError('Source requires products and cards arrays')
    if len(raw['products']) != 267 or len(raw['cards']) != 6798:
        raise ValueError('Immutable owner source must contain 267 parents and 6798 styles')
    products, by_legacy, seen_ids = [], {}, set()
    for parent in raw['products']:
        item_id = buying_identity(parent.get('weidianId'), parent.get('sourceUrl'), parent.get('primaryUrl'))
        product_id = f'wd_{item_id}'
        if item_id in seen_ids or parent['id'] in by_legacy:
            raise ValueError('Duplicate source parent identity')
        seen_ids.add(item_id)
        group = category_group(parent['category'])
        normalized = {k: deepcopy(v) for k, v in parent.items() if k not in ('links',)}
        normalized.update(id=product_id, productId=product_id, weidianId=item_id,
                          legacyProductId=parent['id'], sourceCategory=deepcopy(parent['category']),
                          category={**parent['category'], 'l2': group}, primaryPlatform='Kakobuy',
                          primaryUrl=kako_url(parent, item_id), originalPrimaryUrl=parent['primaryUrl'])
        products.append(normalized)
        by_legacy[parent['id']] = normalized
    cards, seen_cards, seen_original = [], set(), set()
    for card in raw['cards']:
        if card['productId'] not in by_legacy or card['cardId'] in seen_original:
            raise ValueError('Unknown card parent or duplicate original card ID')
        seen_original.add(card['cardId'])
        parent = by_legacy[card['productId']]
        if card.get('targetUrl') != parent['originalPrimaryUrl']:
            raise ValueError('Original style target differs from original parent Oopbuy URL')
        if card.get('category') != parent['sourceCategory']:
            raise ValueError('Style source category differs from source parent category')
        # Identity excludes mutable price, position and inventory; array reordering is harmless.
        key = json.dumps([parent['weidianId'], card['cardId'], card.get('styleNo'), card.get('styleName')],
                         ensure_ascii=False, separators=(',', ':'))
        card_id = parent['productId'] + '__style_' + hashlib.sha256(key.encode()).hexdigest()[:20]
        if card_id in seen_cards: raise ValueError('Stable style identity collision')
        seen_cards.add(card_id)
        normalized = deepcopy(card)
        normalized.update(cardId=card_id, sourceCardId=card['cardId'], productId=parent['productId'],
                          sourceCategory=deepcopy(card['category']), category=deepcopy(parent['category']),
                          targetUrl=parent['primaryUrl'], qc=None)
        cards.append(normalized)
    counts = Counter(card['productId'] for card in cards)
    for parent in products:
        if counts[parent['productId']] != parent['styleCount']:
            raise ValueError('Source styleCount does not equal actual sibling styles')
    return {'meta': {'schemaVersion': 1, 'siteId': SITE_ID, 'sourceSha256': hashlib.sha256(source_path.read_bytes()).hexdigest(),
                     'model': 'One card per original source style; all sibling styles share the exact parent KakoBuy link.',
                     'priceNote': raw.get('meta', {}).get('priceNote'),
                     'linkNote': 'Original owner-supplied Kakobuy URL, nested Weidian source and affcode preserved exactly.',
                     'productCount': len(products), 'cardCount': len(cards)},
            'products': products, 'cards': cards,
            'siteConfig': {'siteId': SITE_ID, 'primaryPlatform': 'Kakobuy',
                           'outboundAttributes': {'target': '_blank', 'rel': 'nofollow sponsored noopener noreferrer'},
                           'priceDisclaimer': 'Approximate source item prices, not current quotes. Shipping, fees and taxes are additional.',
                           'qcDisclaimer': 'Parent-level supplied references, not verification or evidence of the selected style, batch or your future order.'}}


def checked_image(value):
    url = checked_url(value, IMAGE_HOST)
    if not url.path.startswith('/qc_image/') or not re.search(r'\.(?:jpe?g|png|webp)$', url.path, re.I):
        raise ValueError('QC images must be original HTTPS R2 /qc_image/ jpg, jpeg, png or webp URLs')
    for key, values in parse_qs(url.query, keep_blank_values=True).items():
        if key.lower() in ('redirect', 'redirect_url', 'redirecturi', 'url', 'target', 'destination') or any(re.search(r'(?:https?:)?//', v, re.I) for v in values):
            raise ValueError('Unsafe QC image redirect URL')
    return value


def image_values(row):
    values = []
    for name in ('QC Link 1', 'QC Link 2', 'QC Link 3'):
        if row[name] not in (None, ''): values.append(checked_image(row[name]))
    extra = row['Extra QC Links']
    if extra not in (None, ''):
        if not isinstance(extra, str): raise ValueError('Extra QC Links must be URL strings')
        values.extend(checked_image(x) for x in re.findall(r'[^\s;,|]+', extra))
    values = list(dict.fromkeys(values))
    if len(values) > 24: raise ValueError('QC images exceed the 24-reference safety bound')
    return values


def import_qc(workbook_path, catalogue):
    products = {p['weidianId']: p for p in catalogue['products']}
    workbook = openpyxl.load_workbook(workbook_path, read_only=True, data_only=True)
    try:
        if SHEET not in workbook.sheetnames: raise ValueError('Missing exact QC Products sheet')
        rows = workbook[SHEET].iter_rows(values_only=True)
        headers = next(rows, ())
        if any(headers.count(name) != 1 for name in COLUMNS): raise ValueError('Missing or duplicate exact QC columns')
        indices = {name: headers.index(name) for name in COLUMNS}
        seen, matched, total = {}, {}, 0
        for row_number, cells in enumerate(rows, 2):
            if all(value in (None, '') for value in cells): continue
            total += 1
            row = {name: cells[index] if index < len(cells) else None for name, index in indices.items()}
            try:
                item_id = buying_identity(row['Weidian Item ID'], row['Weidian Source URL'], row['Primary Buy URL (Oopbuy)'])
                if row['QC Spot-check'] not in AUDITS: raise ValueError('Invalid QC audit label')
                if not isinstance(row['Product ID'], str) or not row['Product ID']: raise ValueError('Missing legacy provenance ID')
                images = image_values(row)
                count = row['QC Count']
                if isinstance(count, bool) or not isinstance(count, (int, float)) or count != len(images):
                    print(f'Warning: QC row {row_number}: count differs from actual unique URLs; using actual URLs', file=sys.stderr)
                record = {'productId': f'wd_{item_id}', 'weidianId': item_id, 'sourceUrl': row['Weidian Source URL'],
                          'originalPrimaryUrl': row['Primary Buy URL (Oopbuy)'], 'images': images,
                          'sourceAudit': row['QC Spot-check'], 'sourceRow': row_number, 'legacyProductId': row['Product ID']}
                comparable = {k: v for k, v in record.items() if k != 'sourceRow'}
                if item_id in seen:
                    if seen[item_id] != comparable: raise ValueError('Conflicting duplicate Weidian QC identity')
                    continue
                seen[item_id] = comparable
                if item_id in products:
                    parent = products[item_id]
                    if parent['sourceUrl'] != record['sourceUrl'] or parent['originalPrimaryUrl'] != record['originalPrimaryUrl']:
                        raise ValueError('QC row does not exactly match original source/Oopbuy URLs')
                    matched[item_id] = record
            except (ValueError, TypeError) as error:
                raise ValueError(f'QC row {row_number}: {error}') from error
        # Missing parents are explicitly allowed. Only exact matches enter the sidecar.
        records = [matched[p['weidianId']] for p in catalogue['products'] if p['weidianId'] in matched]
        return {'schemaVersion': 1, 'siteId': SITE_ID,
                'provenance': {'fileName': workbook_path.name, 'sha256': hashlib.sha256(workbook_path.read_bytes()).hexdigest(), 'sheet': SHEET},
                'counts': {'workbookRows': total, 'matchedParents': len(records), 'missingParents': len(products) - len(records),
                           'auditCounts': dict(Counter(x['sourceAudit'] for x in records)),
                           'originalReferences': sum(len(x['images']) for x in records)}, 'records': records}
    finally:
        workbook.close()


def atomic_write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.is_symlink(): raise ValueError('Output cannot be a symlink')
    content = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n'
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, prefix=f'.{path.name}.', suffix='.tmp', delete=False) as handle:
            temporary = Path(handle.name)
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, path)
    finally:
        if temporary is not None and temporary.exists(): temporary.unlink()


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=SOURCE)
    parser.add_argument('--workbook', type=Path, default=WORKBOOK)
    parser.add_argument('--output-dir', type=Path, default=DATA)
    args = parser.parse_args(argv)
    try:
        # Alternative outputs are isolated under /tmp; no sibling/root project output.
        output_dir = args.output_dir.resolve()
        if output_dir != DATA.resolve() and not output_dir.is_relative_to(Path('/tmp')):
            raise ValueError('Output directory must be this site data directory or isolated /tmp')
        protected = {SOURCE.resolve(), WORKBOOK.resolve(), args.source.resolve(), args.workbook.resolve()}
        for name in ('catalogue-source.json', 'qc-source.json'):
            output = output_dir / name
            if output.resolve() in protected or output.is_symlink(): raise ValueError('Output aliases protected original')
            if output.exists() and any(os.path.samefile(output, p) for p in protected if p.exists()):
                raise ValueError('Output hardlinks protected original')
        catalogue = normalize_catalogue(args.source)
        qc = import_qc(args.workbook, catalogue)
        # Validate both before writing either. Re-runs are byte deterministic.
        atomic_write(output_dir / 'catalogue-source.json', catalogue)
        atomic_write(output_dir / 'qc-source.json', qc)
        print(json.dumps({'parentCount': len(catalogue['products']), 'styleCount': len(catalogue['cards']),
                          'categoryParents': dict(Counter(p['category']['l2'] for p in catalogue['products'])),
                          'categoryStyles': dict(Counter(c['category']['l2'] for c in catalogue['cards'])),
                          'qc': qc['counts'], 'sourceSha256': catalogue['meta']['sourceSha256']}))
        return 0
    except Exception as error:
        print(json.dumps({'error': str(error)}), file=sys.stderr)
        return 1


if __name__ == '__main__':
    sys.exit(main())
