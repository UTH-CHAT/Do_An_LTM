# Backend — UTH CHAT (Spring Boot Modular Monolith)

- **Stack:** Java 21 LTS, Spring Boot, Maven Wrapper (`mvnw`), Spring Security, Spring WebSocket (STOMP), Spring Data JPA, Flyway, Redis, Springdoc OpenAPI.
- **Các module dự kiến:**
  - `auth` — Đăng nhập, JWT và thu hồi refresh token. MFA quản trị thuộc mức S (`SEC-13`).
  - `user` — Hồ sơ người dùng, tìm kiếm theo phạm vi chính sách.
  - `conversation` — Hội thoại 1-1/nhóm, thành viên, vai trò.
  - `messaging` — Tin nhắn, receipt và `ACK_SERVER` sau khi commit DB. Reaction thuộc mức S.
  - `attachment` — Kiểm tra MIME, đuôi, tên và dung lượng tệp. Lưu riêng trong object storage và kiểm tra quyền qua Backend trên mọi lượt tải. ClamAV thuộc mức S (`SEC-14`).
  - `signaling` — Trao đổi SDP/ICE cho cuộc gọi WebRTC 1-1 qua STUN/TURN.
  - `meeting` — Phòng họp SFU thuộc mức S. Lịch sử cuộc gọi thuộc mức C.
  - `workspace` & `task` — Workspace và danh sách công việc với quyền Owner/Member, người được giao, deadline và lọc My Tasks.
  - `sync` — Đồng bộ cursor, idempotent UUID.
  - `maintenance` & `administration` — Bảo trì do `SYSTEM_ADMIN` điều khiển, chặn giao dịch mới và lượt tải mới, audit log, health check và backup/restore.

---

## Khung hiện có (tuần 2)

- Spring Boot 4.2.1, Java 21, Maven Wrapper. Package gốc `vn.edu.uth.chat`.
- Tuần 2 mới có 5 module: `auth`, `user`, `conversation`, `messaging`, `common`. Các module khác ở danh sách trên thêm sau.
- Đã có: bảng dữ liệu, đăng nhập và `/users/me` (W2-BE-04), WebSocket STOMP realtime (W2-BE-06), lưu phiên, làm mới phiên và đăng xuất (W2-BE-07), đồng bộ WebSocket với đăng xuất và chống rò token vào log (W2-BE-09), danh sách phòng chat (W3-BE-01), lịch sử tin nhắn (W3-BE-02).

```
backend/
├── .env.example                 Mẫu biến môi trường (chép thành .env)
├── pom.xml                      Thư viện. Muốn sửa phải báo nhóm trước
└── src/main/
    ├── java/vn/edu/uth/chat/
    │   ├── auth/                Đăng nhập, JWT, lưu phiên, refresh, logout
    │   ├── user/                Người dùng, /users/me
    │   ├── conversation/        Hội thoại, thành viên
    │   ├── messaging/           Tin nhắn, WebSocket STOMP
    │   └── common/              Dùng chung. Muốn sửa phải báo nhóm trước
    │       ├── config/          Security, CORS, PasswordEncoder Argon2id
    │       ├── error/           ApiError { code, message, requestId } và xử lý lỗi
    │       └── web/             Gắn requestId cho mỗi request
    └── resources/
        ├── application.yml      Cấu hình chung
        ├── application-dev.yml  Profile dev: mở CORS localhost, mở Swagger
        └── db/migration/        File SQL Flyway (V1__..., V2__...)
```

### WebSocket STOMP realtime (W2-BE-06)

- Endpoint: `/ws/v1/realtime` (STOMP 1.2, không SockJS).
- Frame `CONNECT` phải gửi `Authorization: Bearer <accessToken>`; token được kiểm và phiên được đóng theo `expiresAt`.
- Hỗ trợ `PING`/`PONG`, gửi tin qua `/app/realtime/messages` và nhận kết quả trên `/user/queue/realtime`.
- Tin được kiểm hội thoại/thành viên, lưu DB và chỉ phát `ACK_SERVER`/`MESSAGE` sau commit thành công.
- Lưu lỗi trả `TEMPORARY_FAILURE` và không phát tin; vi phạm quyền trả `ACCESS_DENIED`.
- Giới hạn frame WebSocket 64 KiB và preserve receive order cho inbound STOMP.

