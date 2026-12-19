import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server.js';

async function startTempServer(dirs, envOverrides = {}) {
  const { app, db } = await createApp({
    dataDir: dirs.dataDir,
    uploadDir: dirs.uploadDir,
    privateUploadDir: dirs.privateUploadDir,
    distDir: dirs.distDir,
    forceDriver: 'file',
    loginRateLimitMax: 100,
    submitRateLimitMax: 100,
    env: {
      NODE_ENV: 'test',
      COOKIE_SECURE: 'false',
      ADMIN_USERNAME: 'owner',
      ADMIN_PASSWORD: 'TestStrongPassword!2026',
      SITE_URL: 'https://hokimetal.vn',
      ...envOverrides
    }
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return {
    baseUrl,
    db,
    close: async () => {
      await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
      await db.close();
    }
  };
}

test('full self-hosted backend lifecycle: auth, RBAC, uploads, optimistic lock, and restart persistence', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'hoki-srv-'));
  const dirs = {
    dataDir: path.join(tmpRoot, 'data'),
    uploadDir: path.join(tmpRoot, 'uploads'),
    privateUploadDir: path.join(tmpRoot, 'private-uploads'),
    distDir: path.join(tmpRoot, 'dist')
  };
  await fs.mkdir(dirs.distDir, { recursive: true });
  await fs.writeFile(path.join(dirs.distDir, 'index.html'), '<html><body>HOKI</body></html>', 'utf8');

  let srv = await startTempServer(dirs);
  try {
    // 1. Health check
    const health = await (await fetch(`${srv.baseUrl}/api/health`)).json();
    assert.equal(health.ok, true);
    assert.equal(health.database, true);
    assert.equal(health.driver, 'file');
    assert.equal(health.authenticated, false);

    // 2. Unauthenticated admin endpoints must reject with 401
    for (const [method, url] of [
      ['PUT', '/api/content/branding'],
      ['GET', '/api/consultations'],
      ['PATCH', '/api/consultations/fake'],
      ['DELETE', '/api/consultations/fake'],
      ['POST', '/api/media/upload'],
      ['GET', '/api/drawings/download?path=foo/bar.pdf'],
      ['POST', '/api/auth/change-password']
    ]) {
      const r = await fetch(`${srv.baseUrl}${url}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'GET' ? undefined : JSON.stringify({ data: {} })
      });
      assert.equal(r.status, 401, `${method} ${url} should return 401`);
    }

    // 3. Visitor can upload a PDF drawing (SVG blocked)
    const badSvgForm = new FormData();
    badSvgForm.append('file', new Blob(['<svg><script>alert(1)</script></svg>'], { type: 'image/svg+xml' }), 'evil.svg');
    const badDraw = await fetch(`${srv.baseUrl}/api/drawings/upload`, { method: 'POST', body: badSvgForm });
    assert.equal(badDraw.status, 400);

    const pdfForm = new FormData();
    pdfForm.append('file', new Blob(['%PDF-1.4 test drawing'], { type: 'application/pdf' }), 'slab-plan.pdf');
    const okDraw = await fetch(`${srv.baseUrl}/api/drawings/upload`, { method: 'POST', body: pdfForm });
    assert.equal(okDraw.status, 201);
    const drawJson = await okDraw.json();
    assert.ok(drawJson.path.endsWith('.pdf'));

    // 4. Visitor submits consultation with forged status='completed' -> server forces status='new'
    const leadRes = await fetch(`${srv.baseUrl}/api/consultations`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Nguyen Van Test',
        firm: 'Test EPC',
        email: 'test@epc.vn',
        projectType: 'Industrial Flooring',
        status: 'completed',
        attachmentPath: drawJson.path,
        attachmentName: drawJson.fileName,
        attachmentSize: drawJson.size
      })
    });
    assert.equal(leadRes.status, 201);
    const leadJson = await leadRes.json();
    assert.equal(leadJson.record.status, 'new');
    const leadId = leadJson.record.id;

    // 5. Wrong password fails
    const badLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'wrong-password' })
    });
    assert.equal(badLogin.status, 401);

    // 6. Valid Admin login issues HttpOnly cookie
    const loginRes = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'TestStrongPassword!2026' })
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get('set-cookie');
    assert.ok(setCookie?.includes('HttpOnly'));
    const cookie = setCookie.split(';')[0];

    // 7. Admin reads lead & downloads private drawing; traversal attempt blocked
    const listRes = await fetch(`${srv.baseUrl}/api/consultations`, { headers: { Cookie: cookie } });
    assert.equal(listRes.status, 200);
    const listJson = await listRes.json();
    assert.equal(listJson.items.length, 1);
    assert.equal(listJson.items[0].id, leadId);

    const dlRes = await fetch(
      `${srv.baseUrl}/api/drawings/download?path=${encodeURIComponent(drawJson.path)}`,
      { headers: { Cookie: cookie } }
    );
    assert.equal(dlRes.status, 200);
    assert.ok((await dlRes.text()).includes('%PDF-1.4'));

    const travRes = await fetch(
      `${srv.baseUrl}/api/drawings/download?path=${encodeURIComponent('../data/cms-store.json')}`,
      { headers: { Cookie: cookie } }
    );
    assert.equal(travRes.status, 403);

    // 8. Admin uploads PNG media (SVG rejected) and serves from /uploads/*
    const badMedia = new FormData();
    badMedia.append('file', new Blob(['<svg/>'], { type: 'image/svg+xml' }), 'bad.svg');
    const badMediaRes = await fetch(`${srv.baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: { Cookie: cookie },
      body: badMedia
    });
    assert.equal(badMediaRes.status, 400);

    const pngBytes = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const okMedia = new FormData();
    okMedia.append('category', 'products');
    okMedia.append('file', new Blob([pngBytes], { type: 'image/png' }), 'fiber.png');
    const okMediaRes = await fetch(`${srv.baseUrl}/api/media/upload`, {
      method: 'POST',
      headers: { Cookie: cookie },
      body: okMedia
    });
    assert.equal(okMediaRes.status, 201);
    const mediaJson = await okMediaRes.json();
    assert.ok(mediaJson.publicUrl.startsWith('/uploads/products/'));
    const staticRes = await fetch(`${srv.baseUrl}${mediaJson.publicUrl}`);
    assert.equal(staticRes.status, 200);
    assert.equal(staticRes.headers.get('x-content-type-options'), 'nosniff');

    // 9. Admin saves branding & tests optimistic lock 409 on about
    const saveBrand = await fetch(`${srv.baseUrl}/api/content/branding`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ data: { hotlinePhone: '0999 888 777', contactEmail: 'sales@hokimetal.vn' } })
    });
    assert.equal(saveBrand.status, 200);

    const saveAbout1 = await fetch(`${srv.baseUrl}/api/content/about`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ data: { title: 'V1' }, expectedUpdatedAt: null })
    });
    assert.equal(saveAbout1.status, 200);
    const { updatedAt: rev1 } = await saveAbout1.json();

    const saveAboutConflict = await fetch(`${srv.baseUrl}/api/content/about`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ data: { title: 'Stale' }, expectedUpdatedAt: '2000-01-01T00:00:00.000Z' })
    });
    assert.equal(saveAboutConflict.status, 409);

    const saveAbout2 = await fetch(`${srv.baseUrl}/api/content/about`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ data: { title: 'V2' }, expectedUpdatedAt: rev1 })
    });
    assert.equal(saveAbout2.status, 200);

    // 10. Change admin password
    const pwRes = await fetch(`${srv.baseUrl}/api/auth/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ currentPassword: 'TestStrongPassword!2026', newPassword: 'RotatedStrongPassword!2026' })
    });
    assert.equal(pwRes.status, 200);

    // 11. SHUT DOWN AND RESTART SERVER — verify full persistence across restart!
    await srv.close();
    srv = await startTempServer(dirs);

    const brandAfter = await (await fetch(`${srv.baseUrl}/api/content/branding`)).json();
    assert.equal(brandAfter.data.hotlinePhone, '0999 888 777');
    assert.equal(brandAfter.data.contactEmail, 'sales@hokimetal.vn');

    const aboutAfter = await (await fetch(`${srv.baseUrl}/api/content/about`)).json();
    assert.equal(aboutAfter.data.title, 'V2');

    // Old password must fail after restart; new password must work!
    const oldPwLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'TestStrongPassword!2026' })
    });
    assert.equal(oldPwLogin.status, 401);

    const newPwLogin = await fetch(`${srv.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'owner', password: 'RotatedStrongPassword!2026' })
    });
    assert.equal(newPwLogin.status, 200);
    const cookie2 = newPwLogin.headers.get('set-cookie').split(';')[0];

    const leadsAfter = await (await fetch(`${srv.baseUrl}/api/consultations`, { headers: { Cookie: cookie2 } })).json();
    assert.equal(leadsAfter.items.length, 1);
    assert.equal(leadsAfter.items[0].email, 'test@epc.vn');
  } finally {
    await srv.close();
    await fs.rm(tmpRoot, { recursive: true, force: true });
  }
});
