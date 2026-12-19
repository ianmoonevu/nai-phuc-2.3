import { PROJECT_CASES } from '../data/mockData';
import { mergeProjects } from './mergeProjects';
import { apiRequest } from './serverApi';
import {
  SiteBranding,
  MediaItem,
  ProjectCaseStudy,
  JournalArticle,
  ConsultationRequest,
  AboutPageInfo,
  StrategicPartner,
  EpcSectionConfig
} from '../types';

/**
 * Self-hosted backend sync adapter.
 * Preserves existing exported function names so React contexts/components work cleanly
 * while storing all data durably on the server (MySQL or atomic file DB).
 */

function subscribeOnFocus(refresh: () => Promise<void>): () => void {
  if (typeof window === 'undefined') return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  const handler = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void refresh();
    }, 300);
  };
  window.addEventListener('focus', handler);
  return () => {
    if (timer) clearTimeout(timer);
    window.removeEventListener('focus', handler);
  };
}

async function getContentDoc<T = any>(key: string): Promise<{ data: T | null; updatedAt: string | null } | null> {
  try {
    const res = await apiRequest<{ ok: boolean; data: T | null; updatedAt: string | null }>(`/api/content/${key}`);
    return { data: res.data ?? null, updatedAt: res.updatedAt ?? null };
  } catch (err) {
    console.warn(`Server fetch content "${key}" error:`, err);
    return null;
  }
}

async function putContentDoc(key: string, data: unknown): Promise<boolean> {
  try {
    await apiRequest(`/api/content/${key}`, {
      method: 'PUT',
      body: JSON.stringify({ data })
    });
    return true;
  } catch (err) {
    console.error(`Server save content "${key}" error:`, err);
    return false;
  }
}

// =========================================================================
// 1. SITE BRANDING (Hotline, Contact Email, Social Links, Hero, Video, Logos)
// =========================================================================

export async function fetchBrandingFromSupabase(): Promise<SiteBranding | null> {
  const doc = await getContentDoc<SiteBranding>('branding');
  return doc?.data && typeof doc.data === 'object' ? doc.data : null;
}

export async function saveBrandingToSupabase(branding: Partial<SiteBranding>): Promise<boolean> {
  const current = await fetchBrandingFromSupabase();
  const merged = { ...(current || {}), ...branding };
  return putContentDoc('branding', merged);
}

export function subscribeToBrandingRealtime(onUpdate: (branding: SiteBranding) => void) {
  return subscribeOnFocus(async () => {
    const fresh = await fetchBrandingFromSupabase();
    if (fresh) onUpdate(fresh);
  });
}

// =========================================================================
// 2. PROJECTS (Civil & Industrial Flooring Dossiers)
// =========================================================================

async function fetchRawProjectRecords(): Promise<Array<ProjectCaseStudy & { _deleted?: boolean }>> {
  const doc = await getContentDoc<Array<ProjectCaseStudy & { _deleted?: boolean }>>('projects');
  return Array.isArray(doc?.data) ? doc!.data : [];
}

export async function fetchProjectsFromSupabase(): Promise<ProjectCaseStudy[] | null> {
  const doc = await getContentDoc<Array<ProjectCaseStudy & { _deleted?: boolean }>>('projects');
  if (!doc) return null;
  const rows = Array.isArray(doc.data) ? doc.data : [];
  if (rows.length === 0) return PROJECT_CASES;
  const deletedIds = rows.filter((row) => row?._deleted === true).map((row) => row.id);
  const saved = rows.filter((row) => row?._deleted !== true);
  return mergeProjects(PROJECT_CASES, saved, deletedIds);
}

export async function saveProjectToSupabase(project: ProjectCaseStudy): Promise<boolean> {
  const rows = await fetchRawProjectRecords();
  const idx = rows.findIndex((r) => r.id === project.id);
  const next = [...rows];
  if (idx >= 0) next[idx] = { ...project };
  else next.unshift({ ...project });
  return putContentDoc('projects', next);
}

export async function deleteProjectFromSupabase(id: string): Promise<boolean> {
  const rows = await fetchRawProjectRecords();
  const seed = PROJECT_CASES.find((project) => project.id === id);
  const next = rows.filter((r) => r.id !== id);
  if (seed) {
    // Keep deletion marker so merging seed defaults does not resurrect deleted seeded projects
    const existing = rows.find((r) => r.id === id) || seed;
    next.push({ ...existing, _deleted: true });
  }
  return putContentDoc('projects', next);
}

