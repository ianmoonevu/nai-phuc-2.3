# Tenten GMO Node.js Deployment Checklist (Self-Hosted — No Supabase Needed)

Web hiện đã tích hợp sẵn **Backend Node.js/Express (`server.js`)** với cơ chế lưu trữ kép:
- **Có cấu hình MySQL** (`DB_NAME`, `DB_USER` trong `.env`): tự động lưu vào **MySQL**.
- **Không cấu hình MySQL**: tự động lưu bền vững vào file atomic **`data/cms-store.json`** (không mất khi restart server).

## 1. Bảo mật trước khi chạy thật
- [ ] Chuyển repo GitHub sang **Private**.
- [ ] Tạo mật khẩu Admin mới thật mạnh (≥ 14 ký tự, **không** dùng lại mật khẩu cũ).
- [ ] Xác nhận mã `GTM-5TCPTXZ2` trong `index.html` là đúng container của bên anh.

## 2. Cấu hình biến môi trường `.env` trên Tenten
Copy `.env.example` thành `.env` trên server:
```env
NODE_ENV=production
PORT=3000
SITE_URL=https://hokimetal.vn
VITE_SITE_URL=https://hokimetal.vn
ADMIN_USERNAME=admin
ADMIN_PASSWORD=<mat-khau-manh-moi>
DATA_DIR=data
UPLOAD_DIR=uploads
PRIVATE_UPLOAD_DIR=private-uploads
# (Tùy chọn) Điền nếu dùng MySQL trên cPanel/Plesk:
# DB_HOST=localhost
# DB_PORT=3306
# DB_NAME=...
# DB_USER=...
# DB_PASSWORD=...
```
> Sau khi đăng nhập Admin thành công lần đầu, anh có thể đổi mật khẩu trực tiếp trong mục **Admin → System / Server & Password** và gỡ `ADMIN_PASSWORD` khỏi `.env`.

## 3. Cấu hình Node.js App trên Tenten (cPanel / Plesk)
- Node.js version: **20.x** (hoặc 22.x)
- Application mode: `production`
- Startup file: `server.js`
- Build command:
  ```bash
  npm install && npm run build
  ```
- Start command:
  ```bash
  npm start
  ```

## 4. Sao lưu định kỳ
Nhớ sao lưu 3 thành phần sau khi chuyển hosting hoặc backup:
1. Database MySQL (hoặc `data/cms-store.json`)
2. Thư mục `uploads/` (ảnh & PDF sản phẩm public)
3. Thư mục `private-uploads/` (bản vẽ CAD/PDF khách gửi)

## 5. Smoke Test sau khi Deploy
- [ ] Mở `https://<domain>/api/health` → trả về `{"ok":true,"database":true,"driver":"mysql"|"file",...}`.
- [ ] F5 trực tiếp trên `/`, `/products`, `/projects`, `/about-us`, `/contact`, `/admin` (không 404).
- [ ] Đăng nhập `/admin`, sửa thử Hotline/Email, mở trình duyệt ẩn danh (hoặc điện thoại) xác nhận thay đổi hiển thị ngay.
- [ ] Upload thử 1 ảnh PNG/JPG → URL ảnh bắt đầu bằng `/uploads/...` (không phải Base64).
- [ ] Gửi thử 1 form có đính kèm PDF → vào Admin thấy yêu cầu + bấm **Download Drawing** tải được file.
- [ ] Restart Node.js App → xác nhận mọi chỉnh sửa & yêu cầu khách hàng vẫn còn nguyên.
