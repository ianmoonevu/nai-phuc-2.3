import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { createDatabase } from './server/db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SESSION_COOKIE_NAME = 'hoki_admin_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 8; // 8 hours

const CONTENT_KEYS = new Set([
  'branding',
  'projects',
  'articles',
  'media',
  'epc_partners',
  'epc_config',
  'about',
  'products'
]);

const ALLOWED_MEDIA_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'pdf']);
const ALLOWED_MEDIA_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf'
]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_PDF_BYTES = 20 * 1024 * 1024;

const ALLOWED_DRAWING_EXT = new Set(['pdf', 'dwg', 'dxf', 'rvt', 'ifc', 'png', 'jpg', 'jpeg']);
const MAX_DRAWING_BYTES = 15 * 1024 * 1024;

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function sanitizeBaseName(fileName, fallback = 'file') {
  const base = path.basename(String(fileName || fallback)).replace(/\.[^/.]+$/, '');
  const clean = base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return clean || fallback;
}

function getExt(fileName) {
  const parts = path.basename(String(fileName || '')).split('.');
  if (parts.length < 2) return '';
  return parts.pop().toLowerCase().trim();
}

function formatSize(bytes) {
  const kb = Math.max(1, Math.round(bytes / 1024));
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
}

function formatCookie(name, value, { maxAgeSec, secure }) {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`
  ];
  if (secure) attrs.push('Secure');
  return attrs.join('; ');
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function createApp(options = {}) {
  const env = options.env || process.env;
  const isProduction = env.NODE_ENV === 'production';
  const cookieSecure = env.COOKIE_SECURE !== undefined ? env.COOKIE_SECURE === 'true' : isProduction;

  const dataDir = path.resolve(options.dataDir || env.DATA_DIR || path.join(__dirname, 'data'));
  const uploadDir = path.resolve(options.uploadDir || env.UPLOAD_DIR || path.join(__dirname, 'uploads'));
  const privateUploadDir = path.resolve(
    options.privateUploadDir || env.PRIVATE_UPLOAD_DIR || path.join(__dirname, 'private-uploads')
  );
  const distDir = path.resolve(options.distDir || path.join(__dirname, 'dist'));
  const siteUrl = String(env.SITE_URL || env.VITE_SITE_URL || 'https://hokimetal.vn').replace(/\/+$/, '');

  await fs.mkdir(uploadDir, { recursive: true });
  await fs.mkdir(privateUploadDir, { recursive: true });

  const db = await createDatabase({ env, dataDir, forceDriver: options.forceDriver });
  await db.pruneExpiredSessions();

  // Bootstrap initial admin account only if configured in env and not yet present
  const bootUser = String(env.ADMIN_USERNAME || '').trim().toLowerCase();
  const bootPass = String(env.ADMIN_PASSWORD || '');
  if (bootUser && bootPass) {
    const existing = await db.getAdminByUsername(bootUser);
    if (!existing) {
      const hash = await bcrypt.hash(bootPass, 12);
      await db.createAdmin(bootUser, hash);
      console.log(`Initial admin account bootstrapped for "${bootUser}" (${db.driver} store).`);
    }
  }

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginEmbedderPolicy: false }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  async function resolveSession(req) {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    if (!token || token.length < 32) return null;
    const tokenHash = hashToken(token);
    const sess = await db.getSession(tokenHash);
    if (!sess) return null;
    return { tokenHash, ...sess };
  }

  async function requireAdmin(req, res, next) {
    try {
      const sess = await resolveSession(req);
      if (!sess) {
        return res.status(401).json({ ok: false, error: 'Authentication required' });
      }
      req.adminSession = sess;
      return next();
    } catch (err) {
      console.error('Auth verification error:', err);
      return res.status(500).json({ ok: false, error: 'Authentication service error' });
    }
  }

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number(options.loginRateLimitMax || 15),
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, error: 'Too many login attempts. Please try again later.' }
  });

  const submitLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number(options.submitRateLimitMax || 30),
    standardHeaders: true,
    legacyHeaders: false,
    message: { ok: false, error: 'Too many submissions. Please wait a few minutes and try again.' }
  });

  const mediaUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_PDF_BYTES, files: 1 }
  });

  const drawingUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_DRAWING_BYTES, files: 1 }
  });

  // -----------------------------------------------------------------------
  // Health Check
  // -----------------------------------------------------------------------
  app.get('/api/health', async (req, res) => {
    let database = false;
    try {
      database = await db.ping();
    } catch {
      database = false;
    }
    const sess = await resolveSession(req).catch(() => null);
    res.status(database ? 200 : 503).json({
      ok: database,
      database,
      driver: db.driver,
      authenticated: Boolean(sess)
    });
  });

  // -----------------------------------------------------------------------
  // Authentication (HttpOnly Server-Side Sessions)
  // -----------------------------------------------------------------------
  app.post('/api/auth/login', loginLimiter, async (req, res) => {
    try {
      const username = String(req.body?.username || '').trim().toLowerCase();
      const password = String(req.body?.password || '');
      if (!username || !password || username.length > 100) {
        return res.status(400).json({ ok: false, error: 'Invalid login credentials.' });
      }
      const admin = await db.getAdminByUsername(username);
      if (!admin) {
        return res.status(401).json({ ok: false, error: 'Invalid login credentials.' });
      }
      const match = await bcrypt.compare(password, admin.password_hash);
      if (!match) {
        return res.status(401).json({ ok: false, error: 'Invalid login credentials.' });
      }
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const expiresAtIso = new Date(Date.now() + SESSION_TTL_MS).toISOString();
      await db.createSession(tokenHash, admin.id, admin.username, expiresAtIso);

      res.setHeader(
        'Set-Cookie',
        formatCookie(SESSION_COOKIE_NAME, rawToken, {
          maxAgeSec: Math.floor(SESSION_TTL_MS / 1000),
          secure: cookieSecure
        })
      );
      return res.json({ ok: true, username: admin.username });
    } catch (err) {
      console.error('Login error:', err);
      return res.status(500).json({ ok: false, error: 'Login failed due to server error.' });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    try {
      const sess = await resolveSession(req);
      if (!sess) return res.json({ authenticated: false });
      return res.json({ authenticated: true, username: sess.username });
    } catch {
      return res.json({ authenticated: false });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    try {
      const sess = await resolveSession(req);
      if (sess) await db.deleteSession(sess.tokenHash);
    } catch {
      // always clear cookie
    }
    res.setHeader('Set-Cookie', formatCookie(SESSION_COOKIE_NAME, '', { maxAgeSec: 0, secure: cookieSecure }));
    return res.json({ ok: true });
  });

  app.post('/api/auth/change-password', requireAdmin, async (req, res) => {
    try {
      const currentPassword = String(req.body?.currentPassword || '');
      const newPassword = String(req.body?.newPassword || '');
      if (newPassword.length < 10) {
        return res.status(400).json({ ok: false, error: 'New password must be at least 10 characters.' });
      }
      const admin = await db.getAdminByUsername(req.adminSession.username);
      if (!admin) return res.status(404).json({ ok: false, error: 'Admin user not found.' });
      const ok = await bcrypt.compare(currentPassword, admin.password_hash);
      if (!ok) return res.status(401).json({ ok: false, error: 'Current password is incorrect.' });
      const newHash = await bcrypt.hash(newPassword, 12);
      await db.updateAdminPassword(admin.username, newHash);
      return res.json({ ok: true });
    } catch (err) {
      console.error('Change password error:', err);
      return res.status(500).json({ ok: false, error: 'Could not update password.' });
    }
  });

  // -----------------------------------------------------------------------
  // Content API (Public Read, Admin-Only Write with Optional Optimistic Lock)
  // -----------------------------------------------------------------------
  app.get('/api/content', async (_req, res) => {
    try {
      const all = await db.getAllContent();
      return res.json({ ok: true, items: all });
    } catch (err) {
      console.error('Get all content error:', err);
      return res.status(500).json({ ok: false, error: 'Could not read content.' });
    }
  });

  app.get('/api/content/:key', async (req, res) => {
    const key = req.params.key;
    if (!CONTENT_KEYS.has(key)) {
      return res.status(400).json({ ok: false, error: 'Unknown content key.' });
    }
    try {
      const entry = await db.getContent(key);
      if (!entry) return res.json({ ok: true, key, data: null, updatedAt: null });
      return res.json({ ok: true, key: entry.key, data: entry.data, updatedAt: entry.updatedAt });
    } catch (err) {
      console.error(`Get content ${key} error:`, err);
      return res.status(500).json({ ok: false, error: 'Could not read content.' });
    }
  });

  app.put('/api/content/:key', requireAdmin, async (req, res) => {
    const key = req.params.key;
    if (!CONTENT_KEYS.has(key)) {
      return res.status(400).json({ ok: false, error: 'Unknown content key.' });
    }
    if (!req.body || !Object.hasOwn(req.body, 'data')) {
      return res.status(400).json({ ok: false, error: 'Missing data payload.' });
    }
    try {
      const expectedUpdatedAt =
        Object.hasOwn(req.body, 'expectedUpdatedAt') ? req.body.expectedUpdatedAt : undefined;
      const result = await db.setContent(key, req.body.data, expectedUpdatedAt);
      if (!result.ok && result.conflict) {
        return res.status(409).json({
          ok: false,
          conflict: true,
          error: 'This content was updated elsewhere. Reload before saving again.',
          currentUpdatedAt: result.currentUpdatedAt
        });
      }
      return res.json({ ok: true, key, updatedAt: result.updatedAt });
    } catch (err) {
      console.error(`Save content ${key} error:`, err);
      return res.status(500).json({ ok: false, error: 'Could not save content.' });
    }
  });

  // -----------------------------------------------------------------------
  // Consultations / Leads API (Visitor Insert-Only, Admin Read/Update/Delete)
  // -----------------------------------------------------------------------
  app.post('/api/consultations', submitLimiter, async (req, res) => {
    try {
      const body = req.body || {};
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim();
      const projectType = String(body.projectType || '').trim();
      if (!name || !email || !projectType) {
        return res.status(400).json({ ok: false, error: 'Name, email, and project type are required.' });
      }
      const record = {
        id: `req-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`,
        name: name.slice(0, 200),
        firm: String(body.firm || '').trim().slice(0, 200),
        email: email.slice(0, 200),
        phone: body.phone ? String(body.phone).trim().slice(0, 60) : undefined,
        projectType: projectType.slice(0, 200),
        slabArea: body.slabArea ? String(body.slabArea).trim().slice(0, 120) : undefined,
        targetDate: body.targetDate ? String(body.targetDate).trim().slice(0, 60) : undefined,
        notes: body.notes ? String(body.notes).trim().slice(0, 4000) : undefined,
        attachmentPath: body.attachmentPath ? String(body.attachmentPath).trim().slice(0, 400) : undefined,
        attachmentName: body.attachmentName ? String(body.attachmentName).trim().slice(0, 255) : undefined,
        attachmentSize: body.attachmentSize ? String(body.attachmentSize).trim().slice(0, 40) : undefined,
        // Always force status='new' on visitor submissions
        status: 'new',
        submittedAt: new Date().toISOString()
      };
      const saved = await db.insertConsultation(record);
      return res.status(201).json({ ok: true, record: saved });
    } catch (err) {
      console.error('Insert consultation error:', err);
      return res.status(500).json({ ok: false, error: 'Could not save your inquiry.' });
    }
  });

  app.get('/api/consultations', requireAdmin, async (_req, res) => {
    try {
      const items = await db.listConsultations();
      return res.json({ ok: true, items });
    } catch (err) {
      console.error('List consultations error:', err);
      return res.status(500).json({ ok: false, error: 'Could not load inquiries.' });
    }
  });

  app.patch('/api/consultations/:id', requireAdmin, async (req, res) => {
    const allowedStatuses = new Set(['new', 'reviewed', 'in-progress', 'completed']);
    const nextStatus = req.body?.status;
    if (nextStatus !== undefined && !allowedStatuses.has(nextStatus)) {
      return res.status(400).json({ ok: false, error: 'Invalid status.' });
    }
    try {
      const patch = {};
      if (nextStatus !== undefined) patch.status = nextStatus;
      if (typeof req.body?.notes === 'string') patch.notes = req.body.notes.slice(0, 4000);
      const updated = await db.updateConsultation(req.params.id, patch);
      if (!updated) return res.status(404).json({ ok: false, error: 'Inquiry not found.' });
      return res.json({ ok: true, record: updated });
    } catch (err) {
      console.error('Update consultation error:', err);
      return res.status(500).json({ ok: false, error: 'Could not update inquiry.' });
    }
  });

  app.delete('/api/consultations/:id', requireAdmin, async (req, res) => {
    try {
      const deleted = await db.deleteConsultation(req.params.id);
      if (!deleted) return res.status(404).json({ ok: false, error: 'Inquiry not found.' });
      return res.json({ ok: true });
    } catch (err) {
      console.error('Delete consultation error:', err);
      return res.status(500).json({ ok: false, error: 'Could not delete inquiry.' });
    }
  });

  // -----------------------------------------------------------------------
  // Public Media Uploads (Admin-Only Upload; Static Serve with nosniff)
  // -----------------------------------------------------------------------
  app.post('/api/media/upload', requireAdmin, (req, res) => {
    mediaUpload.single('file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        return res.status(400).json({ ok: false, error: uploadErr.message || 'Invalid file upload.' });
      }
      const file = req.file;
      if (!file) {
        return res.status(400).json({ ok: false, error: 'No file provided.' });
      }
      const ext = getExt(file.originalname);
      const mime = String(file.mimetype || '').toLowerCase();
      if (ext === 'svg' || mime === 'image/svg+xml') {
        return res.status(400).json({ ok: false, error: 'SVG uploads are blocked for security reasons. Please upload PNG, JPG, WebP, GIF, or PDF.' });
      }
      if (!ALLOWED_MEDIA_EXT.has(ext) || (mime && !ALLOWED_MEDIA_MIME.has(mime))) {
        return res.status(400).json({ ok: false, error: 'Unsupported file format. Allowed: JPG, PNG, WebP, GIF, PDF.' });
      }
      const maxBytes = ext === 'pdf' || mime === 'application/pdf' ? MAX_PDF_BYTES : MAX_IMAGE_BYTES;
      if (file.size > maxBytes) {
        return res.status(400).json({ ok: false, error: `File exceeds max size (${Math.round(maxBytes / (1024 * 1024))} MB).` });
      }
      try {
        const category = String(req.body?.category || 'general').toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'general';
        const datePrefix = new Date().toISOString().slice(0, 7);
        const safeBase = sanitizeBaseName(file.originalname, 'asset');
        const storedName = `${crypto.randomUUID()}-${safeBase}.${ext}`;
        const relPath = path.posix.join(category, datePrefix, storedName);
        const absDir = path.join(uploadDir, category, datePrefix);
        await fs.mkdir(absDir, { recursive: true });
        await fs.writeFile(path.join(absDir, storedName), file.buffer);

        const publicUrl = `/uploads/${relPath}`;
        const mediaId = `upload-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        const record = {
          id: mediaId,
          name: path.basename(file.originalname).replace(/\.[^/.]+$/, ''),
          storedName: relPath,
          url: publicUrl,
          mimeType: mime || (ext === 'pdf' ? 'application/pdf' : `image/${ext === 'jpg' ? 'jpeg' : ext}`),
          sizeBytes: file.size,
          size: formatSize(file.size),
          category,
          uploadedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        };
        await db.saveMedia(record);
        return res.status(201).json({
          ok: true,
          publicUrl,
          filePath: relPath,
          size: record.size,
          name: record.name,
          id: record.id
        });
      } catch (err) {
        console.error('Media upload error:', err);
        return res.status(500).json({ ok: false, error: 'Could not store uploaded file.' });
      }
    });
  });

  // -----------------------------------------------------------------------
  // Private Client Drawings Dropbox (Visitor Insert-Only, Admin Download-Only)
  // -----------------------------------------------------------------------
  app.post('/api/drawings/upload', submitLimiter, (req, res) => {
    drawingUpload.single('file')(req, res, async (uploadErr) => {
      if (uploadErr) {
        return res.status(400).json({ ok: false, error: uploadErr.message || 'Invalid attachment.' });
      }
      const file = req.file;
      if (!file) {
        return res.status(400).json({ ok: false, error: 'No attachment provided.' });
      }
      const ext = getExt(file.originalname);
      const mime = String(file.mimetype || '').toLowerCase();
      if (ext === 'svg' || mime === 'image/svg+xml' || !ALLOWED_DRAWING_EXT.has(ext)) {
        return res.status(400).json({ ok: false, error: 'Unsupported attachment format. Allowed: PDF, DWG, DXF, RVT, IFC, PNG, JPG.' });
      }
      if (file.size <= 0 || file.size > MAX_DRAWING_BYTES) {
        return res.status(400).json({ ok: false, error: 'Attachment must be between 1 byte and 15 MB.' });
      }
      try {
        const datePrefix = new Date().toISOString().slice(0, 7);
        const safeBase = sanitizeBaseName(file.originalname, 'drawing');
        const storedName = `${crypto.randomUUID()}-${safeBase}.${ext}`;
        const relPath = path.posix.join(datePrefix, storedName);
        const absDir = path.join(privateUploadDir, datePrefix);
        await fs.mkdir(absDir, { recursive: true });
        await fs.writeFile(path.join(absDir, storedName), file.buffer);

        return res.status(201).json({
          ok: true,
          path: relPath,
          fileName: path.basename(file.originalname),
          size: formatSize(file.size)
        });
      } catch (err) {
        console.error('Drawing upload error:', err);
        return res.status(500).json({ ok: false, error: 'Could not save drawing attachment.' });
      }
    });
  });

  app.get('/api/drawings/download', requireAdmin, async (req, res) => {
    const relPath = String(req.query?.path || '').trim();
    if (!relPath || relPath.includes('\0')) {
      return res.status(400).json({ ok: false, error: 'Invalid file path.' });
    }
    const resolved = path.resolve(privateUploadDir, relPath);
    const rootWithSep = privateUploadDir.endsWith(path.sep) ? privateUploadDir : `${privateUploadDir}${path.sep}`;
    if (!resolved.startsWith(rootWithSep)) {
      return res.status(403).json({ ok: false, error: 'Access denied.' });
    }
    try {
      await fs.access(resolved);
      const downloadName = path.basename(resolved).replace(/["\r\n]/g, '');
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.sendFile(resolved);
    } catch {
      return res.status(404).json({ ok: false, error: 'Attachment not found.' });
    }
  });

  // -----------------------------------------------------------------------
  // Dynamic Robots & Sitemap
  // -----------------------------------------------------------------------
  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send(`User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`);
  });

  app.get('/llms.txt', async (_req, res) => {
    const llmsPath = path.join(distDir, 'llms.txt');
    try {
      const content = await fs.readFile(llmsPath, 'utf8');
      return res.type('text/plain; charset=utf-8').send(content);
    } catch {
      return res.status(404).type('text/plain').send('llms.txt not found');
    }
  });

  app.get('/sitemap.xml', async (_req, res) => {
    const staticPaths = ['/', '/about-us', '/products', '/projects', '/knowledge', '/contact'];
    const urls = staticPaths.map((p) => `${siteUrl}${p}`);
    try {
      const projEntry = await db.getContent('projects');
      if (Array.isArray(projEntry?.data)) {
        for (const p of projEntry.data) {
          if (p && p._deleted !== true && (p.slug || p.id)) {
            urls.push(`${siteUrl}/projects/${encodeURIComponent(String(p.slug || p.id))}`);
          }
        }
      }
    } catch {
      // keep static paths
    }
    const unique = [...new Set(urls)];
    if (unique.length < 15) {
      try {
        const curatedXml = await fs.readFile(path.join(distDir, 'sitemap.xml'), 'utf8');
        if (curatedXml.includes('<urlset')) {
          return res.type('application/xml').send(curatedXml);
        }
      } catch {
        // fall through to generated urls
      }
    }
    const body = unique.map((u) => `  <url><loc>${escapeXml(u)}</loc></url>`).join('\n');
    res.type('application/xml').send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
    );
  });

  // -----------------------------------------------------------------------
  // Static Uploads & Frontend SPA
  // -----------------------------------------------------------------------
  app.use(
    '/uploads',
    express.static(uploadDir, {
      dotfiles: 'ignore',
      index: false,
      fallthrough: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
      }
    })
  );

  // Unknown API routes return clean JSON 404
  app.use('/api', (_req, res) => {
    res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  app.use(express.static(distDir, { dotfiles: 'ignore' }));

  app.get('*', async (req, res) => {
    const indexPath = path.join(distDir, 'index.html');
    try {
      let html = await fs.readFile(indexPath, 'utf8');
      const reqPath = req.path === '/' ? '/' : req.path.replace(/\/+$/, '');
      const prodParam = String(req.query?.product || req.query?.id || '').toLowerCase();
      let canonicalPath = reqPath;
      if (reqPath === '/products' && /^h[fk]-\d+$/.test(prodParam)) {
        const normalizedProd = prodParam.replace(/^hf-/, 'hk-');
        canonicalPath = `/products?product=${encodeURIComponent(normalizedProd)}`;
      }
      const canonicalUrl = `${siteUrl}${canonicalPath}`;
      html = html
        .replace(
          /<link rel="canonical" href="[^"]*"\s*\/?>/i,
          `<link rel="canonical" href="${escapeXml(canonicalUrl)}" />`
        )
        .replace(
          /<meta property="og:url" content="[^"]*"\s*\/?>/i,
          `<meta property="og:url" content="${escapeXml(canonicalUrl)}" />`
        );
      return res.type('html').send(html);
    } catch {
      return res.status(503).send('Frontend build not found. Run "npm run build" first.');
    }
  });

  app.locals.db = db;
  return { app, db };
}

// Start server when executed directly (node server.js) or by Phusion Passenger
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === __filename;
const isPassenger = Boolean(process.env.IN_PASSENGER);
if ((isDirectRun || isPassenger) && !globalThis.__hokiAppStarted) {
  globalThis.__hokiAppStarted = true;
  const port = Number(process.env.PORT || 3000);
  const host = isPassenger ? undefined : (process.env.HOST || '0.0.0.0');
  createApp()
    .then(({ app, db }) => {
      const onListen = () => {
        console.log(`HOKI server listening on port ${port} (db driver: ${db.driver})`);
      };
      if (host) app.listen(port, host, onListen);
      else app.listen(port, onListen);
    })
    .catch((err) => {
      console.error('Failed to start server:', err);
      process.exit(1);
    });
}