export function subscribeToProjectsRealtime(onUpdate: (projects: ProjectCaseStudy[]) => void) {
  return subscribeOnFocus(async () => {
    const fresh = await fetchProjectsFromSupabase();
    if (fresh) onUpdate(fresh);
  });
}

// =========================================================================
// 3. ARTICLES (Technical Monographs & Research Papers)
// =========================================================================

export async function fetchArticlesFromSupabase(): Promise<JournalArticle[] | null> {
  const doc = await getContentDoc<JournalArticle[]>('articles');
  if (!doc) return null;
  return Array.isArray(doc.data) ? doc.data : null;
}

export async function saveArticleToSupabase(article: JournalArticle): Promise<boolean> {
  const current = await fetchArticlesFromSupabase();
  const rows = Array.isArray(current) ? [...current] : [];
  const idx = rows.findIndex((a) => a.id === article.id);
  if (idx >= 0) rows[idx] = { ...article };
  else rows.unshift({ ...article });
  return putContentDoc('articles', rows);
}

export async function deleteArticleFromSupabase(id: string): Promise<boolean> {
  const current = await fetchArticlesFromSupabase();
  if (!Array.isArray(current)) return false;
  return putContentDoc('articles', current.filter((a) => a.id !== id));
}

export function subscribeToArticlesRealtime(onUpdate: (articles: JournalArticle[]) => void) {
  return subscribeOnFocus(async () => {
    const fresh = await fetchArticlesFromSupabase();
    if (fresh) onUpdate(fresh);
  });
}

// =========================================================================
// 4. CONSULTATION REQUESTS (RFQs & 1-on-1 Engineer Bookings)
// =========================================================================

export async function fetchConsultationsFromSupabase(): Promise<ConsultationRequest[] | null> {
  try {
    const res = await apiRequest<{ ok: boolean; items: ConsultationRequest[] }>('/api/consultations');
    return Array.isArray(res.items) ? res.items : [];
  } catch (err) {
    console.warn('Server fetchConsultations error:', err);
    return null;
  }
}

