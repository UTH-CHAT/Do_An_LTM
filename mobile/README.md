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

## 4. Cài đặt & chạy thử (Windows — máy Android thật)

Hướng dẫn này dành cho bạn mới dùng **Windows**, chưa cài sẵn công cụ, cần build và chạy app **UTH CHAT** (`vn.uth.chat`) trên **điện thoại Android thật**.

App dùng **Expo Development Build** (`expo-dev-client`), **không dùng Expo Go**. Dự án hiện khóa ở **Expo SDK `58.1.5`**, **React Native `0.88.2`**, **React `19.3.0`**, **TypeScript `^7.1.2`** (xem `mobile/package.json` và `mobile/package-lock.json`).

### 4.1. Phần mềm và phiên bản cần cài

| Phần mềm | Phiên bản / ghi chú | Nguồn căn cứ | Lệnh kiểm tra |
| --- | --- | --- | --- |
| **Git for Windows** | Bản ổn định hiện hành | Tài liệu chính thức Git | `git --version` |
| **Node.js** (kèm `npm`) | Khuyến nghị **Node 22 LTS** (`>= 22.13.0`). Dải hỗ trợ của `expo@58.1.5`: `^22.13.0 \|\| ^24.3.0 \|\| ^26.0.0 \|\| >=27.0.0` (không dùng dòng lẻ như 23, 25). | `engines.node` trong `mobile/package-lock.json` và `.github/workflows/ci.yml` (`node-version: '22'`) | `node -v` và `npm -v` |
| **JDK** | **JDK 17** (khuyến nghị **Eclipse Temurin 17**). Khi cài, tích chọn tự đặt `JAVA_HOME` (nếu trình cài có). *(Nếu bạn cũng chạy `backend/`, Backend cần JDK 21 — có thể cài cả hai, nhưng khi build Android thì `JAVA_HOME` phải trỏ tới JDK 17.)* | `JdkConfiguratorUtils.kt` của `react-native@0.88.2` (`JavaVersion.VERSION_17`), ảnh EAS `ubuntu-26.04-jdk-17-ndk-r27b-sdk-58` | `java -version` (ra `17.x`) |
| **Android Studio & Android SDK** | Cài bản Android Studio mới nhất, chọn kiểu cài **Standard** trong Setup Wizard. Sau đó mở **Settings > Languages & Frameworks > Android SDK** và kiểm tra các thành phần bên dưới (tích *Show package details*). | `react-native/gradle/libs.versions.toml` (`react-native@0.88.2`) | Mở Android Studio > SDK Manager |
| **adb** (`Android Debug Bridge`) | Đi kèm trong **Android SDK Platform-Tools**, không cần cài rời. | Tài liệu chính thức Android / Expo | `adb version` |

Các thành phần **Android SDK** theo cấu hình `react-native@0.88.2` trong dự án (`minSdk = 24`, tức Android 7.0 trở lên):
- Tab **SDK Platforms**: cài **Android API 37** (`compileSdk = 37`). *(Thiết bị có thể dùng Android 7.0+ vì `minSdk = 24`; `targetSdk = 36`.)*
- Tab **SDK Tools**: cài **Android SDK Platform-Tools**, **Android SDK Build-Tools `37.0.0`**, **Android SDK Command-line Tools (latest)**, và **NDK (Side by side) `27.1.12297006`** *(AGP của dự án là `9.2.1`, Kotlin `2.2.0`)*.

### 4.2. Thiết lập biến môi trường trên Windows

1. Nhấn phím **Windows**, gõ **Environment Variables**, chọn **Edit the system environment variables** → nút **Environment Variables...**.
2. Trong mục **User variables** (hoặc **System variables**), kiểm tra/tạo:
   - **`JAVA_HOME`**: đường dẫn thư mục gốc JDK 17, ví dụ:
     `C:\Program Files\Eclipse Adoptium\<TEN_THU_MUC_JDK_17>`
   - **`ANDROID_HOME`**: đường dẫn Android SDK (xem dòng *Android SDK Location* trong SDK Manager), mặc định thường là:
     `C:\Users\<TEN_USER_WINDOWS>\AppData\Local\Android\Sdk`
3. Chọn biến **`Path`** → **Edit...** → **New** và thêm các dòng (nếu chưa có):
   - `%JAVA_HOME%\bin`
   - `%ANDROID_HOME%\platform-tools`
   - `%ANDROID_HOME%\emulator` *(tùy chọn nếu sau này dùng emulator)*
