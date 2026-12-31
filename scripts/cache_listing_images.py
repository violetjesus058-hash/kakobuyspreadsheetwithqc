#!/usr/bin/env python3
"""Cache only the visible preview's actual supplied listing images, never QC/future images."""
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlsplit
from concurrent.futures import ThreadPoolExecutor, as_completed
from PIL import Image, ImageOps
from io import BytesIO
import hashlib
import json
import time

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT/'.vitepress/theme/data'
DEST = ROOT/'public/images/items/listing'
INDEX = DATA/'listing-image-cache.json'
DEST.mkdir(parents=True, exist_ok=True)
snapshot = json.loads((DATA/'catalogue-snapshot.json').read_text())
urls = set()
for card in snapshot['cards']:
    for value in [card.get('image'), *(card.get('gallery') or [])]:
        url = value if isinstance(value,str) else value.get('url') if isinstance(value,dict) else None
        if url and urlsplit(url).scheme=='https' and urlsplit(url).hostname=='si.geilicdn.com': urls.add(url)
existing = json.loads(INDEX.read_text()) if INDEX.exists() else {'version':1,'images':{}}
images = {url:info for url,info in existing['images'].items() if url in urls and (ROOT/'public'/info['path'].lstrip('/')).is_file()}
failures = []

def fetch(url):
    name = hashlib.sha256(url.encode()).hexdigest()[:24]+'.webp'
    file = DEST/name
    if url in images: return url,images[url]
    last = None
    for attempt in range(2):
        try:
            headers={'User-Agent':'Mozilla/5.0','Referer':'https://weidian.com/'}
            with urlopen(Request(url,headers=headers),timeout=25) as response:
                if not response.headers.get('Content-Type','').startswith('image/'): raise ValueError('Source is not an image')
                content=response.read(16000001)
                if len(content)>16000000: raise ValueError('Source image exceeds safe size')
            with Image.open(BytesIO(content)) as original:
                original.load()
                size=list(original.size)
                image=ImageOps.exif_transpose(original)
                image.thumbnail((960,960),Image.Resampling.LANCZOS)
                image=image.convert('RGBA' if image.mode in ['RGBA','LA'] else 'RGB')
                image.save(file,format='WEBP',quality=86,method=4)
            return url,{'path':'/images/items/listing/'+name,'sourceSha256':hashlib.sha256(content).hexdigest(),'sourceBytes':len(content),'sourceDimensions':size,'displayBytes':file.stat().st_size,'kind':'listing','transform':'EXIF orientation; aspect-preserving max 960px; WebP quality 86'}
        except Exception as exc:
            last=str(exc)
            if attempt==0:time.sleep(.25)
    return url,{'error':last}

print(f'Current preview: {len(urls)} unique supplied listing/gallery URLs; {len(images)} already cached.',flush=True)
with ThreadPoolExecutor(max_workers=24) as pool:
    futures=[pool.submit(fetch,url) for url in sorted(urls) if url not in images]
    for number,future in enumerate(as_completed(futures),1):
        url,info=future.result()
        if 'path' in info:images[url]=info
        else:failures.append({'url':url,**info})
        if number%40==0 or number==len(futures):
            INDEX.write_text(json.dumps({'version':1,'scope':'visible-listing-only','images':images,'failures':failures},indent=2)+'\n')
            print(f'Fetched {number}/{len(futures)}; cached {len(images)}; unavailable {len(failures)}.',flush=True)
INDEX.write_text(json.dumps({'version':1,'scope':'visible-listing-only','images':images,'failures':failures},indent=2)+'\n')
# Old future or unrelated cached assets are never retained by this preview materializer.
keep={Path(info['path']).name for info in images.values()}
for file in DEST.glob('*.webp'):
    if file.name not in keep:file.unlink()
print(json.dumps({'cached':len(images),'requested':len(urls),'unavailable':len(failures),'displayBytes':sum(info['displayBytes'] for info in images.values()),'QCChanged':False,'sourceDataChanged':False}),flush=True)
