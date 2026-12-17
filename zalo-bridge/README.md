# F3DN #25152 — Zalo Webhook Bridge (Chạy nền 24/7 trên VPS `25152.vn`)

Cầu nối nhận Webhook từ **Bot Nhắc Deadline** (`https://25152.vn/#/team`) và tự động bắn tin nhắn Zalo kèm **`@tag` xanh từng thành viên** trong nhóm `F3DN.43_Thông báo chung` (hoặc inbox cá nhân), dùng 1 nick Zalo phụ đặt tên **"F3DN Bot #25152"**.

---

## Cách A (Không cần mật khẩu VPS — Miễn phí 24/7): Deploy trên Render.com (~2 phút)

1. Vào https://dashboard.render.com → **New + → Web Service** → chọn repo `f3dn-25152-website`.
2. Điền cấu hình:
   - **Name:** `f3dn-zalo-bridge`
   - **Root Directory:** `zalo-bridge`
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** `Free`
3. Thêm Environment Variable:
   - `ZALO_WEBHOOK_SECRET` = `f3dn-25152-secret` *(hoặc chuỗi bí mật riêng của bạn)*
4. Bấm **Create Web Service** → đợi ~1 phút lấy URL dạng `https://f3dn-zalo-bridge.onrender.com`.
5. **Quét QR 1 lần bằng nick phụ *"F3DN Bot #25152"*:**
   - Mở `https://f3dn-zalo-bridge.onrender.com/zalo-hook/qr?secret=f3dn-25152-secret` → quét QR.
   - Sau khi hiện **✅ Zalo Bot đã đăng nhập thành công**, bấm link **Copy chuỗi `ZALO_SESSION_JSON`** → dán vào Environment Variable **`ZALO_SESSION_JSON`** trên Render → Save! *(Từ giờ Render có restart cũng tự đăng nhập lại mãi mãi!)*
6. *(Mẹo chống ngủ gói Free)* Tạo 1 monitor miễn phí trên **UptimeRobot** ping `https://f3dn-zalo-bridge.onrender.com/zalo-hook/health` mỗi 10 phút.
7. Dán `https://f3dn-zalo-bridge.onrender.com/zalo-hook` và Secret vào **cả `25152.vn/#/team` lẫn `f3dn-25152-website.vercel.app/#/team`**!

---

## Cách B: Cài đặt 1 lần trên VPS `25152.vn` (mất ~3 phút)

### 1. Cập nhật code mới nhất & cài thư viện cho `zalo-bridge`
```bash
sudo bash /opt/f3dn/deploy/update.sh
cd /opt/f3dn/zalo-bridge
sudo -u f3dn npm install --omit=dev
```

### 2. Thêm `ZALO_WEBHOOK_SECRET` vào `/opt/f3dn/.env`
```bash
echo 'ZALO_WEBHOOK_SECRET=f3dn-25152-secret' | sudo tee -a /opt/f3dn/.env
```
*(Bạn nên đổi `f3dn-25152-secret` thành một chuỗi bí mật riêng của đội!)*

### 3. Thêm 1 block Nginx cho `/zalo-hook` trên `25152.vn`
Mở `/etc/nginx/sites-available/25152.vn` và thêm đoạn này ngay dưới `location /api/`:
```nginx
    location /zalo-hook {
        proxy_pass http://127.0.0.1:3456;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Real-IP $remote_addr;
    }
```
Sau đó kiểm tra & reload Nginx:
```bash
sudo nginx -t && sudo systemctl reload nginx
```

### 4. Bật systemd service chạy nền 24/7
```bash
sudo cp /opt/f3dn/zalo-bridge/f3dn-zalo-bridge.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now f3dn-zalo-bridge
```

### 5. Quét QR đăng nhập bằng nick phụ **"F3DN Bot #25152"** (chỉ cần làm 1 lần!)
- Mở trình duyệt trên điện thoại/máy tính vào:
  `https://25152.vn/zalo-hook/qr?secret=<ZALO_WEBHOOK_SECRET>`
- Dùng **nick Zalo phụ "F3DN Bot #25152"** quét mã QR hiện trên màn hình!
- Session sẽ tự lưu vào `/opt/f3dn/zalo-bridge/session.json` (`chmod 600`) — sau này VPS khởi động lại sẽ tự đăng nhập mà không cần quét QR lại.
- Mở `https://25152.vn/zalo-hook/ids?secret=<ZALO_WEBHOOK_SECRET>` để xem nhanh toàn bộ `userId` bạn bè & `group:<ID>` của các nhóm!

### 6. Dán vào `https://25152.vn/#/team` → tab **Bot Nhắc Deadline**
- **Zalo Webhook URL:** `https://25152.vn/zalo-hook`
- **Webhook Secret:** `<ZALO_WEBHOOK_SECRET>`
- Dán **Group ID** (`6977267660335643243`) + `userId` từng thành viên để Zalo `@tag` xanh từng bạn trong nhóm → **Lưu** → Xong!