4. Nhấn **OK** để lưu. **Đóng tất cả cửa sổ PowerShell/Terminal cũ** rồi mở cửa sổ PowerShell **mới** và kiểm tra:

```powershell
$env:JAVA_HOME
$env:ANDROID_HOME
java -version
adb version
```

### 4.3. Bật Gỡ lỗi USB trên điện thoại Android thật

1. Mở **Cài đặt** → **Giới thiệu điện thoại** (tên có thể khác nhẹ tùy hãng như Samsung/Xiaomi/OPPO).
2. Nhấn **7 lần** vào **Số bản dựng** (*Build number* / *MIUI version* / *OS version* tùy máy) để bật **Tùy chọn nhà phát triển** (*Developer options*).
3. Quay lại **Cài đặt** → **Hệ thống** (hoặc tìm kiếm) → **Tùy chọn nhà phát triển** → bật **Gỡ lỗi USB** (*USB debugging*).
4. Cắm điện thoại vào máy tính bằng **cáp USB hỗ trợ truyền dữ liệu** (không dùng cáp chỉ sạc). Mở khóa màn hình điện thoại.
5. Khi điện thoại hiện hộp thoại hỏi **Cho phép gỡ lỗi USB?** (*Allow USB debugging?*), chọn **Cho phép** (*Allow*). Có thể tích *Luôn cho phép từ máy tính này* trên máy cá nhân.
6. Chạy lệnh kiểm tra trong PowerShell:

```powershell
adb devices
```

Kết quả đúng có dạng:

```text
List of devices attached
<MA_THIET_BI>    device
```

Nếu cột trạng thái không phải `device` (trống, `unauthorized`, hoặc `offline`), xem bảng lỗi ở mục **4.7**.

### 4.4. Clone dự án, chuyển đúng nhánh và cài thư viện

Mở PowerShell tại thư mục muốn lưu mã nguồn:

```powershell
git clone <URL_REPO>
cd <TEN_THU_MUC_REPO>
git fetch origin
git checkout -b dev/mobile origin/dev/mobile
cd mobile
npm ci
npm run typecheck
```

- **Lưu ý nhánh:** Làm việc từ `dev/mobile` (không dùng `main` vì `main` chưa có code mobile). Nếu nhánh local `dev/mobile` đã tồn tại, chạy `git switch dev/mobile` rồi `git pull origin dev/mobile`.
- **Lưu ý PowerShell:** Nếu gọi `npm` hoặc `npx` bị chặn bởi `ExecutionPolicy` (`npm.ps1 cannot be loaded`), thay bằng `npm.cmd` / `npx.cmd` (ví dụ `npm.cmd ci`, `npm.cmd run typecheck`, `npx.cmd expo run:android`).
- `npm run typecheck` không in lỗi và thoát với mã `0` là đạt.

### 4.5. Tạo file `.env` từ `.env.example`

Đứng trong thư mục `mobile/`, chạy (PowerShell):

```powershell
Copy-Item .env.example .env
```

Mở file `mobile/.env` và thay giá trị mẫu ở dòng `EXPO_PUBLIC_API_BASE_URL` bằng link do **người phụ trách Backend gửi riêng**:

```env
EXPO_PUBLIC_API_BASE_URL=<LINK_BACKEND>
```

Quy tắc bắt buộc đối với `EXPO_PUBLIC_API_BASE_URL` (theo `src/services/api/config.ts` và `src/services/realtime/websocket.ts`):
- Phải bắt đầu bằng **`https://`**.
- **Không** thêm `/api/v1` ở cuối và không để dấu `/` thừa.
- **Không** dùng `localhost`, `127.0.0.1`, `0.0.0.0`, `[::1]`, `::1`.
- Chỉ cần điền đúng 1 biến này; WebSocket (`wss://<host>/ws/v1/realtime`) và `stompHost` tự suy ra từ API origin. Chỉ bỏ comment `EXPO_PUBLIC_WS_URL` / `EXPO_PUBLIC_STOMP_HOST` nếu Backend yêu cầu domain WebSocket/STOMP riêng.
- **Không dùng `adb reverse` hay `http://<IP-LAN>:8080`** để gọi API từ app mobile: `src/services/api/config.ts` chỉ chấp nhận `https://` origin và chặn `localhost`, vì vậy hướng dẫn gọi LAN qua HTTP trong `backend/README.md` không áp dụng cho app mobile. Dùng link HTTPS tunnel (ví dụ Cloudflare Tunnel) do Backend cấp riêng.
- **Không commit `mobile/.env`** (đã có trong `.gitignore`), không gửi link thật, tài khoản test, mật khẩu hoặc token lên repo hay kênh công khai (`SEC-10` / `SEC-17`).

