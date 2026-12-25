import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadEnv } from 'vite';
import { PROJECT_CASES, FIBER_PRODUCTS } from '../src/data/mockData';
import { mergeProjects } from '../src/lib/mergeProjects';
import { validateBackup } from '../src/lib/contentBackup';
import { normalizeSiteUrl, sitemapUrls, sitemapXml } from '../src/lib/sitemap';

const env = { ...loadEnv('production', process.cwd(), ''), ...process.env };
let origin = 'https://hokimetal.vn';
try {
  origin = normalizeSiteUrl(env.SITE_URL || env.VITE_SITE_URL || 'https://hokimetal.vn');
} catch {
  console.warn('Sitemap: non-HTTPS SITE_URL/VITE_SITE_URL in local env; defaulting to https://hokimetal.vn');
}
const dataDir = path.resolve(env.DATA_DIR || 'data');

let projects = PROJECT_CASES;
let products = FIBER_PRODUCTS;

// Read existing server store file if present so build-time sitemap reflects live edits
try {
  const raw = await readFile(path.join(dataDir, 'cms-store.json'), 'utf8');
  const store = JSON.parse(raw);
  const storedProjects = store?.content?.projects?.data;
  if (Array.isArray(storedProjects) && storedProjects.length > 0) {
    const deletedIds = storedProjects.filter((row: any) => row?._deleted === true).map((row: any) => row.id);
    const saved = storedProjects.filter((row: any) => row?._deleted !== true);
    projects = mergeProjects(PROJECT_CASES, saved, deletedIds);
  }
  const storedProducts = store?.content?.products?.data;
  if (storedProducts) {
    const payload = Array.isArray(storedProducts) ? { products: storedProducts } : storedProducts;
    products = validateBackup(payload).products || FIBER_PRODUCTS;
  }
} catch {
  // Fresh build without existing data/cms-store.json uses seed catalogue
}

const urls = sitemapUrls(origin, projects, products);
// Preserve the curated 40-URL public/sitemap.xml when no local cms-store.json exists.
if (urls.length >= 20) {
  await writeFile('dist/sitemap.xml', sitemapXml(urls), 'utf8');
  console.log(`Sitemap: ${urls.length} public URLs for ${origin} (generated).`);
} else {
  console.log(`Sitemap: kept curated dist/sitemap.xml from public/ (seed only had ${urls.length} URLs).`);
}
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`, 'utf8');
// Match initial HTML metadata to the configured production domain.
const index = await readFile('dist/index.html', 'utf8');
await writeFile('dist/index.html', index.replaceAll('https://hokimetal.vn', origin), 'utf8');
