#!/usr/bin/env python3
"""Finite, read-only browser checks against the local KakoBuy Manus preview."""
import json
import os
import hashlib
import re
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / '.vitepress/theme/data'
SNAPSHOT = json.loads((DATA/'catalogue-snapshot.json').read_text())
CACHE = json.loads((DATA/'listing-image-cache.json').read_text())['images']
BASE = os.environ.get('KAKOBUY_TEST_ORIGIN', 'http://127.0.0.1:3000').rstrip('/')
LEDGER = DATA/'catalogue-release-state.json'
ledger_before = hashlib.sha256(LEDGER.read_bytes()).hexdigest()
checks = []
errors = []

def require(condition, label):
    assert condition, label
    checks.append(label)

def visit(page, path):
    response = page.goto(BASE + path, wait_until='domcontentloaded', timeout=60000)
    require(response is not None and response.status == 200, 'HTTP ' + path)
    page.locator('h1').wait_for()
    page.wait_for_timeout(350)

product = next(p for p in SNAPSHOT['products'] if p['category']['l2']=='jackets' and p['qc']['status']=='supplied')
siblings = [c for c in SNAPSHOT['cards'] if c['productId']==product['productId']]
style = siblings[1] if len(siblings)>1 else siblings[0]
item_path = '/items/' + str(product['weidianId'])
return_path = '/catalogue?category=jackets&sort=price-asc'
arrival = item_path + '?' + urlencode({'style':style['cardId'],'from':return_path})

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox','--disable-http2'])
    context = browser.new_context(viewport={'width':1440,'height':1000})
    context.route(re.compile(r'^https?://(?:[^/]+\.)?51\.la/'), lambda route:route.abort())
    page = context.new_page(); page.on('pageerror', lambda error: errors.append(str(error)))
    visit(page, '/catalogue')
    require(page.locator('head #LA_COLLECT').count()==1, 'One authorized analytics SDK in head')
    require(page.evaluate('typeof window.LA')=='undefined', 'Analytics requests are blocked during tests without affecting the catalogue')
    require(page.locator('.product-file').count()==24, 'One page contains 24 real style cards')
    require(page.locator('.pagination').count()==1, 'Catalogue is paginated')
    page.wait_for_function("document.querySelector('.listing-well img')?.naturalWidth > 0")
    require((page.locator('.listing-well img').first.get_attribute('src') or '').startswith('/images/items/listing/'), 'Catalogue displays actual cached source image')
    require(page.locator('.listing-well img').first.evaluate('(img)=>img.complete && img.naturalWidth > 0'), 'Listing succeeds in browser rather than fallback')
    page.get_by_role('button',name='Next →',exact=True).click()
    require('page=2' in page.url, 'Pagination updates shareable query')
    page.locator('select[name=category]').select_option('jackets')
    page.locator('select[name=sort]').select_option('price-asc')
    page.get_by_role('button',name=re.compile('Apply refinements')).click()
    require('category=jackets' in page.url and 'sort=price-asc' in page.url and 'page=2' not in page.url, 'Filter/sort reset page and preserve query')
    expected_count = sum(c['category']['l2']=='jackets' for c in SNAPSHOT['cards'])
    require(str(expected_count) in page.locator('.results-summary').inner_text(), 'Category result count reflects real snapshot')
    first_detail = page.locator('.product-file .file-action').first.get_attribute('href') or ''
    require(first_detail.startswith('/items/') and 'from=' in first_detail, 'Cards carry selected style and safe catalogue context')
    page.locator('#primary-nav a[href="/catalogue"]').click()
    page.wait_for_timeout(350)
    require(not urlsplit(page.url).query and page.locator('select[name=category]').input_value()=='', 'Header same-path catalogue navigation clears stale filters')
    require(page.locator('select[name=sort]').input_value()=='source', 'Header same-path navigation resets sort')
    page.locator('input[name=q]').fill('no-such-item-938264')
    page.get_by_role('button',name=re.compile('Apply refinements')).click()
    require(page.locator('.empty-state').is_visible(), 'Empty results have honest reset state')
    page.get_by_role('button',name='Clear refinements',exact=True).click()
    require(page.locator('.product-file').count()==24, 'Reset restores available styles')
    visit(page, arrival)
    require(urlsplit(page.url).path==item_path and not urlsplit(page.url).query, 'Detail arrival shortens URL after reading context')
    require(page.locator('.style-selector select').input_value()==style['cardId'], 'Requested style survives short URL')
    require(page.locator('.detail-breadcrumbs a').nth(1).get_attribute('href')==return_path, 'Exact safe filtered catalogue return is retained')
    require(page.get_by_role('link',name=re.compile('Buy Now on KakoBuy')).get_attribute('href')==product['primaryUrl'], 'Buy exit is exact original KakoBuy URL')
    page.wait_for_function("document.querySelector('.main-image-button img')?.naturalWidth > 0")
    require(page.locator('.main-image-button img').get_attribute('src')==CACHE[style['image']]['path'], 'Selected-style detail listing loads from exact cached original')
    initial_price = page.locator('.detail-price').inner_text()
    initial_style = page.locator('.style-selector select').input_value()
    page.locator('.qc-thumbnails .thumbnail').first.click()
    require(page.locator('.image-kind').inner_text()=='PARENT QC REFERENCE', 'QC thumbnail uses shared large viewer')
    require(page.locator('.main-image-button img').get_attribute('src')==product['qc']['images'][0], 'QC shows original supplied image')
    require(page.locator('.detail-price').inner_text()==initial_price and page.locator('.style-selector select').input_value()==initial_style, 'QC switch does not change style or price')
    page.wait_for_timeout(1200)
    if page.locator('.main-image-button').count():
        page.locator('.main-image-button').click()
        require(page.locator('dialog').evaluate('(el)=>el.open'), 'Main source image enlarges in native dialog')
        page.keyboard.press('Escape')
        require(not page.locator('dialog').evaluate('(el)=>el.open'), 'Escape closes native image dialog')
    else:
        require(page.get_by_role('button',name='Retry this image',exact=True).is_visible(), 'Unavailable remote image offers explicit retry')
    page.locator('.detail-guides a').filter(has_text='Read the QC photos').click()
    require('/qc-photo-guide' in page.url and 'style=' in page.url, 'Product guide link carries style')
    page.locator('.guide-context-banner').wait_for()
    require(page.locator('.guide-context-banner').count()==1, 'Context return is visible near article start')
    page.locator('.guide-context-banner a').click()
    page.locator('.style-selector select').wait_for()
    require(page.locator('.style-selector select').input_value()==style['cardId'], 'Guide returns to same selected style')
    require(page.locator('.detail-breadcrumbs a').nth(1).get_attribute('href')==return_path, 'Guide loop preserves original filtered catalogue')
    page.locator('.detail-guides a').filter(has_text='Read the QC photos').click()
    page.locator('.guide-context-banner').wait_for()
    page.locator('#primary-nav a[href="/qc-photo-guide"]').click()
    page.wait_for_timeout(350)
    require(not urlsplit(page.url).query and page.locator('.guide-context-banner').count()==0, 'Same-path guide navigation clears old product context')
    require(page.locator('.context-return').count()==0, 'Lower guide context also clears on plain navigation')
    page.go_back(wait_until='domcontentloaded'); page.wait_for_timeout(350)
    require(page.locator('.guide-context-banner').count()==1, 'Browser back restores validated guide context')
    page.locator('.guide-context-banner a').click(); page.locator('.style-selector select').wait_for()
    page.reload(wait_until='domcontentloaded'); page.locator('.style-selector select').wait_for(); page.wait_for_timeout(350)
    require(page.locator('.style-selector select').input_value()==style['cardId'], 'Short URL refresh restores validated session style')
    visit(page, item_path+'?'+urlencode({'style':style['cardId'],'from':'https://example.invalid/phishing'}))
    require(page.locator('.detail-breadcrumbs a').nth(1).get_attribute('href')=='/catalogue', 'External return context is rejected')
    for p in SNAPSHOT['products']:
        if p['qc']['status'].startswith('withheld') or p['qc']['status']=='missing':
            visit(page, '/items/'+str(p['weidianId']))
            require(page.locator('.qc-thumbnails .thumbnail').count()==0, 'No fabricated/withheld QC gallery '+str(p['weidianId']))
            require(page.locator('.qc-warning').count()>0, 'QC limitation visibly labelled '+str(p['weidianId']))
    visit(page, '/qc-photo-guide')
    require(page.locator('.recommendation-grid article').count()==3, 'Direct guide entry offers three real available products')
    require(page.locator('.guide-context-banner').count()==0, 'Direct guide does not invent product context')
    for width,height in [(320,812),(390,844),(768,1024),(1440,1000)]:
        page.set_viewport_size({'width':width,'height':height})
        for path in ['/', '/catalogue', item_path, '/new-arrivals', '/qc-photo-guide']:
            visit(page,path)
            overflow = page.evaluate('document.documentElement.scrollWidth > innerWidth + 1')
            require(not overflow, f'No horizontal overflow {width}px {path}')
            require(page.locator('h1').count()==1, f'One visible content H1 {width}px {path}')
        if width<=390:
            visit(page,'/catalogue')
            page.get_by_role('button',name=re.compile('Search & refine')).click()
            require(page.locator('#catalogue-filters').is_visible(), f'Mobile refinements open {width}px')
            page.locator('select[name=category]').select_option('bags')
            page.get_by_role('button',name=re.compile('Apply refinements')).click()
            require('category=bags' in page.url, f'Mobile filter applies {width}px')
            visit(page,'/')
            hero_image = page.locator('.feature-product > img')
            require(hero_image.get_attribute('src')==product['qc']['images'][0], f'Mobile hero begins with supplied original QC {width}px')
            require(hero_image.evaluate('(img)=>img.getBoundingClientRect().top < innerHeight - 90'), f'Real QC photo visible in mobile first screen {width}px')
            page.locator('.hero-photo-tabs button').first.click()
            page.wait_for_function("document.querySelector('.feature-product > img')?.naturalWidth > 0 && document.querySelector('.feature-product > img')?.getAttribute('src').startsWith('/images/items/listing/')")
            require((hero_image.get_attribute('src') or '').startswith('/images/items/listing/'), f'Mobile hero listing selection loads actual source image {width}px')
            page.locator('.hero-photo-tabs button').nth(1).click()
            require(hero_image.get_attribute('src')==product['qc']['images'][0], f'Mobile hero returns to original QC {width}px')
            page.locator('.menu-toggle').click()
            require(page.locator('#primary-nav').is_visible(), f'Mobile navigation opens {width}px')
    # Simulate a failed image without changing any records or the real release ledger.
    page.set_viewport_size({'width':1440,'height':1000})
    failed_url=BASE+CACHE[siblings[0]['image']]['path']
    page.route(re.compile(re.escape(failed_url)+r'$'), lambda route:route.abort())
    visit(page,item_path+'?'+urlencode({'style':siblings[0]['cardId']}))
    page.wait_for_timeout(500)
    require(page.locator('.missing-image').is_visible(), 'Forced source-image failure is honest, not placeholder QC')
    require(page.get_by_role('button',name='Retry this image',exact=True).is_visible(), 'Forced failure includes retry action')
    page.unroute(re.compile(re.escape(failed_url)+r'$'))
    context.close();browser.close()
require(not errors, 'No browser runtime errors: '+str(errors))
require(hashlib.sha256(LEDGER.read_bytes()).hexdigest()==ledger_before, 'Real preview ledger unchanged by browser tests')
print(json.dumps({'status':'passed','checks':len(checks),'screenWidths':[320,390,768,1440],'runtimeErrors':errors,'ledgerUnchanged':True},indent=2))
