import cache from './data/listing-image-cache.json';
/** Source URLs remain immutable. Only supplied, cached listing images gain a local display path. */
export function listingImage(source) {
  if (typeof source !== 'string') return '';
  const path = cache.images?.[source]?.path;
  return typeof path === 'string' && /^\/images\/items\/listing\/[a-f0-9]{24}\.webp$/.test(path) ? path : source;
}
