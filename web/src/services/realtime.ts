import { Client, Versions, type IFrame, type IMessage } from '@stomp/stompjs';
import {
  endSession,
  getSession,
  getSessionToken,
  isRenewable,
  onSessionRenewed,
  SessionEndedError,
} from './session';

/** Kết nối STOMP tới `/ws/v1/realtime` theo docs/contracts/realtime-protocol.md. */

const QUEUE_DESTINATION = '/user/queue/realtime';
const PING_DESTINATION = '/app/realtime/ping';
const MESSAGES_DESTINATION = '/app/realtime/messages';
const RECEIPTS_DESTINATION = '/app/realtime/receipts';
const PROTOCOL_VERSION = '1.0';
const CONTROL_CONVERSATION = '_control';

const HEARTBEAT_MS = 10_000;
/** Thời gian chờ cho từng chặng: mở socket → CONNECTED, rồi CONNECTED → PONG. */
const STAGE_TIMEOUT_MS = 10_000;
const PING_INTERVAL_MS = 1_000;
const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_BASE_MS = 1_000;

const MAX_TEXT_CODE_POINTS = 4_000;
const MAX_BODY_BYTES = 32 * 1024;

export type RealtimeStatus =
  | 'connecting'
  | 'ready'
  | 'reconnecting'
  /** Hết lượt tự kết nối lại, chờ người dùng bấm. */
  | 'failed'
  /** Phiên không còn dùng được, phải đăng nhập lại. */
  | 'auth-required';

export interface IncomingMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  text: string;
  sentAt: string;
}

export interface IncomingReceipt {
  messageId: string;
  conversationId: string;
  userId: string;
  status: 'READ';
  occurredAt: string;
}

export interface RealtimeError {
  requestId: string;
  message: string;
  retryable: boolean;
}

interface RealtimeHandlers {
  onStatus: (status: RealtimeStatus) => void;
  onMessage: (message: IncomingMessage) => void;
  /** `storedAt` là giờ server lưu tin lần đầu. */
  onAck: (messageId: string, conversationId: string, storedAt?: string) => void;
  onReceipt: (receipt: IncomingReceipt) => void;
  onError: (error: RealtimeError) => void;
}

export interface OutgoingMessage {
  requestId: string;
  messageId: string;
  conversationId: string;
  text: string;
}

export interface RealtimeConnection {
  /** Chỉ gửi khi đã nhận PONG. Trả về false nếu frame chưa được đưa vào socket. */
  send: (message: OutgoingMessage) => boolean;
  /** Gửi biên nhận đã đọc tới `/app/realtime/receipts`. Trả về false nếu socket chưa sẵn sàng. */
  sendReadReceipt: (conversationId: string, messageId: string) => boolean;
  /** Bắt đầu đợt kết nối mới sau khi đã hết lượt tự động. */
  reconnect: () => void;
  stop: () => void;
}

