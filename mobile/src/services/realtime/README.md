# `src/services/realtime/` — WebSocket / STOMP 1.2 dùng chung (W2-IOS-04)

- **Phạm vi:** Module dùng chung cho cả **Nhóm 9 (Android)** và **Nhóm 11 (iOS)**.
- **Người implement chính (Tuần 2):** Nhóm 11 (iOS — Leader `@hoangphuc348589-hub`).
- **Dependency:** **Chưa cài `@stomp/stompjs`** (mục 5 tài liệu Phạm vi API tuần 2 chờ ba Leader duyệt trước khi thêm vào `package.json`).

## Yêu cầu bắt buộc (tuần 2)
Bám theo `docs/contracts/realtime-protocol.md`:
- WebSocket thuần qua `wss://<host>/ws/v1/realtime`, subprotocol `v12.stomp` (không dùng SockJS).
- `CONNECT` gửi header `accept-version:1.2`, `host:<stomp-host>`, `heart-beat:10000,10000`, `Authorization:Bearer <accessToken>` (KHÔNG đưa JWT lên URL).
- `SUBSCRIBE` tới `/user/queue/realtime` với `id:realtime-1`, `ack:auto`.
- Gửi `PING` tới `/app/realtime/ping` và chờ `PONG` khớp `requestId` trước khi cho phép gửi `MESSAGE` tới `/app/realtime/messages`.
- Envelope tuân theo `protocolVersion: "1.0"` (xem `src/types/contracts.ts`).
- `types.ts` giữ sẵn interface `RealtimeClient` để Nhóm 9 tích hợp kiểm thử (`W2-AND-06`).