### 4.6. Build, chạy trên điện thoại thật và dấu hiệu thành công

Giữ điện thoại kết nối USB (`adb devices` hiện `device`) và đứng trong thư mục `mobile/`.

**Lần đầu** (hoặc khi thêm/cập nhật thư viện native, sửa `app.json`):

```powershell
npx expo run:android
```

Lệnh này tạo thư mục `mobile/android/` (nếu chưa có), biên dịch bản **Development Build** (debug APK), cài lên điện thoại qua `adb` và khởi động Metro bundler. Lần đầu tải Gradle và dependency có thể mất nhiều phút.

**Các lần chạy sau** (khi chỉ sửa code JS/TS):

```powershell
npm start
```

Lệnh `npm start` chạy `expo start --dev-client`. Mở app **UTH CHAT** đã cài trên điện thoại (hoặc nhấn `a` trong terminal để mở). Nếu máy tính và điện thoại khác mạng Wi-Fi hoặc không tự thấy nhau qua LAN, giữ cáp USB hoặc thêm cờ phù hợp theo tài liệu Expo.

**Khi vừa sửa file `.env`:** dừng Metro (`Ctrl+C`) rồi chạy lại với `-c` để xóa cache Metro, đảm bảo biến `EXPO_PUBLIC_*` mới được nạp:

```powershell
npx expo start --dev-client -c
```

**Dấu hiệu thành công:**
1. **Cài đặt & mở app:** App **UTH CHAT** (`vn.uth.chat`) xuất hiện trên điện thoại và mở vào màn hình đăng nhập (không phải Expo Go).
2. **Màn hình đăng nhập** (`src/modules/auth/LoginScreen.tsx`): hiện logo robot UTH, chữ **`UTH CHAT`**, tiêu đề **`Chào mừng trở lại`**, dòng phụ **`Đăng nhập để kết nối`**, ô **`Tài khoản`** (MSSV hoặc tên đăng nhập, không dùng email), ô **`Mật khẩu`** (kèm nút **`Hiện`/`Ẩn`**), ô chọn **`Ghi nhớ đăng nhập`**, nút **`Đăng nhập`**, chân trang **`UTH`**.
3. **Đăng nhập thành công** bằng tài khoản thường (xin riêng người phụ trách nếu cần): app chuyển sang màn hình **`Hội thoại`** (`src/modules/chat/ConversationListScreen.tsx`), hiện tên người dùng kèm MSSV/tên đăng nhập dưới tiêu đề, nút **`Đăng xuất`**, thanh trạng thái chuyển sang **`Đã kết nối máy chủ chat`** (khi WebSocket STOMP 1.2 sẵn sàng) và tải danh sách hội thoại từ API. *(Lưu ý: tài khoản thuần quản trị chỉ có `ADMIN`/`SYSTEM_ADMIN` sẽ bị chặn trên mobile và hướng sang Web Admin.)*
4. **Mở một phòng chat** (`src/modules/chat/ChatScreen.tsx`): thanh trạng thái hiện **`Đã kết nối máy chủ · Gửi nhận tin trực tiếp`**, tải được lịch sử tin nhắn và gửi/nhận tin trực tiếp.
5. **Đăng xuất:** bấm **`Đăng xuất`** → xóa token cục bộ, ngắt kết nối WebSocket và quay về màn hình đăng nhập.

### 4.7. Lỗi hay gặp (Windows & Android thật)

> Các mục ghi ***(chưa kiểm chứng)*** là suy đoán từ code/cấu hình/tài liệu, chưa tái hiện trực tiếp trên điện thoại Android thật.