/** UUID v4. Không dùng crypto.randomUUID vì hàm này không có khi mở web bằng http://<IP LAN>. */
export function createUuid(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function encodeMessage({ requestId, messageId, conversationId, text }: OutgoingMessage): string {
  return JSON.stringify({
    protocolVersion: PROTOCOL_VERSION,
    type: 'MESSAGE',
    requestId,
    messageId,
    conversationId,
    payload: { text },
  });
}

/** Trả về lý do nếu nội dung vượt giới hạn của contract, ngược lại trả về null. */
export function validateRealtimeText(text: string): string | null {
  if (Array.from(text).length > MAX_TEXT_CODE_POINTS) {
    return 'Tin nhắn tối đa 4.000 ký tự.';
  }
  const sample = encodeMessage({
    requestId: createUuid(),
    messageId: createUuid(),
    conversationId: '9'.repeat(19),
    text,
  });
  return new TextEncoder().encode(sample).length > MAX_BODY_BYTES
    ? 'Tin nhắn vượt quá dung lượng cho phép.'
    : null;
}

function realtimeUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/v1/realtime`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function parseEnvelope(body: string) {
  try {
    const root = asRecord(JSON.parse(body));
    const payload = asRecord(root?.payload);
    if (!root || !payload || root.protocolVersion !== PROTOCOL_VERSION) return null;
    const { type, requestId, messageId, conversationId } = root;
    if (typeof requestId !== 'string' || typeof conversationId !== 'string') return null;
    return {
      type,
      requestId,
      conversationId,
      messageId: typeof messageId === 'string' ? messageId : null,
      payload,
    };
  } catch {
    return null;
  }
}

export function openRealtimeConnection(handlers: RealtimeHandlers): RealtimeConnection {
  /** Client đang dùng. Mọi callback của client khác đều bị bỏ qua. */
  let current: Client | null = null;
  /** Kết nối chỉ thuộc về phiên đang mở lúc tạo, không dùng token của phiên khác. */
  const owner = getSession();
  /** Tăng mỗi khi bỏ kết nối, để lượt đang chờ lấy token biết nó đã cũ. */
  let turn = 0;
  let rejectedToken: string | undefined;
  /** Đã hết lượt tự kết nối lại. Có mạng hoặc có token mới thì thử lại. */
  let exhausted = false;
  let ready = false;
  let stopped = false;
  let attempts = 0;
  let stageTimer: number | undefined;
  let pingTimer: number | undefined;
  let reconnectTimer: number | undefined;

  function clearTimers() {
    window.clearTimeout(stageTimer);
    window.clearInterval(pingTimer);
    window.clearTimeout(reconnectTimer);
  }

  /** Đóng socket ngay và cắt mọi callback của client hiện tại. */
  function dropClient() {
    const client = current;
    current = null;
    ready = false;
    turn += 1;
    clearTimers();
    if (client) void client.deactivate({ force: true });
  }

  function halt(status: 'failed' | 'auth-required') {
    dropClient();
    handlers.onStatus(status);
  }

  function scheduleReconnect() {
    dropClient();
    if (attempts >= MAX_RECONNECT_ATTEMPTS) {
      exhausted = true;
      handlers.onStatus('failed');
      return;
    }
    const delay = RECONNECT_BASE_MS * 2 ** attempts;
    attempts += 1;
    handlers.onStatus('reconnecting');
    reconnectTimer = window.setTimeout(connect, delay + Math.random() * delay * 0.25);
  }

  function startStage() {
    window.clearTimeout(stageTimer);
    stageTimer = window.setTimeout(scheduleReconnect, STAGE_TIMEOUT_MS);
  }

  /** Trả về false nếu `code` không phải lỗi xác thực. */
  function handleAuthError(code: string, token: string): boolean {
    if (!owner) return false;
    if (isRenewable(code) && rejectedToken === undefined) {
      // Đúng hạn token cũ thì backend đóng socket. Thường token mới đã có sẵn nên nối lại được ngay.
      rejectedToken = token;
      dropClient();
      handlers.onStatus('reconnecting');
      void connect();
      return true;
    }
    if (!isRenewable(code) && code !== 'SESSION_REVOKED' && code !== 'SESSION_UNAVAILABLE') return false;
    halt('auth-required');
    endSession(owner, code === 'SESSION_UNAVAILABLE' ? 'account-unavailable' : 'expired');
    return true;
  }

  async function connect() {
    if (stopped || current) return;
    if (!owner) {
      halt('auth-required');
      return;
    }
    exhausted = false;
    turn += 1;
    const thisTurn = turn;
    let token: string;
    try {
      token = await getSessionToken(owner, rejectedToken);
    } catch (error) {
      if (stopped || turn !== thisTurn) return;
      if (error instanceof SessionEndedError) halt('auth-required');
      else scheduleReconnect();
      return;
    }
    if (stopped || turn !== thisTurn) return;

    const pingIds = new Set<string>();
    // Không gán `debug`: thư viện ghi cả header CONNECT (chứa token) vào đó.
    const client = new Client({
      brokerURL: realtimeUrl(),
      stompVersions: new Versions(['1.2']),
      connectHeaders: { host: window.location.hostname, Authorization: `Bearer ${token}` },
      heartbeatIncoming: HEARTBEAT_MS,
      heartbeatOutgoing: HEARTBEAT_MS,
      reconnectDelay: 0,
    });
    current = client;

    function ping() {
      if (current !== client || !client.connected) return;
      const requestId = createUuid();
      pingIds.add(requestId);
      client.publish({
        destination: PING_DESTINATION,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          protocolVersion: PROTOCOL_VERSION,
          type: 'PING',
          requestId,
          conversationId: CONTROL_CONVERSATION,
          payload: {},
        }),
      });
    }

    function handleFrame(frame: IMessage) {
      if (current !== client) return;
      const envelope = parseEnvelope(frame.body);
      if (!envelope) return;
      const { type, requestId, messageId, conversationId, payload } = envelope;

      if (type === 'PONG') {
        if (ready || !pingIds.has(requestId)) return;
        window.clearTimeout(stageTimer);
        window.clearInterval(pingTimer);
        ready = true;
        rejectedToken = undefined;
        attempts = 0;
        handlers.onStatus('ready');
      } else if (type === 'ACK_SERVER') {
        const { storedAt } = payload;
        if (messageId) {
          handlers.onAck(
            messageId,
            conversationId,
            typeof storedAt === 'string' ? storedAt : undefined,
          );
        }
      } else if (type === 'ERROR') {
        handlers.onError({
          requestId,
          message: typeof payload.message === 'string' ? payload.message : 'Không gửi được tin nhắn.',
          retryable: payload.retryable === true,
        });
      } else if (type === 'MESSAGE') {
        const { text, senderId, sentAt } = payload;
        if (
          messageId &&
          typeof text === 'string' &&
          typeof senderId === 'string' &&
          typeof sentAt === 'string'
        ) {
          handlers.onMessage({ messageId, conversationId, senderId, text, sentAt });
        }
      } else if (type === 'RECEIPT_UPDATE') {
        const { status: receiptStatus, userId, occurredAt } = payload;
        if (
          messageId &&
          receiptStatus === 'READ' &&
          typeof userId === 'string' &&
          typeof occurredAt === 'string'
        ) {
          handlers.onReceipt({ messageId, conversationId, userId, status: 'READ', occurredAt });
        }
      }
    }

    client.onConnect = () => {
      if (current !== client) return;
      startStage();
      client.subscribe(QUEUE_DESTINATION, handleFrame, { id: 'realtime-1', ack: 'auto' });
      ping();
      pingTimer = window.setInterval(ping, PING_INTERVAL_MS);
    };
    client.onStompError = (frame: IFrame) => {
      if (current !== client) return;
      const code = frame.headers['x-uth-error-code'];
      if (handleAuthError(code, token)) return;
      if (code === 'ACCESS_DENIED') halt('failed');
      else scheduleReconnect();
    };
    client.onWebSocketClose = (event: CloseEvent) => {
      if (current !== client) return;
      // Khi token hết hạn, backend chỉ đóng socket kèm lý do chứ không gửi STOMP ERROR.
      if (!handleAuthError(event.reason, token)) scheduleReconnect();
    };

    startStage();
    client.activate();
  }

  function reconnect() {
    if (stopped || current) return;
    clearTimers();
    attempts = 0;
    handlers.onStatus('connecting');
    void connect();
  }

  function resume() {
    if (exhausted) reconnect();
  }

  const stopListening = onSessionRenewed(resume);
  window.addEventListener('online', resume);
  handlers.onStatus('connecting');
  void connect();

  return {
    send(message) {
      if (!ready || !current?.connected) return false;
      try {
        current.publish({
          destination: MESSAGES_DESTINATION,
          headers: { 'content-type': 'application/json' },
          body: encodeMessage(message),
        });
        return true;
      } catch {
        return false;
      }
    },
    sendReadReceipt(conversationId, messageId) {
      if (!ready || !current?.connected) return false;
      try {
        current.publish({
          destination: RECEIPTS_DESTINATION,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            protocolVersion: PROTOCOL_VERSION,
            type: 'RECEIPT_UPDATE',
            requestId: createUuid(),
            messageId,
            conversationId,
            payload: { status: 'READ' },
          }),
        });
        return true;
      } catch {
        return false;
      }
    },
    reconnect,
    stop() {
      stopped = true;
      stopListening();
      window.removeEventListener('online', resume);
      dropClient();
    },
  };
}
