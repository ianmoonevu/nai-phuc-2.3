import fs from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';

function nowIso() {
  return new Date().toISOString();
}

function safeJsonParse(raw, fallback = null) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function toMySqlDateTime(iso) {
  const d = new Date(iso);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function emptyFileState() {
  return {
    version: 1,
    admins: [],
    sessions: {},
    content: {},
    consultations: [],
    media: []
  };
}

/**
 * Atomic JSON file-backed database for zero-config hosting and local dev.
 * Serializes writes through a queue and writes to a temp file before renaming.
 */
async function createFileDatabase({ dataDir }) {
  await fs.mkdir(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'cms-store.json');

  let state = emptyFileState();
  try {
    const raw = await fs.readFile(dbPath, 'utf8');
    const parsed = safeJsonParse(raw, null);
    if (parsed && typeof parsed === 'object') {
      state = {
        ...emptyFileState(),
        ...parsed,
        admins: Array.isArray(parsed.admins) ? parsed.admins : [],
        sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
        content: parsed.content && typeof parsed.content === 'object' ? parsed.content : {},
        consultations: Array.isArray(parsed.consultations) ? parsed.consultations : [],
        media: Array.isArray(parsed.media) ? parsed.media : []
      };
    }
  } catch (err) {
    if (err?.code !== 'ENOENT') throw err;
  }

  let writeChain = Promise.resolve();
  const persist = () => {
    const snapshot = JSON.stringify(state, null, 2);
    const run = async () => {
      await fs.mkdir(dataDir, { recursive: true });
      const tmp = `${dbPath}.${process.pid}.${Date.now()}-${Math.random().toString(36).slice(2, 8)}.tmp`;
      await fs.writeFile(tmp, snapshot, 'utf8');
      await fs.rename(tmp, dbPath);
    };
    writeChain = writeChain.then(run, run);
    return writeChain;
  };

  // Ensure file exists on startup for clarity/backups
  await persist();

  return {
    driver: 'file',
    dbPath,
    async ping() {
      return true;
    },
    async close() {
      await writeChain;
    },
    async countAdmins() {
      return state.admins.length;
    },
    async getAdminByUsername(username) {
      return state.admins.find((a) => a.username === username) || null;
    },
    async createAdmin(username, passwordHash) {
      const existing = state.admins.find((a) => a.username === username);
      if (existing) return existing;
      const admin = {
        id: state.admins.reduce((max, a) => Math.max(max, Number(a.id) || 0), 0) + 1,
        username,
        password_hash: passwordHash,
        created_at: nowIso(),
        updated_at: nowIso()
      };
      state.admins.push(admin);
      await persist();
      return admin;
    },
    async updateAdminPassword(username, passwordHash) {
      const admin = state.admins.find((a) => a.username === username);
      if (!admin) return false;
      admin.password_hash = passwordHash;
      admin.updated_at = nowIso();
      await persist();
      return true;
    },
    async createSession(tokenHash, adminId, username, expiresAtIso) {
      state.sessions[tokenHash] = {
        token_hash: tokenHash,
        admin_id: adminId,
        username,
        expires_at: expiresAtIso,
        created_at: nowIso()
      };
      await persist();
    },
    async getSession(tokenHash) {
      const sess = state.sessions[tokenHash];
      if (!sess) return null;
      if (new Date(sess.expires_at).getTime() <= Date.now()) {
        delete state.sessions[tokenHash];
        await persist();
        return null;
      }
      return sess;
    },
    async deleteSession(tokenHash) {
      if (tokenHash in state.sessions) {
        delete state.sessions[tokenHash];
        await persist();
      }
    },
    async pruneExpiredSessions() {
      const now = Date.now();
      let removed = false;
      for (const [k, v] of Object.entries(state.sessions)) {
        if (!v?.expires_at || new Date(v.expires_at).getTime() <= now) {
          delete state.sessions[k];
          removed = true;
        }
      }
      if (removed) await persist();
    },
    async getContent(key) {
      const entry = state.content[key];
      if (!entry) return null;
      return { key, data: structuredClone(entry.data), updatedAt: entry.updatedAt };
    },
    async getAllContent() {
      const out = {};
      for (const [key, entry] of Object.entries(state.content)) {
        out[key] = { data: structuredClone(entry.data), updatedAt: entry.updatedAt };
      }
      return out;
    },
    async setContent(key, data, expectedUpdatedAt) {
      const current = state.content[key];
      if (expectedUpdatedAt !== undefined && expectedUpdatedAt !== null) {
        const currentRev = current?.updatedAt ?? null;
        if (currentRev !== expectedUpdatedAt) {
          return { ok: false, conflict: true, currentUpdatedAt: currentRev };
        }
      }
      const updatedAt = nowIso();
      // Ensure updatedAt strictly changes even for sub-millisecond back-to-back writes
      const finalUpdatedAt = current?.updatedAt === updatedAt
        ? new Date(Date.parse(updatedAt) + 1).toISOString()
        : updatedAt;
      state.content[key] = { data: structuredClone(data), updatedAt: finalUpdatedAt };
      await persist();
      return { ok: true, updatedAt: finalUpdatedAt };
    },
    async listConsultations() {
      return [...state.consultations]
        .sort((a, b) => String(b.submittedAt || '').localeCompare(String(a.submittedAt || '')))
        .map((c) => structuredClone(c));
    },
    async insertConsultation(record) {
      const copy = structuredClone(record);
      state.consultations.unshift(copy);
      await persist();
      return structuredClone(copy);
    },
    async updateConsultation(id, patch) {
      const idx = state.consultations.findIndex((c) => c.id === id);
      if (idx < 0) return null;
      const updated = { ...state.consultations[idx], ...structuredClone(patch), id };
      state.consultations[idx] = updated;
      await persist();
      return structuredClone(updated);
    },
    async deleteConsultation(id) {
      const before = state.consultations.length;
      state.consultations = state.consultations.filter((c) => c.id !== id);
      if (state.consultations.length === before) return false;
      await persist();
      return true;
    },
    async listMedia() {
      return state.media.map((m) => structuredClone(m));
    },
    async saveMedia(record) {
      const idx = state.media.findIndex((m) => m.id === record.id);
      if (idx >= 0) state.media[idx] = structuredClone(record);
      else state.media.unshift(structuredClone(record));
      await persist();
      return structuredClone(record);
    },
    async deleteMedia(id) {
      const before = state.media.length;
      state.media = state.media.filter((m) => m.id !== id);
      if (state.media.length === before) return false;
      await persist();
      return true;
    }
  };
}

/**
 * MySQL-backed database for Tenten cPanel / Plesk production environments.
 */
async function createMySqlDatabase(env) {
  const pool = mysql.createPool({
    host: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER,
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME,
    waitForConnections: true,
    connectionLimit: Number(env.DB_POOL_SIZE || 10),
    queueLimit: 0,
    charset: 'utf8mb4'
  });

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS admins (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      username VARCHAR(100) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash CHAR(64) PRIMARY KEY,
      admin_id BIGINT UNSIGNED NOT NULL,
      username VARCHAR(100) NOT NULL,
      expires_at DATETIME NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      INDEX idx_sessions_expires (expires_at),
      CONSTRAINT fk_admin_sessions_admin FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS site_content (
      content_key VARCHAR(100) PRIMARY KEY,
      content_json LONGTEXT NOT NULL,
      updated_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS consultation_requests (
      id VARCHAR(120) PRIMARY KEY,
      payload_json LONGTEXT NOT NULL,
      status VARCHAR(40) NOT NULL DEFAULT 'new',
      submitted_at VARCHAR(40) NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_consultation_status (status),
      INDEX idx_consultation_submitted_at (submitted_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS media_uploads (
      id VARCHAR(120) PRIMARY KEY,
      original_name VARCHAR(255) NOT NULL,
      stored_name VARCHAR(255) NOT NULL,
      url VARCHAR(500) NOT NULL,
      mime_type VARCHAR(100) NOT NULL,
      size_bytes BIGINT UNSIGNED NOT NULL,
      category VARCHAR(50) NOT NULL DEFAULT 'general',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  return {
    driver: 'mysql',
    async ping() {
      await pool.execute('SELECT 1');
      return true;
    },
    async close() {
      await pool.end();
    },
    async countAdmins() {
      const [rows] = await pool.execute('SELECT COUNT(*) AS cnt FROM admins');
      return Number(rows?.[0]?.cnt || 0);
    },
    async getAdminByUsername(username) {
      const [rows] = await pool.execute('SELECT id, username, password_hash FROM admins WHERE username = ? LIMIT 1', [username]);
      return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
    },
    async createAdmin(username, passwordHash) {
      await pool.execute('INSERT IGNORE INTO admins (username, password_hash) VALUES (?, ?)', [username, passwordHash]);
      return this.getAdminByUsername(username);
    },
    async updateAdminPassword(username, passwordHash) {
      const [result] = await pool.execute('UPDATE admins SET password_hash = ? WHERE username = ?', [passwordHash, username]);
      return Number(result?.affectedRows || 0) > 0;
    },
    async createSession(tokenHash, adminId, username, expiresAtIso) {
      await pool.execute(
        'INSERT INTO admin_sessions (token_hash, admin_id, username, expires_at) VALUES (?, ?, ?, ?)',
        [tokenHash, adminId, username, toMySqlDateTime(expiresAtIso)]
      );
    },
    async getSession(tokenHash) {
      const [rows] = await pool.execute(
        'SELECT token_hash, admin_id, username, expires_at FROM admin_sessions WHERE token_hash = ? LIMIT 1',
        [tokenHash]
      );
      if (!Array.isArray(rows) || rows.length === 0) return null;
      const row = rows[0];
      const expiresMs = new Date(`${String(row.expires_at).replace(' ', 'T')}Z`).getTime();
      if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
        await this.deleteSession(tokenHash);
        return null;
      }
      return {
        token_hash: row.token_hash,
        admin_id: row.admin_id,
        username: row.username,
        expires_at: new Date(expiresMs).toISOString()
      };
    },
    async deleteSession(tokenHash) {
      await pool.execute('DELETE FROM admin_sessions WHERE token_hash = ?', [tokenHash]);
    },
    async pruneExpiredSessions() {
      await pool.execute('DELETE FROM admin_sessions WHERE expires_at <= UTC_TIMESTAMP()');
    },
    async getContent(key) {
      const [rows] = await pool.execute(
        'SELECT content_key, content_json, updated_at FROM site_content WHERE content_key = ? LIMIT 1',
        [key]
      );
      if (!Array.isArray(rows) || rows.length === 0) return null;
      return {
        key: rows[0].content_key,
        data: safeJsonParse(rows[0].content_json, null),
        updatedAt: rows[0].updated_at
      };
    },
    async getAllContent() {
      const [rows] = await pool.execute('SELECT content_key, content_json, updated_at FROM site_content');
      const out = {};
      for (const row of rows || []) {
        out[row.content_key] = {
          data: safeJsonParse(row.content_json, null),
          updatedAt: row.updated_at
        };
      }
      return out;
    },
    async setContent(key, data, expectedUpdatedAt) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [rows] = await conn.execute(
          'SELECT updated_at FROM site_content WHERE content_key = ? FOR UPDATE',
          [key]
        );
        const currentRev = Array.isArray(rows) && rows.length > 0 ? rows[0].updated_at : null;
        if (expectedUpdatedAt !== undefined && expectedUpdatedAt !== null && currentRev !== expectedUpdatedAt) {
          await conn.rollback();
          return { ok: false, conflict: true, currentUpdatedAt: currentRev };
        }
        const candidate = nowIso();
        const updatedAt = currentRev === candidate ? new Date(Date.parse(candidate) + 1).toISOString() : candidate;
        await conn.execute(
          `INSERT INTO site_content (content_key, content_json, updated_at)
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE content_json = VALUES(content_json), updated_at = VALUES(updated_at)`,
          [key, JSON.stringify(data), updatedAt]
        );
        await conn.commit();
        return { ok: true, updatedAt };
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },
    async listConsultations() {
      const [rows] = await pool.execute(
        'SELECT payload_json FROM consultation_requests ORDER BY submitted_at DESC'
      );
      return (rows || []).map((r) => safeJsonParse(r.payload_json, null)).filter(Boolean);
    },
    async insertConsultation(record) {
      await pool.execute(
        'INSERT INTO consultation_requests (id, payload_json, status, submitted_at) VALUES (?, ?, ?, ?)',
        [record.id, JSON.stringify(record), record.status || 'new', record.submittedAt || nowIso()]
      );
      return structuredClone(record);
    },
    async updateConsultation(id, patch) {
      const [rows] = await pool.execute(
        'SELECT payload_json FROM consultation_requests WHERE id = ? LIMIT 1',
        [id]
      );
      if (!Array.isArray(rows) || rows.length === 0) return null;
      const current = safeJsonParse(rows[0].payload_json, { id });
      const updated = { ...current, ...patch, id };
      await pool.execute(
        'UPDATE consultation_requests SET payload_json = ?, status = ? WHERE id = ?',
        [JSON.stringify(updated), updated.status || 'new', id]
      );
      return updated;
    },
    async deleteConsultation(id) {
      const [result] = await pool.execute('DELETE FROM consultation_requests WHERE id = ?', [id]);
      return Number(result?.affectedRows || 0) > 0;
    },
    async listMedia() {
      const [rows] = await pool.execute('SELECT id, original_name, url, size_bytes, category, created_at FROM media_uploads ORDER BY created_at DESC');
      return (rows || []).map((r) => ({
        id: r.id,
        name: r.original_name,
        url: r.url,
        size: `${Math.max(1, Math.round(Number(r.size_bytes || 0) / 1024))} KB`,
        category: r.category,
        uploadedAt: r.created_at
      }));
    },
    async saveMedia(record) {
      await pool.execute(
        `INSERT INTO media_uploads (id, original_name, stored_name, url, mime_type, size_bytes, category)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE original_name = VALUES(original_name), url = VALUES(url)`,
        [
          record.id,
          record.name || 'asset',
          record.storedName || record.id,
          record.url,
          record.mimeType || 'application/octet-stream',
          Number(record.sizeBytes || 0),
          record.category || 'general'
        ]
      );
      return structuredClone(record);
    },
    async deleteMedia(id) {
      const [result] = await pool.execute('DELETE FROM media_uploads WHERE id = ?', [id]);
      return Number(result?.affectedRows || 0) > 0;
    }
  };
}

export async function createDatabase(options = {}) {
  const env = options.env || process.env;
  const forceFile = options.forceDriver === 'file';
  if (!forceFile && env.DB_NAME && env.DB_USER) {
    return createMySqlDatabase(env);
  }
  const dataDir = path.resolve(options.dataDir || env.DATA_DIR || 'data');
  return createFileDatabase({ dataDir });
}