Các kịch bản đã test tích hợp:

- PING/PONG.
- A gửi tiếng Việt và emoji, lưu DB, A nhận ACK_SERVER, B nhận MESSAGE đúng nội dung.
- C gửi vào phòng 101 bị từ chối và không lưu/broadcast.
- A gửi nhiều tin liên tiếp, B nhận đủ và đúng thứ tự.
- Tin 4.000 emoji nằm trong giới hạn frame.
- Phiên listener hết hạn token bị đóng và không fanout.

### Lịch sử tin nhắn (W3-BE-02)

`GET /api/v1/conversations/{conversationId}/messages?limit=50&beforeCursor=...`, header `Authorization: Bearer <accessToken>`.

- Không gửi `beforeCursor` thì nhận trang mới nhất. Trong một trang, `seq` tăng dần (tin cũ ở trên). `limit` từ 1 đến 100, mặc định 50.
- Muốn xem tin cũ hơn: gửi lại `nextCursor` vào `beforeCursor`. `nextCursor` là `null` thì đã hết.
- `resumeCursor` chỉ có ở trang đầu, để dành cho API bù tin `/messages/sync` (W3-BE-04, chưa làm). Không dùng nó làm `beforeCursor`.
- Cursor có chữ ký và chỉ dùng được cho đúng người, đúng phòng đã nhận nó. Client giữ nguyên chuỗi, không tự tạo hay sửa. Đổi `JWT_SECRET` thì cursor cũ hết dùng được.
- Lỗi: 400 `INVALID_REQUEST` khi `limit`, cursor hoặc id phòng sai; 401 khi thiếu/sai token; 403 `ACCESS_DENIED` khi không ở trong phòng, phòng không tồn tại hoặc tài khoản bị khóa.
- `seq` là số thứ tự tin trong từng phòng (V6), chỉ được cấp qua `ConversationService.allocateNextSeq` trong transaction ghi tin. Code hay SQL thêm tin nhắn mà thiếu `seq` sẽ bị MySQL từ chối.
- **Trước khi chạy bản có V6 lần đầu, tắt hết backend bản cũ đang dùng chung database.** Bản cũ không ghi `seq` nên không gửi được tin sau V6.
- Frame WebSocket chưa gửi `seq`, vì contract chỉ cho gửi khi client bật profile `cursor-v1`.

Những gì `common` đã làm sẵn:

| Việc | Cách hoạt động |
|---|---|
| Định dạng lỗi | Mọi lỗi trả JSON `{ "code", "message", "requestId" }` đúng `ApiError` trong `docs/contracts/openapi.yaml`, kèm `Cache-Control: no-store`. |
| Mã lỗi | 400 `INVALID_REQUEST`, 401 `AUTH_TOKEN_INVALID` khi thiếu/sai token, 401 `ACCESS_TOKEN_EXPIRED` khi token đúng chữ ký nhưng hết hạn, 401 `SESSION_REVOKED` khi phiên của token đã đăng xuất, 401 `REFRESH_TOKEN_INVALID` khi không làm mới được phiên (đều kèm `WWW-Authenticate: Bearer`), 403 `ACCESS_DENIED`, 404 `INVALID_REQUEST`, 415 `UNSUPPORTED_MEDIA_TYPE`, 500 `INTERNAL_ERROR`. Lỗi 500 không trả chi tiết ra ngoài, chỉ ghi vào log. |
| requestId | Server tạo UUID mới cho mỗi request, trả ở header `X-Request-Id` và trong thân lỗi. Mỗi dòng log có `[requestId]` để tra lỗi. |
| Trả lỗi từ code nghiệp vụ | `throw new ApiException(HttpStatus.UNAUTHORIZED, ErrorCode.INVALID_CREDENTIALS, "Thông tin đăng nhập không hợp lệ.")` |
| Security | Chặn tất cả mặc định, không dùng session. Chỉ mở `/actuator/health`, `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh` và `POST /api/v1/auth/logout`. Các API khác cần `Authorization: Bearer <accessToken>`. Swagger chỉ mở ở profile dev. |
| Mật khẩu | Bean `PasswordEncoder` dùng Argon2id. Inject vào để băm/kiểm mật khẩu, không tự viết hàm băm. |
| CORS | Profile dev cho phép `http://localhost:5173` (Vite) và `http://localhost:8080`. |

