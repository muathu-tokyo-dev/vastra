<div align="center">

<img src="icons/icon-192.png" width="96" alt="Vastra">

# Vastra

**Ghi chạy bộ, đạp xe, đi bộ, leo núi. Đơn giản, riêng tư, không quảng cáo.**

Web app (PWA) cho iPhone, Android, máy tính · Owner đồng bộ qua Supabase · Khách lưu trên máy

![PWA](https://img.shields.io/badge/PWA-iOS%2015%2B%20·%20Android-c6f432?style=flat-square)
![Vanilla JS](https://img.shields.io/badge/vanilla-JS-f7df1e?style=flat-square&logo=javascript&logoColor=black)
![Supabase](https://img.shields.io/badge/Supabase-private-3ecf8e?style=flat-square&logo=supabase&logoColor=white)

</div>

## ✨ Có gì

| | |
|---|---|
| 🛰️ **Ghi GPS** | Bắt đầu / Tạm dừng / Kết thúc, pace hiện tại + trung bình, đọc thông báo mỗi km |
| 🔒 **Khóa túi** | Màn đen chống chạm nhầm khi bỏ túi, kéo thanh trượt mới mở; tự khóa sau vài giây |
| 🗺️ **Bản đồ** | Tuyến đường trên OpenStreetMap, nét đứt ở đoạn mất GPS, xem toàn màn hình |
| 📊 **Thống kê** | Km theo tuần / tháng / năm, biểu đồ, lọc theo môn |
| 🏆 **Kỷ lục & mục tiêu** | 1K, 5K, 10K, HM, FM (chạy) · 5K→100K (đạp xe) · xa nhất, lâu nhất, leo cao nhất · mục tiêu km mỗi tuần / tháng |
| 📷 **Ảnh & ghi chú** | Đính ảnh vào hoạt động (tự thu nhỏ), ghi chú tự lưu |
| 📥 **Nhập** | File GPX / TCX từ đồng hồ, app khác; hoặc nhập tay |
| 💾 **Sao lưu** | Xuất toàn bộ ra 1 file JSON (kèm ảnh), nhập lại để gộp, không mất gì. Xuất GPX từng hoạt động |
| ⚙️ **Cài đặt** | Tiếng Việt / English · Tối / Sáng |

## 👤 Owner và Khách

| | Owner (bạn) | Khách |
|---|---|---|
| Lưu ở đâu | Trên máy **và** Supabase (riêng tư) | Chỉ trên máy (IndexedDB) |
| Đổi máy | Đăng nhập là có lại | Xuất file JSON → nhập ở máy mới |
| Xóa dữ liệu trình duyệt / gỡ app | Không sao, còn trên Supabase | **Mất**, nếu chưa xuất file |
| Không có mạng | Vẫn ghi được, có mạng thì tự đồng bộ | Vẫn ghi được |

Đăng nhập Owner: tab **Bạn** → **Đăng nhập Owner** (cùng tài khoản Supabase với Giai Điệu). Nếu máy đang có dữ liệu của Khách, app sẽ hỏi có chép sang tài khoản không.

## 🛰️ GPS trên PWA: cần biết

Khi **màn hình tắt** hoặc **chuyển sang app khác**, iPhone (và phần lớn Android) **ngừng gửi vị trí** cho web app. Giai Điệu phát nhạc nền được vì âm thanh là ngoại lệ; GPS thì không có ngoại lệ đó. Vì vậy:

- Khi ghi, Vastra **giữ màn hình sáng**: Wake Lock trên Android / iOS 18.4+; iPhone cũ hơn (ví dụ iPhone X, iOS 16) dùng cách phát lặp một video câm 1,5 KB nhúng sẵn trong app (như NoSleep.js).
- Bỏ túi: bấm **Khóa túi** (hoặc để app tự khóa). Màn đen nên gần như không tốn pin trên màn OLED; mọi chạm đều bị bỏ qua.
- Muốn chắc chắn tuyệt đối trên iPhone: bật **Truy cập được hướng dẫn** (Cài đặt → Trợ năng), bấm 3 lần nút sườn để khóa cảm ứng.
- Lỡ tắt màn hình: mở lại app, Vastra nối thẳng từ điểm cuối tới vị trí mới (nét đứt, ghi rõ "ước lượng"), thời gian vẫn tính đủ.
- App bị tắt giữa chừng: mở lại sẽ tự khôi phục bản đang ghi.

## 🚀 Cài đặt

**1. Supabase (một lần):** Supabase → SQL Editor → dán [supabase/setup.sql](supabase/setup.sql) → **Run**.
File này chỉ thêm bảng `vastra_activities` và kho ảnh `vastra`, không đụng tới Giai Điệu. Nên tắt đăng ký tài khoản mới: Authentication → Sign In / Providers → tắt **Allow new users to sign up**.

**2. Đưa lên GitHub Pages:** tạo repo `vastra`, đẩy thư mục này lên, rồi Settings → Pages → Branch `main` / root.
App sẽ ở `https://<tên-github>.github.io/vastra/`.

**3. Cài lên điện thoại:**
- iPhone: mở bằng **Safari** → **Chia sẻ** → **Thêm vào MH chính**
- Android: mở bằng **Chrome** → menu **⋮** → **Cài đặt ứng dụng**

## 💾 Định dạng file sao lưu

```json
{
  "app": "vastra", "format": 1, "exported_at": "…",
  "activities": [{ "id": "uuid", "type": "run|ride|walk|hike", "name": "…", "start": "ISO",
                   "points": [[lat, lon, giây, độ cao, cờ], …], "notes": "…", "photos": [{ "id": "uuid" }], … }],
  "photos": { "<id ảnh>": "data:image/jpeg;base64,…" },
  "goals": { "week": { "run": 20 }, "month": { "run": 80 } }
}
```

Nhập lại: hoạt động mới được thêm; hoạt động trùng mã thì giữ bản sửa sau cùng. Số liệu (km, pace, kỷ lục) luôn được tính lại từ điểm GPS.

## 🧪 Test

```
py tests/run.py            # 21 test trong Edge / Chrome headless + Supabase GIẢ (không đụng dữ liệu thật)
py tests/run.py --shots    # + chụp màn hình khổ iPhone (tests/shots/)
py tests/run.py --serve    # mở máy chủ để thử app trên máy tính
py tests/owner_live.py     # thử Owner với Supabase THẬT (hỏi mật khẩu; tạo rồi xóa 1 hoạt động thử)
```

Khi sửa code: tăng `VERSION` trong [sw.js](sw.js) **và** số `?v=` + `APP_VERSION` trong [index.html](index.html) để máy tải bản mới.

## 📁 Cấu trúc

```
index.html, style.css, sw.js, manifest.json
js/geo.js        tính toán: khoảng cách, split, kỷ lục, đọc / ghi GPX, TCX
js/recorder.js   ghi GPS, lọc nhiễu, tạm dừng, mất tín hiệu, giữ màn hình sáng
js/store.js      dữ liệu: Khách / Owner, đồng bộ, ảnh, xuất / nhập
js/db.js         IndexedDB · js/cloud.js Supabase REST · js/charts.js biểu đồ SVG · js/i18n.js Việt / English
js/app.js        giao diện
supabase/        setup.sql, config.json (khóa CÔNG KHAI)
vendor/leaflet/  bản đồ (Leaflet 1.9.4, tải sẵn để chạy offline)
```

Bản đồ © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
