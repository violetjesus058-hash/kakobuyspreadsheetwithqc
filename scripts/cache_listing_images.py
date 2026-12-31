#!/usr/bin/env python3
"""Materialize exact visible/pending source listing images; never fetch or alter QC."""
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlsplit
from concurrent.futures import ThreadPoolExecutor, as_completed
from io import BytesIO
import argparse
import hashlib
import json
import os
import sys
import time
import uuid

try:
    from PIL import Image, ImageOps
except ImportError:
    print(json.dumps({'error': 'Pillow is required. Install with python3 -m pip install Pillow before running the listing materializer.'}), file=sys.stderr)
    sys.exit(1)

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / '.vitepress/theme/data'
DEST = ROOT / 'public/images/items/listing'
INDEX = DATA / 'listing-image-cache.json'
# Both are exact original listing hosts in the supplied catalogue, not QC hosts.
SOURCE_HOSTS = {'si.geilicdn.com', 'd1loi7eremk1cu.cloudfront.net'}


def safe_file(file):
    if file.is_symlink() or file.resolve() != file.absolute():
        raise ValueError(f'Cache path cannot use symlink/ancestor aliases: {file}')
    if file.exists() and (not file.is_file() or file.stat().st_nlink != 1):
        raise ValueError(f'Cache path cannot be a hardlink or non-file: {file}')


def atomic_json(value):
    safe_file(INDEX)
    INDEX.parent.mkdir(parents=True, exist_ok=True)
    temporary = INDEX.with_name(INDEX.name + '.tmp-' + uuid.uuid4().hex)
    try:
        with temporary.open('x') as output:
            json.dump(value, output, indent=2)
            output.write('\n')
            output.flush()
            os.fsync(output.fileno())
        temporary.replace(INDEX)
    finally:
        temporary.unlink(missing_ok=True)


def cache_path(url):
    name = hashlib.sha256(url.encode()).hexdigest()[:24] + '.webp'
    return DEST / name, '/images/items/listing/' + name


def source_allowed(url):
    parsed = urlsplit(url)
    return parsed.scheme == 'https' and parsed.netloc in SOURCE_HOSTS and not parsed.username and not parsed.password and not parsed.fragment and not any(c.isspace() for c in url)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check-only', action='store_true', help='Verify every visible source image is already cached; no network or writes.')
    args = parser.parse_args()
    snapshot_file = DATA / 'catalogue-snapshot.json'
    safe_file(snapshot_file)
    safe_file(INDEX)
    if DEST.resolve() != DEST.absolute():
        raise ValueError('Listing cache directory cannot use symlink/ancestor aliases')
    snapshot = json.loads(snapshot_file.read_text())
    urls = set()
    failures = []
    for card in snapshot['cards']:
        for value in [card.get('image'), *(card.get('gallery') or [])]:
            url = value if isinstance(value, str) else value.get('url') if isinstance(value, dict) else None
            if not url:
                continue
            if not source_allowed(url):
                failures.append({'url': url, 'error': 'Visible listing source is not an allowed exact original HTTPS host'})
            else:
                urls.add(url)
    existing = json.loads(INDEX.read_text()) if INDEX.exists() else {'version': 1, 'images': {}}
    if existing.get('version') != 1 or not isinstance(existing.get('images'), dict):
        raise ValueError('Invalid listing cache index')
    images = {}
    for url in sorted(urls):
        info = existing['images'].get(url)
        file, public_path = cache_path(url)
        safe_file(file)
        if isinstance(info, dict) and info.get('path') == public_path and file.is_file():
            try:
                with Image.open(file) as cached:
                    cached.verify()
                images[url] = info  # Keep old visible entries byte-for-byte; never recode them.
            except Exception:
                pass  # An invalid/missing cached image must be refetched or fail check-only.
    print(f"Visible {snapshot.get('release', {}).get('mode', 'catalogue')}: {len(urls)} exact listing/gallery URLs; {len(images)} already cached.", file=sys.stderr, flush=True)

    def fetch(url):
        file, public_path = cache_path(url)
        last = None
        for attempt in range(2):
            temporary = file.with_name(file.name + '.tmp-' + uuid.uuid4().hex)
            try:
                headers = {'User-Agent': 'Mozilla/5.0', 'Referer': 'https://weidian.com/'}
                with urlopen(Request(url, headers=headers), timeout=25) as response:
                    if not source_allowed(response.geturl()):
                        raise ValueError('Source redirected outside original listing hosts')
                    if not response.headers.get('Content-Type', '').startswith('image/'):
                        raise ValueError('Source is not an image')
                    content = response.read(16000001)
                    if len(content) > 16000000:
                        raise ValueError('Source image exceeds safe size')
                with Image.open(BytesIO(content)) as original:
                    original.load()
                    size = list(original.size)
                    image = ImageOps.exif_transpose(original)
                    image.thumbnail((960, 960), Image.Resampling.LANCZOS)
                    image = image.convert('RGBA' if image.mode in ['RGBA', 'LA'] else 'RGB')
                    image.save(temporary, format='WEBP', quality=86, method=4)
                safe_file(file)
                temporary.replace(file)
                return url, {'path': public_path, 'sourceSha256': hashlib.sha256(content).hexdigest(), 'sourceBytes': len(content), 'sourceDimensions': size, 'displayBytes': file.stat().st_size, 'kind': 'listing', 'transform': 'EXIF orientation; aspect-preserving max 960px; WebP quality 86'}
            except Exception as exc:
                last = str(exc)
                if attempt == 0:
                    time.sleep(.25)
            finally:
                temporary.unlink(missing_ok=True)
        return url, {'error': last}

    missing = sorted(urls - images.keys())
    if args.check_only:
        failures.extend({'url': url, 'error': 'Visible source image is not materialized'} for url in missing)
    else:
        DEST.mkdir(parents=True, exist_ok=True)
        with ThreadPoolExecutor(max_workers=12) as pool:
            futures = [pool.submit(fetch, url) for url in missing]
            for number, future in enumerate(as_completed(futures), 1):
                url, info = future.result()
                if 'path' in info:
                    images[url] = info
                else:
                    failures.append({'url': url, **info})
                if number % 40 == 0 or number == len(futures):
                    atomic_json({'version': 1, 'scope': 'visible-listing-only', 'images': images, 'failures': failures})
                    print(f'Fetched {number}/{len(futures)}; cached {len(images)}; unavailable {len(failures)}.', file=sys.stderr, flush=True)
        atomic_json({'version': 1, 'scope': 'visible-listing-only', 'images': images, 'failures': failures})
        # No pruning: previously published images/entries remain intact as the visible
        # catalogue grows. Only visible URLs enter the index; no future/QC fetches.
    report = {'cached': len(images), 'requested': len(urls), 'unavailable': len(failures), 'displayBytes': sum(info.get('displayBytes', 0) for info in images.values()), 'QCChanged': False, 'sourceDataChanged': False}
    if failures:
        report.update(error='Visible listing source images unavailable; do not commit or deploy this staged batch.', failures=failures)
    print(json.dumps(report), flush=True)
    return 1 if failures else 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as exc:
        print(json.dumps({'error': str(exc)}), file=sys.stderr)
        sys.exit(1)
