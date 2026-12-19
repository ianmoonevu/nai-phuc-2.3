import { apiRequest } from './serverApi';
import { validateBackup } from './contentBackup';
import { FiberProduct } from '../types';

export const PRODUCT_DOCUMENT_ID = 'products';

export async function loadProducts(): Promise<FiberProduct[] | null> {
  const res = await apiRequest<{ ok: boolean; data: { products?: FiberProduct[] } | FiberProduct[] | null }>(
    '/api/content/products'
  );
  if (!res.data) return null;
  const payload = Array.isArray(res.data) ? { products: res.data } : res.data;
  return validateBackup(payload).products;
}

export async function persistProducts(products: FiberProduct[]) {
  validateBackup({ products });
  await apiRequest('/api/content/products', {
    method: 'PUT',
    body: JSON.stringify({ data: { products } })
  });
  const verified = await loadProducts();
  if (JSON.stringify(verified) !== JSON.stringify(products)) {
    const normalize = (value: any): any =>
      Array.isArray(value)
        ? value.map(normalize)
        : value && typeof value === 'object'
          ? Object.fromEntries(Object.keys(value).sort().map((k) => [k, normalize(value[k])]))
          : value;
    if (JSON.stringify(normalize(verified)) !== JSON.stringify(normalize(products))) {
      throw new Error('Could not verify the saved product catalogue. Reload before saving again.');
    }
  }
}
