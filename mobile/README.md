# UTH CHAT — Mobile (`mobile/`)

Ứng dụng **Android (Nhóm 9)** và **iOS (Nhóm 11)** dùng chung **một project React Native + TypeScript + Expo** tại thư mục `mobile/`. Hướng dẫn riêng cho iPhone xem tại [docs/ios.md](docs/ios.md).

---

## 1. Phân biệt phần dùng chung và source riêng

Bảng dưới bám theo **Bảng phân công task tuần 2** và `.github/CODEOWNERS`:

| Phân loại | Đường dẫn | Phụ trách chính | Quy ước review PR |
| --- | --- | --- | --- |
| **Cấu hình dùng chung** | `package.json`, `package-lock.json`, `app.json`, `babel.config.js`, `tsconfig.json`, `.env.example` | Cả 2 nhóm | Một Leader duyệt, **báo Leader kia trước khi merge** |
| **Contract & Theme dùng chung** | `src/types/contracts.ts`, `src/theme/` | Cả 2 nhóm | Sửa theo `docs/contracts/`, báo Leader kia trước khi merge |
| **Điều hướng gốc** | `app/_layout.tsx`, `app/index.tsx`, `app/(auth)/`, `app/(app)/` | Nhóm 9 dựng khung (`W2-AND-04`) | Báo Leader iOS nếu đổi tên route |
| **Component UI dùng chung** | `src/components/` (`AppButton`, `AppInput`, `Avatar`, `MessageBubble`) | **Nhóm 11 (`W2-IOS-02`)** | Đổi props phải báo Nhóm 9 để tránh vỡ Login/Nav |
| **WebSocket/STOMP dùng chung** | `src/services/realtime/` | **Nhóm 11 (`W2-IOS-04`)** | Đã đặt interface `RealtimeClient`; chưa cài `@stomp/stompjs` |
| **Source riêng Nhóm 9 (Android)** | `src/modules/auth/` (`W2-AND-03`), `src/services/api/` (`W2-AND-05`), `src/platform/android/`, `**/*.android.*` | **Nhóm 9 (`@manltd0186-ux`)** | Leader Nhóm 9 duyệt |
| **Source riêng Nhóm 11 (iOS)** | `src/modules/chat/` (`W2-IOS-03` \*), `src/platform/ios/`, `docs/ios.md`, `**/*.ios.*` | **Nhóm 11 (`@hoangphuc348589-hub`)** | Leader Nhóm 11 duyệt |

> **\* Lưu ý lệch với `.github/CODEOWNERS`:** File `.github/CODEOWNERS` (dòng 21) hiện vẫn gán `/mobile/src/modules/chat/` cho `@manltd0186-ux`, trong khi Bảng phân công tuần 2 giao `W2-IOS-03` cho Nhóm 11. Hai Leader cần phối hợp duyệt PR `modules/chat/` hoặc đề xuất PM cập nhật `CODEOWNERS`.

---

## 2. Cấu trúc thư mục

```text
mobile/
├── app/                         # Expo Router (khung điều hướng W2-AND-04)
│   ├── _layout.tsx              # Root Stack
│   ├── index.tsx                # Màn hình điều phối tạm thời (test khung + UI chung)
│   ├── (auth)/login.tsx         # Route placeholder -> gắn LoginScreen (W2-AND-03)
│   └── (app)/conversations.tsx  # Route placeholder -> gắn Chat/Conversations (W2-IOS-03)
├── docs/
│   └── ios.md                   # Hướng dẫn riêng cho iOS
├── src/
│   ├── components/              # [CHUNG - Nhóm 11 / W2-IOS-02] UI stubs + props contract
│   ├── theme/                   # [CHUNG] Design tokens (màu, spacing, radius, font)
│   ├── types/contracts.ts       # [CHUNG] Kiểu dữ liệu khớp docs/contracts/ v0.4
│   ├── services/
│   │   ├── api/                 # [Nhóm 9 / W2-AND-05] REST HTTPS client
│   │   └── realtime/            # [CHUNG - Nhóm 11 / W2-IOS-04] WebSocket/STOMP 1.2
│   ├── modules/
│   │   ├── auth/                # [Nhóm 9 / W2-AND-03] Đăng nhập, RAM/SecureStore
│   │   └── chat/                # [Nhóm 11 / W2-IOS-03] Hội thoại 101, 103 & chat mẫu
│   └── platform/
│       ├── android/             # [Riêng Android - Nhóm 9] Helper/config riêng Android
│       └── ios/                 # [Riêng iOS - Nhóm 11] Helper/config riêng iOS
├── .env.example                 # Mẫu biến môi trường (copy sang .env, KHÔNG commit .env)
├── app.json
├── babel.config.js
├── package.json
├── package-lock.json
└── tsconfig.json
```

---

## 3. Phân công & điểm chạm Tuần 2 (cho Nhóm 9 Android)

| Mã task | Nội dung | Phụ thuộc / phối hợp |
| --- | --- | --- |
| `W2-AND-01` | Cài Android Studio, emulator, Node | Độc lập (thành viên Nhóm 9) |
| `W2-AND-02` | Dựng khung React Native (Expo) tại `mobile/` | Phối hợp Nhóm 11 duyệt phần dùng chung |
| `W2-AND-03` | Module `src/modules/auth/` (login `X-Auth-Client: mobile`, RAM/SecureStore) | **Đã có nhánh `origin/feat/W2-AND-03-login`**, merge vào `dev/mobile` thay vì code trùng |
| `W2-AND-04` | Điều hướng: Đăng nhập → Màn hình chính → Đăng xuất (xóa token) | Nối `app/(auth)/login.tsx` với `LoginScreen` và `app/(app)/conversations.tsx` |
| `W2-AND-05` | Cấu hình URL Backend HTTPS trong `.env`, gọi thử tunnel | Chờ Backend gửi link Cloudflare Tunnel riêng |
| `W2-AND-06` | Kiểm thử Android: login đúng/sai, nhận tin WebSocket | Chờ `W2-IOS-04` (`src/services/realtime`) và Backend `W2-BE-06` |

---

## 4. Cài đặt & chạy thử

```bash
cd mobile
cp .env.example .env     # điền link HTTPS/WSS do Backend gửi riêng (KHÔNG commit .env)
npm ci
npm run typecheck
npx expo run:android     # Development Build lần đầu (cần Android Studio)
npm start                # Các lần chạy sau
```

### Quy tắc bắt buộc
- **Dùng Expo Development Build** (`expo-dev-client`), không dựa vào Expo Go cho các module native về sau (WebRTC, LiveKit).
- **Không dùng `localhost`** trên mobile; đặt link HTTPS/WSS trong `.env`.
- **Không commit `.env`, mật khẩu, token hay file ký ứng dụng** (SEC-10).
- **Chưa tự cài `@stomp/stompjs`** vào `package.json` cho đến khi 3 Leader chốt (mục 5 Phạm vi API tuần 2).
- **Quy trình Git:** Tạo nhánh `feat/<mã-task>-<mô-tả>` từ `dev/mobile`, mở PR vào `dev/mobile`. Không push thẳng lên `main`.

> **Ghi chú tích hợp với nhánh `feat/W2-AND-03-login`:**
> Khung này cố ý **không ghi đè** `src/modules/auth/*.ts(x)` và `src/services/api/*.ts` để khi merge PR khung và PR `origin/feat/W2-AND-03-login` vào `dev/mobile` sẽ **không bị xung đột code**. Lưu ý `.env.example` có thể trùng dòng `EXPO_PUBLIC_API_BASE_URL` — chỉ cần giữ bản đầy đủ hơn.
