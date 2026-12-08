<div align="center">

# 🤖 FPT 3 Da Nang · FTC Team #25152 (F3DN)

**Website chính thức & Không gian Cộng đồng của đội tuyển Robotics FIRST Tech Challenge #25152 — Trường THPT FPT Đà Nẵng**  
*Official Website & Community Platform for FIRST Tech Challenge Team #25152 — FPT High School Da Nang, Vietnam*

[![Live Website](https://img.shields.io/badge/Live%20Website-f3dn--25152--website.vercel.app-02122F?style=for-the-badge&logo=vercel&logoColor=F0ECDD)](https://f3dn-25152-website.vercel.app)
[![React 19](https://img.shields.io/badge/React-19-172B48?style=for-the-badge&logo=react&logoColor=8BA3C5)](https://react.dev)
[![Vite 6](https://img.shields.io/badge/Vite-6-172B48?style=for-the-badge&logo=vite&logoColor=F0ECDD)](https://vite.dev)
[![TypeScript 5](https://img.shields.io/badge/TypeScript-5-172B48?style=for-the-badge&logo=typescript&logoColor=8BA3C5)](https://www.typescriptlang.org)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind-v4-172B48?style=for-the-badge&logo=tailwindcss&logoColor=8BA3C5)](https://tailwindcss.com)

[🇻🇳 Tiếng Việt](#-tiếng-việt) · [🇬🇧 English](#-english) · [🌐 Demo trực tuyến](https://f3dn-25152-website.vercel.app) · [📜 Điều khoản](./TERMS.md) · [🔒 Bảo mật](./PRIVACY.md)

</div>

---

## 🇻🇳 Tiếng Việt

### 1. Giới thiệu dự án

Website chính thức của đội tuyển **F3DN (FTC #25152 — FPT 3 Da Nang)** được thiết kế theo phong cách triển lãm số hiện đại (**Moonlight & Oxford Edition**), kết hợp hiệu ứng đồ họa WebGL, tương tác vật lý 60–120fps, kho lưu trữ hình ảnh thi đấu thực tế, mini-game Robotics có bảng xếp hạng và cộng đồng trao đổi kiểu Threads.

- **Trang web trực tuyến:** https://f3dn-25152-website.vercel.app
- **Email liên hệ đội:** `f3dn43.25152@gmail.com`
- **Địa chỉ:** Tòa Beta, Đại học FPT Đà Nẵng — Khu đô thị FPT City, Ngũ Hành Sơn, Đà Nẵng.

---

### 2. Tính năng nổi bật

#### ✨ Giao diện & Trải nghiệm chuyển động
- **Hệ thống màu Moonlight & Oxford** hỗ trợ chuyển đổi tức thì **Dark Mode / Light Mode** với hiệu ứng gợn sóng View Transition.
- **Nền WebGL Shader mượt không xé hình:** Shader **Strands** (Dark Mode) và **Plasma** (Light Mode) render trên offscreen WebGL canvas và blit sang 2D canvas, giữ hiệu năng mượt khi cuộn trên Windows Chrome.
- **Chuyển đổi song ngữ VI ↔ EN toàn trang:** Hiệu ứng cuộn chữ theo nhịp (`data-lang-phase`) áp dụng đồng bộ cho toàn bộ tiêu đề, đoạn văn, nút bấm, thanh điều hướng, bottom dock và modal.
- **Hero Poster Lockup & Bộ nút tương tác cao cấp:**
  - Nút chính **Khám phá đội F3DN** (*Lucian #002*): hút nam châm 3 lớp theo con trỏ chuột & loang màu gradient từ vòng tròn orb.
  - Nút phụ **Xem thành tích** (*Lucian #009*): hiệu ứng sóng chữ lăn từng ký tự, mũi tên chéo trượt kép và nền vòm dâng lên khi bấm.
- **Thanh điều hướng nổi (Bottom Floating Dock)** có vật lý lò xo Hooke và tự động đồng bộ vị trí cuộn qua 6 phân mục: `Chính · Đội · Cúp · FAQ · Game · Mail`.
- **Command Palette (`Ctrl+K` / `⌘K`):** Tìm kiếm nhanh trang, thành viên, chuyển ngôn ngữ, đổi giao diện và sao chép email.

#### 👥 Đội ngũ & Hiệu ứng lật ảnh 120fps
- **Băng chuyền thành viên 3D cong (`CurvedMemberCarousel`):** Trượt mượt tự động hoặc kéo tay ngang, bấm vào từng thẻ để mở hộp thoại hồ sơ thành viên.
- **Hiệu ứng lật trang sách 120fps + Rơi giấy 3D:** Dựa trên hình học đường trung trực chuẩn Turn.js (`300 × 375`), góc trên-phải bám sát con trỏ chuột, có bóng đổ và ánh sáng giấy cuộn thật; khi bóc hết, tờ ảnh tách rời và rơi lơ lửng 3D theo trọng lực để lộ **ảnh 2/2 của cùng thành viên đó**.

#### 🏆 Kho lưu trữ Thành tích (Archive Studio)
- **Marquee chéo 3 hàng vô tận** trên trang chủ, bấm bất kỳ ảnh nào để xem nổi bật hoặc mở thẳng vào danh mục.
- **27 bức ảnh thực tế** tuyển chọn từ 2 mùa giải (`2024–2025: INTO THE DEEP` & `2025–2026: DECODE`) chia thành 5 bộ sưu tập:
  1. *Đấu trường FTC & Quốc tế*
  2. *Kỹ thuật, Robot & Pit Lab*
  3. *FanRoC & Sân chơi Robotics*
  4. *Cộng đồng, STEM & Workshop*
  5. *Hậu trường & Gắn kết F3DN*
- **Chế độ xem `Bento` / `Lưới`**, sidebar kính mờ, mục lục triển lãm có ảnh xem trước xếp quạt và **Lightbox kèm dải Filmstrip** điều hướng bằng phím `← / → / ESC`.

#### 🎮 Đấu trường Mini-Game FTC & Bảng xếp hạng (`#games`)
- Giới thiệu mục đích trò chơi (mô phỏng nhịp độ FTC, luyện phản xạ Driver Team, gắn kết cộng đồng).
- **Yêu cầu đăng nhập tài khoản** để vào sân chơi **FTC DECODE · Cycle Rush** (60fps HTML5 Canvas, điều khiển bằng Chuột / Chạm / `WASD`, ăn Sample `+10`, AprilTag Core `+25`, chuỗi Combo `×4`, né Robot đỏ `-15` trong 35 giây).
- **Bảng xếp hạng trực tiếp (`Leaderboard`):** Tự động lưu kỷ lục cá nhân, đếm số ván, hiển thị huy chương Top 3 và đồng bộ real-time giữa các tab (`localStorage` + `BroadcastChannel`).

#### 💬 Cộng đồng F3DN Threads (`#/community`) & Xác thực
- Bố cục 3 cột phong cách Threads: tạo bài viết mới với thẻ Tag Chips, kiểm duyệt nội dung tự động (`moderationFilter`), bình luận, thích/lưu bài, tìm kiếm, chủ đề thịnh hành và đồng bộ đa tab.
- Hộp thoại **Đăng nhập / Đăng ký** 2 tab tích hợp nút Continue with Google, kiểm tra độ mạnh mật khẩu trực quan và liên kết trực tiếp tới trang **Điều khoản sử dụng (`#/terms`)** & **Chính sách bảo mật (`#/privacy`)** ngay trong website.

#### ✉️ Liên hệ trực tiếp (`#contact`)
- **Biểu mẫu gửi mail trực tiếp** (Họ và tên, Email, Nội dung) chuyển thẳng tới `f3dn43.25152@gmail.com` qua `FormSubmit` kèm nút dự phòng mở sẵn hộp thư Gmail đã điền đầy đủ nội dung.
- Hộp sao chép nhanh Email / FTC ID / Địa chỉ kèm thẻ Google Maps và các kênh mạng xã hội chính thức.

---

### 3. Hệ thống màu sắc (Moonlight & Oxford)

| Tên màu | Mã Hex | Vai trò |
| :--- | :--- | :--- |
| **Moonlight** | `#F0ECDD` | Màu chữ chính (Dark) / Nền sáng thanh lịch (Light) |
| **Frost Blue** | `#8BA3C5` | Màu nhấn chủ đạo & điểm sáng kỹ thuật |
| **Steel** | `#495B7D` | Nền nút active & viền nhấn |
| **Storm** | `#23354D` | Bề mặt thẻ trung gian & hiệu ứng kính mờ |
| **Oxford Blue** | `#02122F` | Nền tối sâu chủ đạo (Dark Mode) |

---

### 4. Cấu trúc thư mục

```text
F3DN43/
├── public/
│   └── Images/Web images/
│       ├── About us - Team members/   # Ảnh thành viên {id}.png và ảnh thứ 2 {id}-2.png
│       ├── Our achievements/          # 27 ảnh thành tích & hoạt động đã tối ưu web
│       └── Contact us/                # Biểu tượng liên hệ & mạng xã hội
├── src/
│   ├── components/                    # AppNavbar, AuthModal, FloatingSidebar, CommandPalette, WebGL Backgrounds...
│   ├── data/content.ts                # Toàn bộ dữ liệu song ngữ VI / EN
│   ├── features/
│   │   ├── community/                 # Bộ lọc kiểm duyệt & xếp hạng bài viết
│   │   └── honor/                     # CurvedMemberCarousel (120fps page-curl) & TeamHonorGallery 3D
│   ├── hooks/                         # useLenis smooth scroll
│   ├── pages/                         # HomePage, FaqPage, CommunityPage, LegalPage (#/terms, #/privacy)...
│   ├── sections/                      # HeroSection, AboutSection, AchievementsSection, GamesSection, ContactSection
│   ├── store/appStore.tsx             # Global state: ngôn ngữ, theme, định tuyến, tài khoản, toast
│   ├── styles/                        # tokens.css & base.css
│   └── types/                         # Định nghĩa TypeScript
├── TERMS.md                           # Điều khoản sử dụng (song ngữ)
├── PRIVACY.md                         # Chính sách bảo mật (song ngữ)
├── vercel.json                        # Cấu hình deploy Vercel
└── package.json
```

---

### 5. Cài đặt & Chạy cục bộ

**Yêu cầu:** Node.js `>= 18` và `npm`.

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy môi trường phát triển (mặc định http://localhost:5173)
npm run dev

# 3. Kiểm tra kiểu TypeScript
npm run typecheck

# 4. Build bản production (xuất ra thư mục dist/)
npm run build

# 5. Xem trước bản production cục bộ
npm run preview
```

> **Gợi ý tùy biến nhanh:**
> - **Thêm ảnh thứ 2 cho thành viên (khi bóc ảnh):** Đặt file `{id}-2.png` (ví dụ `1-2.png`, `2-2.png`) vào thư mục `public/Images/Web images/About us - Team members/`.
> - **Chỉnh sửa nội dung & mô tả ảnh:** Cập nhật trực tiếp trong [`src/data/content.ts`](./src/data/content.ts) (gồm 2 nhánh `Vietnamese` và `English`).

---

## 🇬🇧 English

### 1. Project Overview

The official website and community hub for **FPT 3 Da Nang — FIRST Tech Challenge Team #25152 (F3DN)** from FPT High School Da Nang, Vietnam. Built with **React 19, Vite 6, TypeScript 5, and Tailwind CSS v4** under the custom **Moonlight & Oxford** design system.

- **Live Production URL:** https://f3dn-25152-website.vercel.app
- **Team Email:** `f3dn43.25152@gmail.com`
- **Location:** Beta Building, FPT University Da Nang — FPT City Urban Area, Ngu Hanh Son, Da Nang, Vietnam.

---

### 2. Key Features

- **Dual-Theme Design System & Offscreen WebGL Shaders:** Instant **Dark / Light** mode with View-Transition ripples, powered by offscreen-blitted **Strands** (Dark) and **Plasma** (Light) WebGL shaders for tear-free smooth scrolling.
- **Full-Site Bilingual Roll Transition (VI ↔ EN):** Synchronized `data-lang-phase` staggered text-roll transitions across every page, section, navbar, dock, and modal.
- **Kinetic Hero CTAs:** Magnetic 3-layer parallax liquid-fill orb primary CTA (*Lucian #002*) paired with a character-wave rolling dome-fill secondary CTA (*Lucian #009*).
- **Curved 3D Member Carousel & 120fps Page-Curl Physics:** Interactive 3D perspective carousel with expandable member cards featuring true perpendicular-bisector book page-curl physics (Turn.js style) and 3D gravity paper fall-off revealing Photo 2/2 of the same member.
- **Museum-Grade Achievements Archive Studio:** 3-row diagonal marquee on Home + full-screen Archive Studio housing **27 curated real photos** across **5 F3DN collections** (`2024–2025 INTO THE DEEP` & `2025–2026 DECODE`), with **Bento / Grid** switcher, glass sidebar, exhibition directory, and filmstrip lightbox.
- **FTC Cycle Rush Mini-Game & Live Leaderboard (`#games`):** Purpose-driven 60fps HTML5 Canvas robotics arcade game behind an account login gate, featuring Mouse / Touch / `WASD` controls, ×4 combo chains, defense bots, and a persistent cross-tab **Leaderboard**.
- **F3DN Threads Community (`#/community`):** 3-column Threads-style community feed with AI content moderation, Tag Chips composer, real-time cross-tab sync, and 2-tab Auth modal.
- **Direct Contact Form (`#contact`) & In-App Legal Pages (`#/terms`, `#/privacy`):** Built-in direct email form delivering to `f3dn43.25152@gmail.com` (with pre-filled Gmail compose fallback) and dedicated in-app Terms of Service & Privacy Policy pages synced with [`TERMS.md`](./TERMS.md) and [`PRIVACY.md`](./PRIVACY.md).

---

### 3. Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Core** | React 19, TypeScript 5.7, Vite 6.2 |
| **Styling & Typography** | Tailwind CSS v4, Cormorant Garamond, Be Vietnam Pro, IBM Plex Mono, Pinyon Script |
| **Motion & 3D** | Motion (`motion/react`), Lenis Smooth Scroll, Three.js, Custom Offscreen WebGL & 2D Canvas |
| **Deployment** | Vercel Auto-Deploy (`vercel.json`) & GitHub Sync |

---

### 4. Local Setup & Deployment

```bash
npm install        # Install dependencies
npm run dev        # Start local Vite dev server
npm run typecheck  # Run TypeScript compiler check (tsc --noEmit)
npm run build      # Typecheck + build production bundle to dist/
npm run preview    # Preview production build locally
```

Deploy directly to **Vercel** (zero-config with `vercel.json`) or any static host serving `dist/`.

---

<div align="center">

Made with ❤️ and **Gracious Professionalism®** by **FPT 3 Da Nang · FTC Team #25152**

</div>
