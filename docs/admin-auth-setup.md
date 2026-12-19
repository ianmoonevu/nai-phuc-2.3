# Enable server-verified admin login & hardened storage

Do not deploy this branch until the Auth user is provisioned and `supabase/admin-access.sql` has been executed. No password, password hash, service-role key, or admin UUID is embedded in the website.

> **IMPORTANT — Password Rotation Required:** The legacy hardcoded admin password existed in public Git history. **Do NOT reuse it.** Create a brand-new strong password (at least 14+ random characters) in Supabase Authentication. Also consider switching the GitHub repository to **Private**.

## One-time Supabase setup

1. Open the existing project `gfawpkgundnsrqnzrltl` → **Authentication → Users → Add user → Create new user**.
2. Use your lowercase admin ID followed by `@admin.hokimetal.vn` as the email identifier (e.g., `admin@admin.hokimetal.vn` or a custom username like `hoki.owner@admin.hokimetal.vn`). Enter a **new strong password** privately in Supabase and enable **Auto Confirm**. This alias is used only for login; do not send invitation/reset mail to it. Do not add these values to GitHub or Vite environment variables.
3. Copy the new user's UUID. Replace `REPLACE_WITH_AUTH_USER_UUID` in `supabase/admin-access.sql` with it. Keep an export of existing policies before executing the script. It runs inside one transaction and changes access policies and storage bucket configuration only; it does not rewrite website content.
4. What `supabase/admin-access.sql` enforces:
   - Private allowlist `private.site_admins` + `public.is_site_admin()`.
   - Public read on catalog tables; **admin-only** insert/update/delete.
   - `consultation_requests` / `consultations`: **visitor insert-only** (forced `status = 'new'`); **admin-only** read/update/delete.
   - Public `media` bucket: raster images (`jpeg`, `png`, `webp`, `gif`) and `pdf` only (max 20 MB; `image/svg+xml` disabled to prevent stored XSS); admin-only write/delete.
   - Private `client-drawings` bucket (max 15 MB): visitor write-only dropbox for CAD/PDF attachments; **admin-only** read/download via signed URLs, update, and delete.
5. Coordinate the SQL and frontend deployment: the SQL closes anonymous editing immediately. Deploy this branch, rebuild on Tenten, and verify login, a small saved edit, image upload, PDF datasheet upload, backup export, logout, and a public form submission with a drawing attachment. Do not restore open-write policies as a login workaround.

## Deployment cleanup

Publish only the newly built `dist` output. Remove obsolete built JavaScript files from the public hosting output and purge any CDN cache so old credential-bearing assets are no longer served. Keep a content backup separately, outside the public web directory.