> 404 tạm dùng mã `INVALID_REQUEST` vì contract v0.4 chưa có mã riêng cho "không tìm thấy". Khi contract bổ sung thì sửa ở `common/error/ApiErrors.java`.

---

## Đăng nhập, làm mới phiên và đăng xuất (W2-BE-04, W2-BE-07)

| API | Cách gọi |
|---|---|
| `POST /api/v1/auth/login` | Header `X-Auth-Client: web` hoặc `mobile`. Body JSON đúng ba trường `identifier`, `password`, `rememberMe`. Không gửi Bearer token. |
| `POST /api/v1/auth/refresh` | Không có body, trả 200 và cặp token mới. Xem [Làm mới phiên](#làm-mới-phiên). |
| `POST /api/v1/auth/logout` | Không có body, trả 204. Xem [Đăng xuất](#đăng-xuất). |
| `GET /api/v1/users/me` | Header `Authorization: Bearer <accessToken>`. |

Access token sống 900 giây, ký HS256 bằng `JWT_SECRET`. Đổi `JWT_SECRET` thì mọi token đã cấp mất hiệu lực.

Mỗi lần login tạo một phiên riêng trong bảng `auth_sessions` (V5). Database chỉ lưu hash SHA-256 của refresh token. Access token mang id phiên trong claim `sid`.

### Làm mới phiên

Gọi khi access token hết hạn. Cách gửi token giống hệt logout (bảng ở mục [Đăng xuất](#đăng-xuất)).

- Trả `accessToken`, `tokenType`, `expiresIn`, `sessionExpiresAt`, `sessionScope`, không có `user`. Mobile có thêm `refreshToken` trong JSON, Web nhận qua `Set-Cookie`.
- **Mỗi refresh token chỉ dùng được một lần.** Dùng xong phải lưu token mới. Hai request cùng token: một cái 200, cái kia 401. Client chỉ nên cho một lần refresh chạy tại một thời điểm.
- Phiên giữ nguyên `sid` và hạn 7 ngày tính từ lúc login. Gần hết hạn phiên thì `expiresIn` nhỏ hơn 900; còn dưới 1 giây thì coi như hết hạn.
- Token thiếu, lạ, đã dùng, đã đăng xuất, quá hạn hoặc tài khoản bị khóa: cùng một lỗi 401 `REFRESH_TOKEN_INVALID`. Tài khoản bị khóa thì phiên bị thu hồi luôn.
- Server đã xoay token mà client không nhận được phản hồi thì client có thể phải đăng nhập lại.
- **Chờ refresh xong rồi mới logout, và logout bằng token mới.** Logout bằng token đã bị xoay vẫn trả 204, nhưng phiên với token mới vẫn sống.

### Đăng xuất

| Kênh | Cách gửi |
|---|---|
| Web | `X-Auth-Client: web`, cookie `__Host-uth_refresh`, `Origin` nằm trong `app.security.cors-allowed-origins`. Không gửi Bearer. Phản hồi luôn có `Set-Cookie` xóa cookie. |
| Mobile | `X-Auth-Client: mobile`, `Authorization: Bearer <refreshToken>` (**refresh** token, không phải access token). Không gửi `Origin`, không gửi cookie phiên Web. |

- Thiếu token, token lạ hoặc đã đăng xuất vẫn trả 204. Vì vậy 204 không chứng minh phiên có tồn tại.
- Web thiếu/sai `Origin` hoặc mobile có `Origin`: 403 `ORIGIN_NOT_ALLOWED`. Trộn hai kênh: 400 `INVALID_REQUEST`. Các lỗi này không đổi trạng thái phiên.
- Sau logout, access token của phiên đó bị từ chối ngay ở REST (401 `SESSION_REVOKED`), kết nối WebSocket đang mở của phiên đó nhận STOMP `ERROR` (`x-uth-error-code: SESSION_REVOKED`) rồi bị ngắt, và mở kết nối STOMP mới cũng trả `SESSION_REVOKED`. Phiên khác của cùng người vẫn dùng được.
- `cors-allowed-origins` mặc định rỗng: khi triển khai phải khai báo địa chỉ Web, nếu không refresh và logout Web luôn trả 403.
- Swagger UI luôn gửi `Origin`, nên không thử được refresh và logout kênh mobile ở đó. Dùng Postman hoặc curl.

### Hạn chế hiện tại

- Token cấp trước khi có bảng `auth_sessions` không còn dùng được. Người dùng đăng nhập lại một lần.
- **Khóa tài khoản chưa tự thu hồi phiên.** Phiên chỉ bị thu hồi nếu có refresh trong lúc tài khoản đang bị khóa. Chức năng khóa tài khoản sau này phải thu hồi mọi phiên của tài khoản đó, nếu không phiên cũ dùng lại được sau khi mở khóa.
- Refresh xong, access token cũ vẫn dùng được tới khi hết hạn của chính nó (tối đa 900 giây).
- **Origin lạ nhận 403 dạng chữ `Invalid CORS request`**, không phải JSON `ORIGIN_NOT_ALLOWED`, vì bộ lọc CORS của Spring chặn trước.
- Chưa có việc dọn phiên hết hạn, nên bảng `auth_sessions` lớn dần.
- Tài khoản bị khóa thì `/users/me` từ chối ngay (403 `SESSION_UNAVAILABLE`).
- **Tài khoản mẫu có thể lộ qua thời gian phản hồi.** Hash trong `V2__seed_data.sql` dùng tham số Argon2id nặng hơn `PasswordEncoder` của dự án, nên đăng nhập sai vào tài khoản mẫu chậm hơn tài khoản không tồn tại. Chỉ ảnh hưởng dữ liệu dev, sẽ sửa bằng migration dev riêng.
- Login chưa kiểm `Origin` theo kênh, login và refresh chưa giới hạn số lần gọi (429), chưa có phiên `maintenance`.

---

## Chạy trên Windows (cho người mới)

### 1. Cài đặt (một lần)

| Phần mềm | Ghi chú | Kiểm tra |
|---|---|---|
| **JDK 21** | Ví dụ Eclipse Temurin 21. Khi cài, tick "Set JAVA_HOME". | `java -version` ra `21.x` |
| **Docker Desktop** | Bật Docker Desktop trước khi chạy MySQL và trước khi chạy test. | `docker info` không báo lỗi |
| **Git** | | `git --version` |

Không cần cài Maven: dùng `mvnw` có sẵn trong thư mục `backend/`.

### 2. Tạo file cấu hình (một lần)

Mở PowerShell ở thư mục gốc repo:

```powershell
Copy-Item infra\.env.example infra\.env
Copy-Item backend\.env.example backend\.env
```

- Sửa `infra/.env`: đặt `MYSQL_PASSWORD` và `MYSQL_ROOT_PASSWORD` mới. Nếu máy đã có MySQL khác chiếm cổng 3306 thì đổi `MYSQL_PORT=3307` (xem bảng lỗi ở bước 6).
- Sửa `backend/.env`: `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` **phải giống** `infra/.env`; `DB_PORT` phải bằng `MYSQL_PORT`. Đặt `JWT_SECRET` là chuỗi ngẫu nhiên dài tối thiểu 32 ký tự. Tạo nhanh bằng PowerShell:

  ```powershell
  [Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
  ```

Hai file `.env` đã nằm trong `.gitignore`. **Không commit file `.env`, không gửi mật khẩu lên nhóm chat.**

### 3. Bật MySQL

```powershell
docker compose -f infra/docker-compose.yml up -d mysql
docker compose -f infra/docker-compose.yml ps
```

Chờ cột STATUS báo `healthy` (khoảng 20–30 giây lần đầu). Chỉ bật service `mysql`; tuần 2 chưa dùng Redis, MinIO.

Tắt MySQL khi không dùng: `docker compose -f infra/docker-compose.yml stop mysql` (dữ liệu vẫn giữ).

### 4. Chạy backend

```powershell
cd backend
.\mvnw spring-boot:run
```

Lệnh này tự chạy profile `dev`. Thấy dòng `Started UthChatBackendApplication` là chạy được. Lần đầu sẽ tải thư viện, mất vài phút.

Kiểm tra:

| Địa chỉ | Kết quả đúng |
|---|---|
| http://localhost:8080/actuator/health | `{"status":"UP"}` |
| http://localhost:8080/swagger-ui.html | Trang Swagger UI |
| http://localhost:8080/api/v1/users/me | 401, JSON `{"code":"AUTH_TOKEN_INVALID", ...}` (chưa gửi token nên đúng là 401) |

Máy khác trong LAN gọi bằng `http://<IP-LAN-của-máy-chạy-backend>:8080`. Nếu không gọi được, mở cổng 8080 trong Windows Firewall.

Máy khác không cùng mạng: xem [Mở backend qua Cloudflare Tunnel](#mở-backend-qua-cloudflare-tunnel).

### 5. Chạy test

```powershell
cd backend
.\mvnw verify
```

Test tự bật một MySQL riêng trong Docker (Testcontainers), không đụng tới MySQL ở bước 3. **Docker Desktop phải đang chạy.** Không được bỏ test (`-DskipTests`) khi mở PR.

### 6. Các lỗi hay gặp

| Lỗi | Nguyên nhân và cách sửa |
|---|---|
| `Bind for 0.0.0.0:3306 failed: port is already allocated` hoặc `ports are not available` | Máy đã có MySQL khác chiếm cổng 3306, thường là MySQL cài thẳng trên Windows (service `MySQL80`, `MySQL84`, xem bằng `Get-Service *mysql*`). Cách 1: cho MySQL Docker dùng cổng khác, đặt `MYSQL_PORT=3307` trong `infra/.env` **và** `DB_PORT=3307` trong `backend/.env`, rồi chạy lại bước 3. Cách 2: tắt tạm MySQL của Windows bằng PowerShell **Run as Administrator**: `Stop-Service MySQL84`. |
| `Access denied for user 'uth_user'` | Mật khẩu trong `backend/.env` khác `infra/.env`. Nếu đã đổi mật khẩu sau lần chạy MySQL đầu tiên thì MySQL vẫn giữ mật khẩu cũ: sửa lại cho khớp mật khẩu cũ, hoặc xóa dữ liệu MySQL bằng `docker compose -f infra/docker-compose.yml down -v` (**mất toàn bộ dữ liệu trong MySQL dev**). |
| `Communications link failure` | MySQL chưa bật hoặc chưa `healthy`. Xem lại bước 3. |
| `Thiếu JWT_SECRET` hoặc `JWT_SECRET quá ngắn` | Chưa có `backend/.env`, hoặc `JWT_SECRET` dưới 32 ký tự. Xem bước 2. |
| `Port 8080 was already in use` | Có chương trình khác dùng cổng 8080. Đặt `SERVER_PORT=8081` trong `backend/.env`. |
| Test báo `Could not find a valid Docker environment` | Docker Desktop chưa bật. |
| `release version 21 not supported` hoặc lỗi phiên bản Java | `JAVA_HOME` đang trỏ tới bản Java khác. Kiểm tra `java -version` và biến môi trường `JAVA_HOME`. |
| `Validate failed: Migrations have failed validation` | Có người sửa file migration đã chạy rồi. Không sửa file cũ, thêm file `V<số mới>__...sql`. |
| `Schema-validation: missing table` | Entity chưa có bảng tương ứng trong migration. Thêm migration tạo bảng. |

---

## Mở backend qua Cloudflare Tunnel

Dùng khi nhóm web, mobile ở mạng khác cần gọi backend đang chạy trên máy bạn. Chỉ dùng cho dev.

**Cài (một lần)**, xong thì mở lại PowerShell:

```powershell
winget install --id Cloudflare.cloudflared
```

Cài xong mà terminal trong IntelliJ báo không nhận lệnh `cloudflared` thì mở PowerShell bên ngoài IntelliJ để chạy.

**Chạy:** bật backend trước (http://localhost:8080/actuator/health phải báo `UP`), rồi mở cửa sổ PowerShell khác:

```powershell
cloudflared tunnel --url http://localhost:8080
```

Lệnh in ra link dạng `https://<link-tunnel>`. Giữ cửa sổ này mở trong lúc dùng.

**Kiểm tra** (thay `<link-tunnel>` bằng link vừa có):

```powershell
curl.exe -i "https://<link-tunnel>/actuator/health"      # 200
curl.exe -i "https://<link-tunnel>/api/v1/users/me"      # 401 AUTH_TOKEN_INVALID (chưa gửi token)
```

Nếu báo `Could not resolve host` hoặc lỗi 530/1016: link mới có thể mất 10 đến 20 phút mới vào được. Cứ để yên cửa sổ cloudflared và thử lại sau. **Đừng chạy lại lệnh**, vì link mới phải chờ lại từ đầu.

**Tắt:** nhấn `Ctrl+C` ở cửa sổ đang chạy cloudflared.

**Lưu ý:**

- Link **đổi mỗi lần chạy lại**, phải gửi link mới cho nhóm.
- Ai có link đều gọi được backend của bạn: chỉ gửi trong nhóm, tắt khi không dùng.
- **Không ghi link thật vào repo** (README, code, `.env.example`).

---

## Quy ước làm việc

- **Ai làm module nào thì chỉ sửa trong package của module đó** (`auth`, `user`, `conversation`, `messaging`).
- **Muốn sửa `pom.xml`, `common/`, `application*.yml` hay file migration của người khác: báo nhóm trước**, vì ảnh hưởng mọi người.
- Thêm bảng bằng file Flyway mới trong `src/main/resources/db/migration/`. Không bật `ddl-auto=update`. Xem README trong thư mục đó.
- Lỗi trả ra ngoài phải dùng mã trong `ErrorCode` (khớp contract). Cần mã mới thì sửa contract trước.
- Không ghi mật khẩu, JWT secret vào code hay file cấu hình được commit. Giá trị bí mật chỉ nằm trong `.env` hoặc biến môi trường.
- Mỗi task một nhánh `feat/<mã-task>-<mô-tả>` tạo từ `dev/backend`, mở PR vào `dev/backend`. Trước khi mở PR chạy `.\mvnw verify` phải đạt.

### `GET /api/v1/attachments`
Liệt kê tệp đã gửi trong mọi phòng mà người gọi đang là thành viên (**W4-BE-12**), mới nhất trước.

- **Query params (đều tùy chọn):** `conversationId` để chỉ lấy một phòng; `beforeId` lấy từ `nextBeforeId` của trang trước; `limit` từ 1 đến 100, mặc định 50.
- **Response `200 OK`:** `{ items, nextBeforeId }`. `nextBeforeId` là `null` thì đã hết.
- Tệp tải lên mà chưa gửi thành tin thì không xuất hiện. `messageId` là tin đầu tiên chứa tệp.
- **Lỗi:** `400` tham số sai; `401` thiếu/sai token; `403` `FORBIDDEN_CONVERSATION_ACCESS` khi `conversationId` không phải phòng của mình.

### `GET /api/v1/conversations/{conversationId}/messages/sync`
Đồng bộ tin nhắn tăng dần của hội thoại sau khi reconnect (**W3-BE-04**).

- **Path params:**
  - `conversationId`: ID hội thoại.
- **Query params:**
  - `afterCursor` (bắt buộc): lần đầu lấy từ `resumeCursor` của API cũ (`GET /conversations/{id}/messages`), các lần sau lấy từ `nextCursor` hoặc `resumeCursor` của lần đồng bộ trước.
  - `limit` (tùy chọn): số lượng tin tối đa mỗi trang.
- **Response `200 OK`:**
  - `items`: danh sách tin nhắn mới theo thứ tự tăng dần.
  - `nextCursor`: con trỏ để lấy trang tiếp theo (nếu còn).
  - `resumeCursor`: con trỏ dùng để tiếp tục đồng bộ sau trang cuối.
- **Lỗi:**
  - `400`: tham số không hợp lệ.
  - `401` / `403`: chưa xác thực hoặc không có quyền truy cập hội thoại.
  - `409` (`CursorResetRequired`): cursor sai, hết hạn, lệch hội thoại hoặc snapshot không còn khả dụng.