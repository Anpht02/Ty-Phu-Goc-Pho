# Tỷ Phú Góc Phố & Ngõ Ma

Game Cờ Tỷ Phú không nạp.

Game web chơi được trên điện thoại, làm theo `ty_phu_goc_pho_idea.md`.
Node.js + TypeScript + Express + React (Vite) + Three.js + PostgreSQL (Neon).

## Chạy trên máy

Cần Node.js 22 trở lên. Chạy bằng PowerShell:

```powershell
npm install
```

```powershell
npm run dev
```

Mở http://localhost:5173.

Khi chưa cấu hình gì:

- Dữ liệu lưu ở Postgres nhúng (PGlite) trong `.data/`.
- Mã xác nhận **in ra cửa sổ đang chạy server** (dòng `[DEV MAIL]`), không gửi mail thật.

## Cấu hình Neon và Gmail

Chép `.env.example` thành `.env` (nếu chưa có) rồi điền. Không đưa file `.env` lên git.

### Neon (PostgreSQL)

1. Vào https://console.neon.tech, tạo project.
2. Bấm **Connect**, chép connection string vào `DATABASE_URL`.

Bảng được tạo tự động khi server khởi động. Dữ liệu chơi thử trong `.data/` không được chuyển sang Neon.

### Gmail (gửi mã xác nhận)

1. Bật **xác minh 2 bước** cho tài khoản Google dùng để gửi mail.
2. Tạo **App Password** tại https://myaccount.google.com/apppasswords.
3. Điền `GMAIL_USER` (địa chỉ Gmail) và `GMAIL_APP_PASSWORD` (mã 16 ký tự).

Khởi động lại server. Log sẽ hiện `Database: PostgreSQL` và `Mail: Gmail (...)`.

## Chơi trên điện thoại

### Cùng mạng Wi-Fi (thử nhanh)

Chạy `npm run dev`, mở trên điện thoại địa chỉ ở dòng `Phone (same Wi-Fi): http://...:5173`.
Nếu không vào được, cho phép Node.js trong Windows Firewall (mạng Private).

Đường này là http không mã hoá, chỉ dùng trong mạng nhà bạn.

## Deploy lên Vercel

Gói Hobby miễn phí, chỉ cho mục đích **cá nhân / phi thương mại**
([điều khoản](https://vercel.com/legal/terms)). Gửi mã qua Gmail vẫn chạy được vì Vercel chỉ chặn cổng 25
([tài liệu](https://vercel.com/kb/guide/serverless-functions-and-smtp)).

`vercel.json` đã cấu hình sẵn: giao diện phục vụ từ CDN, mọi request `/api/*` vào một function (`api/index.ts`),
chạy ở Singapore (`sin1`).

### 1. Chuẩn bị

- Tạo project Neon ở region **Singapore** để gần function. Khi bấm **Connect**, bật **Connection pooling**
  và chép connection string đó.
- Tạo Gmail App Password (xem mục trên).

### 2. Đưa code lên

Cách A, qua GitHub: đưa project lên một repo, rồi trên https://vercel.com chọn **Add New > Project** và import repo.

Cách B, không cần GitHub, chạy trong thư mục project:

```powershell
npx vercel login
```

```powershell
npx vercel
```

### 3. Khai báo biến môi trường

Trong project trên Vercel: **Settings > Environment Variables**, thêm:

| Tên | Giá trị |
|---|---|
| `DATABASE_URL` | connection string Neon (bản pooled) |
| `GMAIL_USER` | địa chỉ Gmail gửi mã |
| `GMAIL_APP_PASSWORD` | App Password 16 ký tự |

Thiếu một trong ba thì `/api` báo lỗi 500; xem lý do ở tab **Logs**.

Biến mới chỉ có hiệu lực ở lần deploy sau: bấm **Redeploy** (cách A) hoặc chạy (cách B):

```powershell
npx vercel --prod
```

### 4. Kiểm tra và gắn domain

1. Mở `https://<domain>/api/health`, phải thấy `{"ok":true}`.
2. Đăng ký thử một tài khoản, kiểm tra mail nhận mã (cả thư mục Spam).
3. Gửi cho người chơi **domain production** (`<tên>.vercel.app`). Link riêng của từng lần deploy
   thường bắt đăng nhập Vercel.
4. Domain riêng: **Settings > Domains**, thêm domain rồi trỏ DNS theo giá trị Vercel hiển thị.

## Lệnh khác

```powershell
npm test
```

```powershell
npm run typecheck
```

```powershell
npm run build
```

```powershell
npm start
```

## Cách chơi

- **Phố Thị:** cờ tỷ phú 32 ô, 1 xúc xắc, 24 vòng, đấu với 1–3 máy.
- **Ngõ Ma:** tìm xúc xắc đỏ, né hồn ma, đi qua 10 địa điểm.
  Điện thoại: nửa trái màn hình để đi, nửa phải để xoay, nút 1P/3P đổi góc nhìn.
  Máy tính: WASD hoặc phím mũi tên, Q/E xoay, C đổi góc nhìn, kéo chuột để nhìn.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `shared/` | Luật chơi thuần (bàn cờ, kỹ năng, phần thưởng) |
| `server/` | API, đăng nhập, gửi mail, truy cập DB |
| `api/` | Điểm vào function khi chạy trên Vercel |
| `client/` | Giao diện React và cảnh 3D |
| `tests/` | Test luật chơi và API |

## Giới hạn của bản v1

- Chơi đơn với máy, chưa có online nhiều người.
- "Bảo mật qua Gmail" là xác nhận email bằng mã 6 số, chưa phải nút "Đăng nhập với Google".
- Di chuyển và tinh thần trong Ngõ Ma tính ở máy người chơi nên có thể bị chỉnh sửa;
  xúc xắc, đồ nhặt được và phần thưởng do server quyết định.
- Hình và cảnh 3D dựng bằng code, chưa có model hay âm thanh.
