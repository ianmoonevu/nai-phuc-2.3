# Tenten GMO Vibe Code Deployment Checklist

Follow these steps before switching production traffic live:

## 1. Repository & Credentials Security
- [ ] Switch GitHub repo to **Private** (recommended).
- [ ] Do **NOT** reuse the old hardcoded password from Git history.
- [ ] Confirm `GTM-5TCPTXZ2` in `index.html` is your active Google Tag Manager container (or replace it before building).

## 2. Supabase One-Time Hardening (`gfawpkgundnsrqnzrltl`)
- [ ] Create your Admin user under **Authentication → Users** using `<your-id>@admin.hokimetal.vn`, a **new strong password**, and **Auto Confirm** enabled.
- [ ] Copy that user's **UUID** into `supabase/admin-access.sql` (replacing `REPLACE_WITH_AUTH_USER_UUID`).
- [ ] Run `supabase/admin-access.sql` in **Supabase → SQL Editor** and verify it commits cleanly.
- [ ] Confirm in **Storage** that:
  - `media` bucket is public and excludes `image/svg+xml`.
  - `client-drawings` bucket is **private** (`public = false`).

## 3. Tenten GMO Vibe Code Environment Variables
Set these before running the production build:
- `VITE_SITE_URL=https://hokimetal.vn` (or your final HTTPS domain)
- `VITE_SUPABASE_URL=https://gfawpkgundnsrqnzrltl.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<your anon public key>`

## 4. Build & Deploy
- [ ] Build command: `npm run build` (runs `vite build && tsx scripts/generate-sitemap.ts`).
- [ ] Ensure the Tenten build environment can reach `VITE_SUPABASE_URL` so `dist/sitemap.xml` and `dist/robots.txt` are generated cleanly.
- [ ] Publish **only** the contents of `dist/` (removing any stale old `assets/*.js` files from the web root).
- [ ] Confirm `dist/.htaccess` is deployed (provides SPA fallback, security headers, `Options -Indexes`, and dotfile blocking).

## 5. Post-Deploy Smoke Test
- [ ] Direct visit & refresh (`F5`) on `/`, `/products`, `/projects`, `/about-us`, `/contact`, `/admin` (no 404s).
- [ ] Check HTTP response headers include `X-Content-Type-Options: nosniff` and `X-Frame-Options: SAMEORIGIN`.
- [ ] Check social preview image loads at `https://<your-domain>/images/og-preview.png`.
- [ ] Log in to `/admin` with your new Supabase Auth account.
- [ ] Make a small test edit in **Branding / Hotline / Contact Email** → refresh page → confirm it persists across browsers.
- [ ] Upload a test PNG/JPG image in Media Library and verify it loads from Supabase Storage (not Base64).
- [ ] Test **Consultation Modal** + attach a small PDF → verify success message appears and the lead + **Download Drawing** button show up in Admin Dashboard.
- [ ] Test **Export CSV** in Admin Dashboard and open in Excel (verify Vietnamese/English characters display correctly).
- [ ] Log out of `/admin` and verify anonymous visitors cannot read `consultation_requests` or download from `client-drawings`.
