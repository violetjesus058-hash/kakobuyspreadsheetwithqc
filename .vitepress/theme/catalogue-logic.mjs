export const CATEGORY_DEFINITIONS = Object.freeze([
  { id: 'sneakers', label: 'Sneakers & shoes', icon: 'shoe', note: 'Check the pair, size tag and sole.' },
  { id: 'hoodies', label: 'Hoodies & sweatshirts', icon: 'hoodie', note: 'Compare chest, length and sleeve.' },
  { id: 'tees', label: 'T-shirts & tops', icon: 'shirt', note: 'Look at fabric, print and seams.' },
  { id: 'jackets', label: 'Jackets & outerwear', icon: 'jacket', note: 'Review closures, lining and finish.' },
  { id: 'pants', label: 'Pants & shorts', icon: 'ruler', note: 'Match the waist, rise and inseam.' },
  { id: 'bags', label: 'Bags', icon: 'bag', note: 'Inspect straps, hardware and edges.' },
  { id: 'accessories', label: 'Accessories', icon: 'search', note: 'Request a closer look at small details.' },
  { id: 'watches', label: 'Watches', icon: 'watch', note: 'Photos show finish, not timekeeping.' },
  { id: 'sets', label: 'Matching sets', icon: 'hoodie', note: 'Check the measurements of each piece.' },
  { id: 'knitwear', label: 'Knitwear', icon: 'shirt', note: 'Inspect knit texture, seams and measurements.' },
  { id: 'basics', label: 'Underwear & socks', icon: 'shirt', note: 'Confirm size notes and return eligibility.' },
  { id: 'electronics', label: 'Electronics & cases', icon: 'search', note: 'Photos do not establish performance or compatibility.' },
].map(Object.freeze));
export const BUDGET_DEFINITIONS = Object.freeze([
  { value: 'under-10', label: 'Under $10' }, { value: 'under-20', label: 'Under $20' },
  { value: '20-30', label: '$20–$30' }, { value: '30-50', label: '$30–$50' },
].map(Object.freeze));
export const GUIDE_PATHS = Object.freeze(['/spreadsheet-guide', '/qc-photo-guide', '/arrival-checks', '/guide']);
export const HOME_ANCHORS = Object.freeze(['#product-finds', '#latest-files', '#categories', '#budget', '#qc-workflow', '#qc-checklist', '#buying-guides']);
const categories = new Set(CATEGORY_DEFINITIONS.map(x => x.id));
const budgets = new Set(BUDGET_DEFINITIONS.map(x => x.value));
const SORTS = new Set(['featured', 'popular', 'source', 'latest', 'newest', 'recent', 'price-asc', 'price-desc', 'name-asc', 'name-desc', 'name']);
const BAD_TEXT = /[\x00-\x1f\x7f\\]/;
const BAD_ENCODED = /%(?:0[0-9a-f]|1[0-9a-f]|7f|5c)/i;
const IMAGE_HOST = 'pub-6f79687d857b4bdabb0365db0b4dcddf.r2.dev';
const clone = value => structuredClone(value);

