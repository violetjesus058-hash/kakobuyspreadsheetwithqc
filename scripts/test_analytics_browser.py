#!/usr/bin/env python3
"""Verify the real VitePress head lifecycle; isolate only the external analytics SDK."""
import json
import re
import time
from playwright.sync_api import sync_playwright

BASE = 'http://127.0.0.1:3000'
EXPECTED = {'id': '3SJGIsrQ8XuZ7lNu', 'ck': '3SJGIsrQ8XuZ7lNu'}
SDK = re.compile(r'^https?://(?:[^/]+\.)?51\.la/')
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-http2'])
    context = browser.new_context()
    def delayed_sdk(route):
        time.sleep(0.4)
        route.fulfill(status=200, content_type='application/javascript', body='window.LA={init:function(options){window.__analyticsTestCalls=(window.__analyticsTestCalls||[]).concat([options]);}};')
    context.route(SDK, delayed_sdk)
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE + '/', wait_until='domcontentloaded')
    page.locator('h1').wait_for()
    page.wait_for_function('(window.__analyticsTestCalls || []).length === 1', timeout=10000)
    assert page.evaluate('window.__analyticsTestCalls') == [EXPECTED]
    assert page.locator('head #LA_COLLECT').count() == 1
    page.locator('#primary-nav a[href="/catalogue"]').click()
    page.locator('.product-file').first.wait_for()
    page.wait_for_timeout(300)
    assert page.evaluate('window.__analyticsTestCalls') == [EXPECTED], 'SPA route must not initialize twice'
    context.close()
    blocked = browser.new_context()
    blocked.route(SDK, lambda route: route.abort())
    page = blocked.new_page()
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE + '/catalogue', wait_until='domcontentloaded')
    page.locator('.product-file').first.wait_for()
    assert page.evaluate('typeof window.LA') == 'undefined'
    assert page.locator('head #LA_COLLECT').count() == 1
    assert not errors, errors
    blocked.close()
    browser.close()
print(json.dumps({'status':'passed','exactIdAndCk':EXPECTED,'delayedSdkInitializes':True,'noDuplicateOnNavigation':True,'blockedSdkSafe':True,'realAnalyticsRequests':0,'runtimeErrors':errors},indent=2))