export async function saveConsultationToSupabase(req: ConsultationRequest, createOnly = false): Promise<boolean> {
  try {
    if (createOnly) {
      await apiRequest('/api/consultations', {
        method: 'POST',
        body: JSON.stringify(req)
      });
    } else {
      await apiRequest(`/api/consultations/${encodeURIComponent(req.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: req.status, notes: req.notes })
      });
    }
    return true;
  } catch (err) {
    console.error('Server saveConsultation error:', err);
    return false;
  }
}

export async function deleteConsultationFromSupabase(id: string): Promise<boolean> {
  try {
    await apiRequest(`/api/consultations/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
    return true;
  } catch (err) {
    console.error('Server deleteConsultation error:', err);
    return false;
  }
}

export function subscribeToConsultationsRealtime(onUpdate: (reqs: ConsultationRequest[]) => void) {
  return subscribeOnFocus(async () => {
    const fresh = await fetchConsultationsFromSupabase();
    if (fresh) onUpdate(fresh);
  });
}

// =========================================================================
// 5. MEDIA ASSET ITEMS & FILE UPLOADS (/api/media/upload & /api/drawings/*)
// =========================================================================

const ALLOWED_MEDIA_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf']);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_BYTES = 20 * 1024 * 1024;

const ALLOWED_DRAWING_EXTENSIONS = new Set(['pdf', 'dwg', 'dxf', 'rvt', 'ifc', 'png', 'jpg', 'jpeg']);
const MAX_DRAWING_BYTES = 15 * 1024 * 1024;

export async function uploadFileToSupabaseStorage(
  file: File,
  _bucketName: string = 'media',
  category: string = 'general'
): Promise<{ publicUrl: string; filePath: string; size: string; name: string } | null> {
  const rawExt = (file.name.split('.').pop() || '').toLowerCase().trim();
  const mime = (file.type || '').toLowerCase().trim();

  if (rawExt === 'svg' || mime === 'image/svg+xml') {
    throw new Error('SVG uploads are blocked for security reasons. Please upload PNG, JPG, WebP, GIF, or PDF.');
  }
  if (!ALLOWED_MEDIA_EXTENSIONS.has(rawExt)) {
    throw new Error('Unsupported file format. Allowed formats: JPG, PNG, WebP, GIF, PDF.');
  }
  const maxBytes = rawExt === 'pdf' || mime === 'application/pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytes) {
    throw new Error(`File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`);
  }

  const formData = new FormData();
  formData.append('category', category);
  formData.append('file', file);

  const res = await apiRequest<{
    ok: boolean;
    publicUrl: string;
    filePath: string;
    size: string;
    name: string;
  }>('/api/media/upload', {
    method: 'POST',
    body: formData
  });

  return {
    publicUrl: res.publicUrl,
    filePath: res.filePath,
    size: res.size,
    name: res.name
  };
}

export async function uploadClientDrawingToSupabase(
  file: File
): Promise<{ path: string; fileName: string; size: string }> {
  const ext = (file.name.split('.').pop() || '').toLowerCase().trim();
  if (!ALLOWED_DRAWING_EXTENSIONS.has(ext)) {
    throw new Error('Unsupported attachment format. Please upload PDF, DWG, DXF, RVT, IFC, PNG, or JPG.');
  }
  if (file.size <= 0) {
    throw new Error('Selected file is empty.');
  }
  if (file.size > MAX_DRAWING_BYTES) {
    throw new Error('Attachment exceeds the 15 MB limit. Please compress the file or share a link in the notes.');
  }

  const formData = new FormData();
  formData.append('file', file);

  const res = await apiRequest<{ ok: boolean; path: string; fileName: string; size: string }>(
    '/api/drawings/upload',
    {
      method: 'POST',
      body: formData
    }
  );

  return { path: res.path, fileName: res.fileName, size: res.size };
}

export async function createSignedDrawingUrl(filePath: string): Promise<string | null> {
  if (!filePath) return null;
  return `/api/drawings/download?path=${encodeURIComponent(filePath)}`;
}

export async function fetchMediaItemsFromSupabase(): Promise<MediaItem[] | null> {
  const doc = await getContentDoc<MediaItem[]>('media');
  if (!doc) return null;
  return Array.isArray(doc.data) ? doc.data : null;
}

export async function saveMediaItemToSupabase(item: MediaItem): Promise<boolean> {
  const current = await fetchMediaItemsFromSupabase();
  const rows = Array.isArray(current) ? [...current] : [];
  const idx = rows.findIndex((m) => m.id === item.id);
  if (idx >= 0) rows[idx] = { ...item };
  else rows.unshift({ ...item });
  return putContentDoc('media', rows);
}

export async function deleteMediaItemFromSupabase(id: string): Promise<boolean> {
  const current = await fetchMediaItemsFromSupabase();
  if (!Array.isArray(current)) return false;
  return putContentDoc('media', current.filter((m) => m.id !== id));
}

export function subscribeToMediaRealtime(onUpdate: (items: MediaItem[]) => void) {
  return subscribeOnFocus(async () => {
    const fresh = await fetchMediaItemsFromSupabase();
    if (fresh) onUpdate(fresh);
  });
}

// =========================================================================
// 6. EPC PARTNERS & CONFIG
// =========================================================================

export async function fetchEpcPartnersFromSupabase(): Promise<StrategicPartner[] | null> {
  const doc = await getContentDoc<StrategicPartner[]>('epc_partners');
  if (!doc) return null;
  return Array.isArray(doc.data) ? doc.data : null;
}

export async function saveEpcPartnersToSupabase(partners: StrategicPartner[]): Promise<boolean> {
  return putContentDoc('epc_partners', partners);
}

export function subscribeToEpcPartnersRealtime(onUpdate: (partners: StrategicPartner[]) => void) {
  return subscribeOnFocus(async () => {
    const fresh = await fetchEpcPartnersFromSupabase();
    if (fresh) onUpdate(fresh);
  });
}

export async function fetchAboutInfoFromSupabase(): Promise<AboutPageInfo | null> {
  const doc = await getContentDoc<any>('about');
  if (!doc?.data || typeof doc.data !== 'object') return null;
  const { leadershipHeads: _l, advisoryMembers: _a, ...info } = doc.data;
  return Object.keys(info).length > 0 ? (info as AboutPageInfo) : null;
}

export async function saveAboutInfoToSupabase(info: AboutPageInfo): Promise<boolean> {
  const doc = await getContentDoc<any>('about');
  const merged = { ...(doc?.data || {}), ...info };
  return putContentDoc('about', merged);
}

export async function fetchEpcConfigFromSupabase(): Promise<EpcSectionConfig | null> {
  const doc = await getContentDoc<EpcSectionConfig>('epc_config');
  return doc?.data && typeof doc.data === 'object' ? doc.data : null;
}

export async function saveEpcConfigToSupabase(config: EpcSectionConfig): Promise<boolean> {
  return putContentDoc('epc_config', config);
}