/** Only known internal return paths. Unknown, external or nested returns fall back. */
export function safeReturn(value) {
  const fallback = '/catalogue';
  if (typeof value !== 'string' || value.length > 1500 || BAD_TEXT.test(value) || BAD_ENCODED.test(value) || !/^\/(?!\/)/.test(value)) return fallback;
  let url;
  try { url = new URL(value, 'https://catalogue.invalid'); } catch { return fallback; }
  if (url.origin !== 'https://catalogue.invalid' || url.username || url.password || value.split(/[?#]/)[0] !== url.pathname) return fallback;
  if (url.pathname === '/') return !url.search && (!url.hash || HOME_ANCHORS.includes(url.hash)) ? '/' + url.hash : fallback;
  if (GUIDE_PATHS.includes(url.pathname)) return !url.search && !url.hash ? url.pathname : fallback;
  if (!['/catalogue', '/new-arrivals'].includes(url.pathname) || url.hash) return fallback;
  const query = new URLSearchParams();
  const fields = ['q', 'category', 'budget', 'brand', 'sort', 'page'];
  for (const key of url.searchParams.keys()) if (!fields.includes(key) || url.searchParams.getAll(key).length !== 1) return fallback;
  for (const key of fields) {
    if (!url.searchParams.has(key)) continue;
    const v = url.searchParams.get(key);
    if (BAD_TEXT.test(v) || BAD_ENCODED.test(v) || v.length > (key === 'q' ? 120 : 80)) return fallback;
    if (key === 'category' && v && v !== 'all' && !categories.has(v)) return fallback;
    if (key === 'budget' && v && v !== 'all' && !budgets.has(v)) return fallback;
    if (key === 'sort' && v && !SORTS.has(v)) return fallback;
    if (key === 'page' && (!/^[1-9][0-9]{0,4}$/.test(v))) return fallback;
    if (v) query.set(key, v);
  }
  return url.pathname + (query.size ? '?' + query.toString() : '');
}

export function productFor(snapshot, id) {
  const value = typeof id === 'object' && id ? id.weidianId ?? id.productId ?? id.id : id;
  const text = String(value ?? '');
  return (snapshot?.products ?? []).find(p => p.weidianId === text || p.productId === text || p.id === text) ?? null;
}

/** Build a numeric-ID detail URL; from never accepts arbitrary navigation. */
export function detailUrl(productOrId, cardId, from) {
  const value = typeof productOrId === 'object' && productOrId ? productOrId.weidianId ?? productOrId.productId ?? productOrId.id : productOrId;
  const id = String(value ?? '').replace(/^wd_/, '');
  if (!/^[1-9][0-9]*$/.test(id)) return '/catalogue';
  const query = new URLSearchParams();
  // A style is data, not a path. Parent-scoped stable IDs are the only valid selection.
  if (typeof cardId === 'string' && new RegExp(`^wd_${id}__style_[a-f0-9]{20}$`).test(cardId)) query.set('style', cardId);
  if (from !== undefined && from !== null && from !== '') query.set('from', safeReturn(from));
  return `/items/${id}${query.size ? '?' + query.toString() : ''}`;
}

export function availableCategories(snapshot) {
  const available = new Set((snapshot?.cards ?? []).map(card => card.category?.l2));
  return CATEGORY_DEFINITIONS.filter(category => available.has(category.id));
}
export function availableBrands(snapshot) {
  return [...new Set((snapshot?.cards ?? []).map(card => card.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}
export function priceFrom(card) {
  const value = card?.price?.usdApprox?.from;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
export function formatPrice(card) {
  const value = priceFrom(card);
  return value === null ? 'Source price unavailable' : `≈ $${value.toFixed(2)}`;
}
function budgetMatches(card, budget) {
  if (!budget || budget === 'all') return true;
  const price = priceFrom(card);
  if (price === null) return false;
  switch (budget) {
    case 'under-10': return price < 10;
    case 'under-20': return price < 20;
    case '20-30': return price >= 20 && price < 30;
    case '30-50': return price >= 30 && price <= 50;
    default: return false;
  }
}

/** Return the full filtered card array. Pagination belongs to the caller. */
export function filterCards(snapshot, { q = '', category = '', budget = '', brand = '', sort = 'featured' } = {}) {
  const parents = new Map((snapshot?.products ?? []).map(product => [product.productId, product]));
  const tokens = String(q).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const filtered = (snapshot?.cards ?? []).filter(card => {
    if (category && category !== 'all' && card.category?.l2 !== category) return false;
    if (brand && brand !== 'all' && String(card.brand ?? '').toLocaleLowerCase() !== String(brand).toLocaleLowerCase()) return false;
    if (!budgetMatches(card, budget)) return false;
    const parent = parents.get(card.productId);
    const text = [card.title, card.styleName, card.brand, parent?.name, parent?.weidianId, card.sourceCategory?.l3, card.category?.l2].filter(Boolean).join(' ').toLocaleLowerCase();
    return tokens.every(token => text.includes(token));
  });
  if (sort === 'price-asc' || sort === 'price-desc') {
    const direction = sort === 'price-asc' ? 1 : -1;
    filtered.sort((a, b) => {
      const x = priceFrom(a), y = priceFrom(b);
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      return direction * (x - y);
    });
  } else if (['name', 'name-asc', 'name-desc'].includes(sort)) {
    filtered.sort((a, b) => (sort === 'name-desc' ? -1 : 1) * String(a.title ?? '').localeCompare(String(b.title ?? '')));
  } else if (['latest', 'newest', 'recent'].includes(sort)) {
    // Preview records have no public dates. Stable source order is honest for ties.
    filtered.sort((a, b) => (Date.parse(parents.get(b.productId)?.firstPublishedAt) || 0) - (Date.parse(parents.get(a.productId)?.firstPublishedAt) || 0));
  }
  return filtered;
}

export function isSafeQcImage(value) {
  if (typeof value !== 'string' || BAD_TEXT.test(value) || BAD_ENCODED.test(value) || /\s/.test(value) || !value.startsWith(`https://${IMAGE_HOST}/qc_image/`) || value.includes('#')) return false;
  let url;
  try { url = new URL(value); } catch { return false; }
  if (url.protocol !== 'https:' || url.host !== IMAGE_HOST || url.username || url.password || url.port || !/\.(?:jpe?g|png|webp)$/i.test(url.pathname)) return false;
  let decoded;
  try { decoded = decodeURIComponent(value.split('?')[0].slice(`https://${IMAGE_HOST}`.length)); } catch { return false; }
  if (BAD_TEXT.test(decoded) || /\s/.test(decoded) || decoded.split('/').some(part => part === '.' || part === '..')) return false;
  for (const [key, v] of url.searchParams) if (['redirect', 'redirect_url', 'redirecturi', 'url', 'target', 'destination'].includes(key.toLowerCase()) || /(?:https?:)?\/\//i.test(v)) return false;
  return true;
}

/** Flags always win over images, including malicious/stale supplied status. */
export function qcImages(qc) {
  if (!qc || qc.status !== 'supplied' || ['MISMATCH', 'DEAD'].includes(qc.sourceAudit)) return [];
  return [...new Set((Array.isArray(qc.images) ? qc.images : []).filter(isSafeQcImage))].slice(0, 24);
}
export function qcSummary(qc) {
  if (qc?.status === 'withheld-mismatch' || qc?.sourceAudit === 'MISMATCH') return 'QC references withheld: the source workbook flags a mismatch. No QC gallery is shown.';
  if (qc?.status === 'withheld-dead' || qc?.sourceAudit === 'DEAD') return 'QC references withheld: the source workbook flags dead links. No QC gallery is shown.';
  const count = qcImages(qc).length;
  if (!count) return 'No usable QC references supplied for this parent. Listing photos are not warehouse QC.';
  const audit = qc.sourceAudit === 'not-checked' ? 'Source spot-check: not checked.' : qc.sourceAudit ? `Source spot-check label: ${qc.sourceAudit}.` : 'No source spot-check label supplied.';
  return `${count} supplied parent-level QC reference${count === 1 ? '' : 's'}. ${audit} Not verification of this style, batch or your future order.`;
}

/** Build-only projection: never copy the complete QC source or withheld URLs. */
export function applyQcReferences(snapshot, source) {
  const records = new Map();
  // Shared workbook references are not independent evidence. Any flagged URL is
  // excluded globally, even if another parent row reuses that same URL.
  const blockedImages = new Set((source?.records ?? []).filter(record => ['MISMATCH', 'DEAD'].includes(record.sourceAudit)).flatMap(record => record.images ?? []));
  for (const record of source?.records ?? []) {
    if (records.has(record.productId)) throw new Error('Duplicate QC parent identity');
    records.set(record.productId, record);
  }
  const result = clone(snapshot);
  for (const parent of result.products) {
    const record = records.get(parent.productId);
    if (record && (record.weidianId !== parent.weidianId || record.sourceUrl !== parent.sourceUrl || record.originalPrimaryUrl !== parent.originalPrimaryUrl)) throw new Error('QC provenance does not exactly match parent buying identity');
    const audit = record?.sourceAudit ?? null;
    const withheld = audit === 'MISMATCH' ? 'withheld-mismatch' : audit === 'DEAD' ? 'withheld-dead' : null;
    const images = withheld ? [] : (record?.images ?? []).filter(value => !blockedImages.has(value));
    if (images.some(value => !isSafeQcImage(value))) throw new Error('Unsafe supplied QC image');
    parent.qc = { status: withheld ?? (images.length ? 'supplied' : 'missing'), images: [...new Set(images)],
      scope: 'parent', sourceAudit: audit, sourceRow: record?.sourceRow ?? null };
    // The original Oopbuy URL is required for the build-time join only.
    delete parent.originalPrimaryUrl;
    delete parent.legacyProductId;
  }
  // QC is parent-level, never falsely style-specific.
  for (const card of result.cards) {
    card.qc = null;
    delete card.sourceCardId;
  }
  return result;
}