| Hiện tượng | Nguyên nhân | Cách sửa |
| --- | --- | --- |
| `npm : File C:\Program Files\nodejs\npm.ps1 cannot be loaded because running scripts is disabled on this system.` | Windows PowerShell chặn chạy script `.ps1` theo `ExecutionPolicy`. | Gọi `npm.cmd` / `npx.cmd` thay cho `npm` / `npx` (vd `npm.cmd ci`, `npx.cmd expo run:android`), dùng Command Prompt (`cmd`), hoặc chạy `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` nếu bạn được phép đổi chính sách máy. |
| `npm error code ENOTFOUND` / `getaddrinfo ENOTFOUND registry.npmjs.org` | Máy không kết nối được Internet tới npm registry, proxy/VPN chặn, hoặc mất mạng khi tải gói chưa có trong cache. | Kiểm tra kết nối mạng, VPN/proxy (xem `npm help config`), rồi chạy lại `npm ci`. |
| `adb devices` chỉ hiện `List of devices attached` (danh sách trống) | Chưa cắm điện thoại, cáp chỉ sạc không truyền dữ liệu, chưa bật Gỡ lỗi USB, chế độ USB chưa phù hợp, hoặc thiếu USB driver của hãng máy. | Đổi cáp USB truyền dữ liệu, kiểm tra lại mục **4.3**, đổi chế độ USB trên điện thoại (thử *Truyền tệp / MTP*), thử cổng USB khác; cài USB driver tương ứng nếu Windows Device Manager báo thiếu driver. |
| `adb devices` hiện `unauthorized` *(chưa kiểm chứng)* | Chưa bấm chấp nhận khóa gỡ lỗi RSA trên màn hình điện thoại. | Mở khóa màn hình điện thoại, bấm **Cho phép** ở hộp thoại *Allow USB debugging*. Nếu không hiện hộp thoại: rút cáp, vào *Tùy chọn nhà phát triển* → *Thu hồi quyền gỡ lỗi USB*, rồi cắm lại và chạy `adb devices`. |
| `adb devices` hiện `offline` *(chưa kiểm chứng)* | Phiên kết nối adb hoặc cổng USB bị treo. | Rút cáp cắm lại, tắt/bật lại **Gỡ lỗi USB**, rồi chạy `adb kill-server` và `adb start-server` (hoặc `adb devices`). |
| PowerShell báo không nhận lệnh `java` hoặc `adb`, hoặc `JAVA_HOME` / `ANDROID_HOME` trống *(chưa kiểm chứng)* | Chưa thêm biến môi trường hoặc chưa mở cửa sổ PowerShell mới sau khi sửa `Path`. | Làm lại mục **4.2**, đóng hết terminal cũ và mở cửa sổ PowerShell mới để nạp lại biến. |
| Lỗi phiên bản Node.js khi cài hoặc chạy Expo *(chưa kiểm chứng)* | Đang dùng Node quá cũ (`< 22.13.0`) hoặc dòng lẻ (23, 25) không nằm trong `engines.node` của `expo@58.1.5`. | Cài Node **22 LTS** (`>= 22.13.0`), mở PowerShell mới kiểm tra `node -v`, xóa `mobile/node_modules` và chạy lại `npm ci`. |
| Lỗi build Java / Gradle khi máy cài nhiều bản JDK *(chưa kiểm chứng)* | `JAVA_HOME` đang trỏ tới JDK khác (ví dụ JDK 21 dùng cho `backend/`), trong khi React Native `0.88.2` cấu hình Java 17. | Đặt `JAVA_HOME` tạm thời trong cửa sổ PowerShell build Android về thư mục JDK 17 (hoặc đặt mặc định ở mục **4.2**), xác nhận `java -version` ra `17.x` trước khi chạy `npx expo run:android`. |
| Lỗi thiếu Android SDK Platform 37, Build-Tools `37.0.0`, NDK `27.1.12297006`, hoặc chưa chấp nhận giấy phép SDK *(chưa kiểm chứng)* | Android Studio mới cài chỉ có một phần SDK/Build-Tools (ví dụ có API 37 nhưng thiếu Build-Tools `37.0.0` hoặc NDK). | Mở Android Studio → **Settings > Languages & Frameworks > Android SDK**, cài đủ các mục ở cuối mục **4.1**, chấp nhận license khi được hỏi, rồi chạy lại `npx expo run:android`. |
| Trên màn hình đăng nhập báo: `Chưa cấu hình EXPO_PUBLIC_API_BASE_URL trong file .env.` *(chưa kiểm chứng trên thiết bị)* | Chưa tạo `mobile/.env`, để trống dòng `EXPO_PUBLIC_API_BASE_URL`, hoặc Metro chưa nạp lại sau khi tạo `.env`. | Tạo `mobile/.env` theo mục **4.5**, điền `<LINK_BACKEND>`, rồi dừng Metro và chạy `npx expo start --dev-client -c`. |
| Trên màn hình đăng nhập báo: `Địa chỉ Backend phải là HTTPS origin hợp lệ (không kèm đường dẫn /api/v1).` *(chưa kiểm chứng trên thiết bị)* | Giá trị trong `.env` dùng `http://`, kèm `/api/v1`, thiếu `https://`, hoặc có khoảng trắng/ký tự không hợp lệ. | Sửa `EXPO_PUBLIC_API_BASE_URL` thành dạng `https://<ten-mien>` (không kèm `/api/v1` hay đường dẫn con), rồi khởi động lại Metro với `-c`. |
| Trên màn hình đăng nhập báo: `Mobile không dùng localhost; vui lòng điền link HTTPS do Backend cung cấp.` *(chưa kiểm chứng trên thiết bị)* | `EXPO_PUBLIC_API_BASE_URL` đang trỏ `localhost`, `127.0.0.1`, `0.0.0.0`, hoặc `::1`. | Thay bằng `<LINK_BACKEND>` (link HTTPS do Backend cấp), không dùng `adb reverse` cho app mobile. |
| Bấm đăng nhập báo: `Không thể kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.` *(chưa kiểm chứng trên thiết bị)* | Có thể do **quên thay giá trị mẫu** `https://integration.example.invalid` trong `.env` (code `config.ts` không chặn host mẫu này), link Cloudflare Tunnel đã tắt/đổi, hoặc điện thoại mất mạng. | Kiểm tra `mobile/.env` đã thay bằng `<LINK_BACKEND>` mới nhất chưa; hỏi lại người phụ trách Backend xem server/tunnel còn chạy không; kiểm tra Internet trên điện thoại; chạy lại `npx expo start --dev-client -c`. |
| Sửa `.env` nhưng app vẫn gọi địa chỉ cũ *(chưa kiểm chứng trên thiết bị)* | Metro cache giá trị `EXPO_PUBLIC_*` từ lần chạy trước. | Dừng Metro (`Ctrl+C`), chạy `npx expo start --dev-client -c` và tải lại app trên điện thoại. |
| Báo `Vui lòng nhập MSSV hoặc tên đăng nhập, không dùng email.` hoặc `Tài khoản quản trị vui lòng đăng nhập trên UTH CHAT Web Admin.` *(chưa kiểm chứng trên thiết bị)* | Nhập email có ký tự `@`, hoặc dùng tài khoản chỉ có role `ADMIN` / `SYSTEM_ADMIN`. | Đăng nhập bằng MSSV/tên đăng nhập (không dùng email) của tài khoản người dùng thường. |
| Đăng nhập vào được `Hội thoại` nhưng thanh trạng thái báo `Đang kết nối tới máy chủ...`, `Mất kết nối. Đang kết nối lại...` hoặc `Không kết nối được tới máy chủ.` *(chưa kiểm chứng trên thiết bị)* | Tunnel/WebSocket bị gián đoạn, Backend chưa bật STOMP `/ws/v1/realtime`, hoặc `EXPO_PUBLIC_WS_URL` / `EXPO_PUBLIC_STOMP_HOST` trong `.env` còn giá trị cũ/sai. | Thử bấm nút kết nối lại trên thanh trạng thái; nếu có bỏ comment `EXPO_PUBLIC_WS_URL` hoặc `EXPO_PUBLIC_STOMP_HOST` trong `.env` thì kiểm tra lại hoặc comment đi để tự suy ra từ `EXPO_PUBLIC_API_BASE_URL`; hỏi Backend xác nhận đường hầm/service realtime đang chạy. |
| Mở bằng Expo Go bị lỗi thiếu native module / không đúng trải nghiệm dev build *(chưa kiểm chứng trên thiết bị)* | Mở dự án bằng app Expo Go thay vì bản Development Build. | Cài và mở app **UTH CHAT** đã build qua `npx expo run:android`, và chạy bundler bằng `npm start` (`expo start --dev-client`). |
| Điện thoại Xiaomi/Redmi/POCO từ chối cài APK debug qua USB *(chưa kiểm chứng)* | Cơ chế bảo mật bổ sung của MIUI/HyperOS. | Trong *Tùy chọn nhà phát triển*, kiểm tra bật thêm tùy chọn cho phép cài đặt ứng dụng qua USB (tên mục tùy phiên bản ROM) rồi chạy lại `npx expo run:android`. |

### Quy tắc bắt buộc
- **Dùng Expo Development Build** (`expo-dev-client`), không dựa vào Expo Go (đặc biệt cho các module native như WebRTC, LiveKit về sau).
- **Không dùng `localhost` hay HTTP LAN** trên mobile; dùng link HTTPS do Backend cung cấp trong `mobile/.env`.
- **Không commit `.env`, mật khẩu, token hay file ký ứng dụng** (`SEC-10` / `SEC-17`).
- **Quy trình Git:** Tạo nhánh `feat/<mã-task>-<mô-tả>` từ `origin/dev/mobile`, mở PR vào `dev/mobile`. Không push thẳng lên `main`.
