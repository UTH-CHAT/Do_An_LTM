# Frontend Web — UTH CHAT

- **Stack:** React, TypeScript, Vite, Tailwind CSS / shadcn/ui, React Router, Zustand, TanStack Query, Axios, STOMP.js, Dexie.js (IndexedDB), WebRTC browser API, LiveKit Client SDK.
- **Chức năng cốt lõi (MoSCoW - M):**
  - Giao diện 3 cột (Rail + Danh sách hội thoại + Khung chat + Chi tiết), hỗ trợ Light/Dark mode.
  - Offline-first queue bằng Dexie.js (`LOCAL_PENDING` -> `SENT_SERVER` -> `SYNCED`).
  - Kết nối `WSS/STOMP` có reconnect (backoff + jitter) và đồng bộ cursor.
  - Gọi 1-1 qua WebRTC (Coturn STUN/TURN) và họp nhóm + chia sẻ màn hình qua LiveKit SDK.
  - Workspace & Kanban cơ bản (`To Do`, `In Progress`, `Review`, `Done`).
