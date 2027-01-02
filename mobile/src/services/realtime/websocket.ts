import { Client, Versions, type IFrame, type IMessage } from '@stomp/stompjs';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { getApiBaseUrl } from '../api/config';

/**
- Kết nối STOMP 1.2 thuần tới `/ws/v1/realtime` (không SockJS)
- Bám sát `docs/contracts/realtime-protocol.md`, `dev/backend` và `dev/web/src/services/realtime.ts`.
- Không dùng `expo-crypto` hay `text-encoding` để chạy thẳng trên Expo Go không cần rebuild native.
 */

const QUEUE_DESTINATION = '/user/queue/realtime';
const PING_DESTINATION = '/app/realtime/ping';
const MESSAGES_DESTINATION = '/app/realtime/messages';
const RECEIPTS_DESTINATION = '/app/realtime/receipts';
const PROTOCOL_VERSION = '1.0' as const;
const CONTROL_CONVERSATION = '_control' as const;

const HEARTBEAT_MS = 10_000;
const STAGE_TIMEOUT_MS = 10_000;
const PING_INTERVAL_MS = 1_000;
const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_BASE_MS = 1_000;

const MAX_TEXT_CODEPOINTS = 4_000;
const MAX_BODY_BYTES = 32 * 1024;

const WSS_URL_PATTERN = /^wss:\/\/[^/\s?#]+(\/.*)?$/i;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1']);
const PLACEHOLDER_HOST_PATTERN = /example\.invalid|^<.*>$/i;

const AUTH_ERROR_CODES = new Set([
  'SESSION_REVOKED',
  'SESSION_UNAVAILABLE',
  'AUTH_TOKEN_INVALID',
  'ACCESS_TOKEN_EXPIRED',
]);

// --- Pure-JS UTF-8 helpers (an toàn cho Hermes / React Native) ---

export function encodeUtf8(input: string): Uint8Array {
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    let codePoint = input.charCodeAt(i);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff && i + 1 < input.length) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
      } else {
        codePoint = 0xfffd;
      }
    } else if (codePoint >= 0xdc00 && codePoint <= 0xdfff) {
      codePoint = 0xfffd;
    }

    if (codePoint <= 0x7f) {
      bytes.push(codePoint);
    } else if (codePoint <= 0x7ff) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint <= 0xffff) {
      bytes.push(
        0xe0 | (codePoint >> 12),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return new Uint8Array(bytes);
}

export function decodeUtf8(bytes: Uint8Array): string {
  let result = '';
  let i = 0;
  while (i < bytes.length) {
    const b0 = bytes[i++];
    if (b0 < 0x80) {
      result += String.fromCharCode(b0);
    } else if ((b0 & 0xe0) === 0xc0 && i < bytes.length) {
      const b1 = bytes[i++];
      result += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
    } else if ((b0 & 0xf0) === 0xe0 && i + 1 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      result += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
    } else if ((b0 & 0xf8) === 0xf0 && i + 2 < bytes.length) {
      const b1 = bytes[i++];
      const b2 = bytes[i++];
      const b3 = bytes[i++];
      const cp =
        ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
      const offset = cp - 0x10000;
      result += String.fromCharCode(0xd800 + (offset >> 10), 0xdc00 + (offset & 0x3ff));
    } else {
      result += '\ufffd';
    }
  }
  return result;
}

function ensureTextEncodingPolyfill() {
  const g = globalThis as {
    TextEncoder?: new () => { encode: (str?: string) => Uint8Array };
    TextDecoder?: new () => { decode: (input?: Uint8Array | ArrayBufferView | ArrayBuffer) => string };
  };

  if (typeof g.TextEncoder === 'undefined') {
    g.TextEncoder = class SimpleTextEncoder {
      encode(str = ''): Uint8Array {
        return encodeUtf8(str);
      }
    };
  }

  if (typeof g.TextDecoder === 'undefined') {
    g.TextDecoder = class SimpleTextDecoder {
      decode(input?: Uint8Array | ArrayBufferView | ArrayBuffer): string {
        if (!input) return '';
        if (input instanceof Uint8Array) return decodeUtf8(input);
        if (input instanceof ArrayBuffer) return decodeUtf8(new Uint8Array(input));
        return decodeUtf8(new Uint8Array(input.buffer, input.byteOffset, input.byteLength));
      }
    };
  }
}

// --- Pure-JS UUID v4 helper ---

export function createUuid(): string {
  const gCrypto = (globalThis as {
    crypto?: {
      randomUUID?: () => string;
      getRandomValues?: (arr: Uint8Array) => Uint8Array;
    };
  }).crypto;

  if (typeof gCrypto?.randomUUID === 'function') {
    return gCrypto.randomUUID();
  }

  const bytes = new Uint8Array(16);
  if (typeof gCrypto?.getRandomValues === 'function') {
    gCrypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// --- Config resolution ---

function extractHostname(url: string): string {
  const withoutScheme = url.replace(/^wss:\/\//i, '').replace(/^https:\/\//i, '');
  const authority = withoutScheme.split('/')[0].split('?')[0].split('#')[0];
  if (authority.startsWith('[')) {
    const closeIdx = authority.indexOf(']');
    return closeIdx === -1 ? authority.toLowerCase() : authority.slice(0, closeIdx + 1).toLowerCase();
  }
  return authority.split(':')[0].toLowerCase();
}

export interface ResolvedRealtimeConfig {
  wssUrl: string;
  stompHost: string;
}

function tryGetApiBaseUrl(): string | null {
  try {
    return getApiBaseUrl();
  } catch {
    return null;
  }
}

function isQuickTunnelHost(host: string): boolean {
  return host.toLowerCase().endsWith('.trycloudflare.com');
}

function ensureRealtimePath(wssUrl: string): string {
  const normalized = wssUrl.replace(/\/+$/, '');
  return /^wss:\/\/[^/\s?#]+$/i.test(normalized)
    ? `${normalized}/ws/v1/realtime`
    : normalized;
}

export function resolveRealtimeConfig(): ResolvedRealtimeConfig {
  const apiBaseUrl = tryGetApiBaseUrl();
  const envWsRaw = process.env.EXPO_PUBLIC_WS_URL?.trim();
  let wssUrl: string;

  if (envWsRaw && !PLACEHOLDER_HOST_PATTERN.test(envWsRaw)) {
    const normalized = envWsRaw.replace(/\/+$/, '').replace(/^https:\/\//i, 'wss://');
    if (!WSS_URL_PATTERN.test(normalized)) {
      throw new Error('EXPO_PUBLIC_WS_URL phải là địa chỉ wss:// hợp lệ.');
    }
    const wsHostname = extractHostname(normalized);
    if (LOCAL_HOSTS.has(wsHostname)) {
      throw new Error('Mobile không dùng localhost cho WebSocket; vui lòng điền link wss:// của Backend.');
    }

    const apiHostname = apiBaseUrl ? extractHostname(apiBaseUrl) : null;
    if (
      apiBaseUrl &&
      apiHostname &&
      isQuickTunnelHost(wsHostname) &&
      isQuickTunnelHost(apiHostname) &&
      wsHostname !== apiHostname
    ) {
      // Bỏ qua link Cloudflare quick tunnel cũ còn sót trong EXPO_PUBLIC_WS_URL.
      wssUrl = `${apiBaseUrl.replace(/^https:\/\//i, 'wss://')}/ws/v1/realtime`;
    } else {
      wssUrl = ensureRealtimePath(normalized);
    }
  } else {
    const resolvedApiBaseUrl = apiBaseUrl ?? getApiBaseUrl();
    wssUrl = `${resolvedApiBaseUrl.replace(/^https:\/\//i, 'wss://')}/ws/v1/realtime`;
  }

  const wsHost = extractHostname(wssUrl);
  const envHostRaw = process.env.EXPO_PUBLIC_STOMP_HOST?.trim();
  const isStaleQuickTunnelHost =
    Boolean(envHostRaw) &&
    isQuickTunnelHost(envHostRaw!.toLowerCase()) &&
    isQuickTunnelHost(wsHost) &&
    envHostRaw!.toLowerCase() !== wsHost;
  const stompHost =
    envHostRaw && !PLACEHOLDER_HOST_PATTERN.test(envHostRaw) && !isStaleQuickTunnelHost
      ? envHostRaw
      : wsHost;

  return { wssUrl, stompHost };
}

// --- Public types ---

export type Week2EnvelopeType =
  | 'MESSAGE'
  | 'ACK_SERVER'
  | 'ACK_PERSISTED'
  | 'RECEIPT_UPDATE'
  | 'CALL_STATE'
  | 'ERROR'
  | 'PING'
  | 'PONG';

export interface RealtimeEnvelope<TPayload = Record<string, unknown>> {
  protocolVersion: typeof PROTOCOL_VERSION;
  type: Week2EnvelopeType;
  requestId: string;
  messageId?: string;
  conversationId: string;
  payload: TPayload;
}

export interface IncomingMessagePayload {
  text: string;
  senderId: string;
  sentAt: string;
  seq?: string;
}

export interface AckServerPayload {
  storedAt: string;
  seq?: string;
}

export interface ErrorPayload {
  code: string;
  message: string;
  retryable: boolean;
  retryAfterSeconds?: number;
}

export type RealtimeStatus =
  | 'connecting'
  | 'ready'
  | 'reconnecting'
  | 'failed'
  | 'auth-required';

export interface IncomingMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  text: string;
  sentAt: string;
}

export interface RealtimeError {
  requestId: string;
  code: string;
  message: string;
  retryable: boolean;
}

export interface OutgoingMessage {
  requestId: string;
  messageId: string;
  conversationId: string;
  text: string;
}

export interface ReadReceiptEvent {
  messageId: string;
  conversationId: string;
  userId: string;
  occurredAt?: string;
}

export type CallMediaType = 'VIDEO' | 'AUDIO';
export type CallState = 'RINGING' | 'ACCEPTED' | 'ENDED';
export type CallEndReason =
  | 'CANCELLED'
  | 'REJECTED'
  | 'MISSED'
  | 'BUSY'
  | 'HANGUP'
  | 'DISCONNECTED'
  | 'FAILED';

export interface IncomingCallStateEvent {
  requestId: string;
  conversationId: string;
  callId: string;
  state: CallState;
  media: CallMediaType;
  callerId: string;
  calleeId: string;
  activeDeviceId: string | null;
  startedAt: string;
  ringExpiresAt?: string;
  acceptedAt?: string;
  endedAt?: string;
  reason?: CallEndReason;
}

const CALL_MEDIA_SET = new Set<CallMediaType>(['VIDEO', 'AUDIO']);
const CALL_STATE_SET = new Set<CallState>(['RINGING', 'ACCEPTED', 'ENDED']);
const CALL_END_REASON_SET = new Set<CallEndReason>([
  'CANCELLED',
  'REJECTED',
  'MISSED',
  'BUSY',
  'HANGUP',
  'DISCONNECTED',
  'FAILED',
]);

function isCallMediaType(value: unknown): value is CallMediaType {
  return typeof value === 'string' && CALL_MEDIA_SET.has(value as CallMediaType);
}

function isCallState(value: unknown): value is CallState {
  return typeof value === 'string' && CALL_STATE_SET.has(value as CallState);
}

function isCallEndReason(value: unknown): value is CallEndReason {
  return typeof value === 'string' && CALL_END_REASON_SET.has(value as CallEndReason);
}

function parseCallStateEvent(
  requestId: string,
  conversationId: string,
  payload: Record<string, unknown>,
): IncomingCallStateEvent | null {
  if (!conversationId || conversationId === CONTROL_CONVERSATION) return null;
  const {
    callId,
    state,
    media,
    callerId,
    calleeId,
    activeDeviceId,
    startedAt,
    ringExpiresAt,
    acceptedAt,
    endedAt,
    reason,
  } = payload;
  if (
    typeof callId !== 'string' ||
    callId.length === 0 ||
    !isCallState(state) ||
    !isCallMediaType(media) ||
    typeof callerId !== 'string' ||
    callerId.length === 0 ||
    typeof calleeId !== 'string' ||
    calleeId.length === 0 ||
    (activeDeviceId !== null && typeof activeDeviceId !== 'string') ||
    typeof startedAt !== 'string' ||
    startedAt.length === 0
  ) {
    return null;
  }
  if (
    state === 'ENDED' &&
    (typeof endedAt !== 'string' || endedAt.length === 0 || !isCallEndReason(reason))
  ) {
    return null;
  }
  return {
    requestId,
    conversationId,
    callId,
    state,
    media,
    callerId,
    calleeId,
    activeDeviceId,
    startedAt,
    ...(typeof ringExpiresAt === 'string' ? { ringExpiresAt } : {}),
    ...(typeof acceptedAt === 'string' ? { acceptedAt } : {}),
    ...(typeof endedAt === 'string' ? { endedAt } : {}),
    ...(isCallEndReason(reason) ? { reason } : {}),
  };
}

export interface RealtimeHandlers {
  getAccessToken: () => string | null;
  refreshAccessToken?: () => Promise<string | null>;
  onStatus: (status: RealtimeStatus, detail?: string) => void;
  onMessage: (message: IncomingMessage) => void;
  onAck: (messageId: string, conversationId: string, storedAt?: string) => void;
  onReceipt?: (receipt: ReadReceiptEvent) => void;
  onCallState?: (event: IncomingCallStateEvent) => void;
  onError: (error: RealtimeError) => void;
}

export interface RealtimeConnection {
  send: (message: OutgoingMessage) => boolean;
  sendReadReceipt: (conversationId: string, messageId: string) => boolean;
  /** `force`: bỏ client hiện tại (có thể đã chết sau khi mất mạng) rồi kết nối lại ngay. */
  reconnect: (options?: { force?: boolean }) => void;
  stop: () => void;
}

function encodeMessage({ requestId, messageId, conversationId, text }: OutgoingMessage): string {
  return JSON.stringify({
    protocolVersion: PROTOCOL_VERSION,
    type: 'MESSAGE',
    requestId,
    messageId,
    conversationId: String(conversationId),
    payload: { text },
  });
}

export function validateRealtimeText(text: string): string | null {
  if (!text || text.trim().length === 0) {
    return 'Tin nhắn phải có ít nhất một ký tự khác khoảng trắng.';
  }
  if (Array.from(text).length > MAX_TEXT_CODEPOINTS) {
    return 'Tin nhắn tối đa 4.000 ký tự.';
  }
  const sample = encodeMessage({
    requestId: createUuid(),
    messageId: createUuid(),
    conversationId: '9'.repeat(19),
    text,
  });
  return encodeUtf8(sample).length > MAX_BODY_BYTES
    ? 'Tin nhắn vượt quá dung lượng cho phép.'
    : null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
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

export function openRealtimeConnection(
  handlers: RealtimeHandlers,
  overrideConfig?: ResolvedRealtimeConfig,
): RealtimeConnection {
  ensureTextEncodingPolyfill();

  let current: Client | null = null;
  let ready = false;
  let stopped = false;
  let attempts = 0;
  let refreshing = false;
  let lastAppState: AppStateStatus = (AppState.currentState ?? 'active') as AppStateStatus;
  let stageTimer: ReturnType<typeof setTimeout> | null = null;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  function clearTimers() {
    if (stageTimer !== null) {
      clearTimeout(stageTimer);
      stageTimer = null;
    }
    if (pingTimer !== null) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function dropClient() {
    const client = current;
    current = null;
    ready = false;
    clearTimers();
    if (client) {
      void client.deactivate({ force: true });
    }
  }

  function halt(status: 'failed' | 'auth-required', detail?: string) {
    dropClient();
    handlers.onStatus(status, detail);
  }

  function handleAuthExpired(detail?: string) {
    dropClient();
    if (stopped) return;
    if (!handlers.refreshAccessToken || refreshing || attempts >= MAX_RECONNECT_ATTEMPTS) {
      halt('auth-required', detail);
      return;
    }

    refreshing = true;
    attempts += 1;
    handlers.onStatus('reconnecting', detail ?? 'Đang làm mới phiên đăng nhập...');

    void handlers
      .refreshAccessToken()
      .then((newToken) => {
        refreshing = false;
        if (stopped) return;
        if (!newToken) {
          halt('auth-required', detail);
          return;
        }
        connect();
      })
      .catch(() => {
        refreshing = false;
        if (!stopped) {
          halt('auth-required', detail);
        }
      });
  }

  function scheduleReconnect(detail?: string) {
    dropClient();
    if (stopped) return;
    if (attempts >= MAX_RECONNECT_ATTEMPTS) {
      handlers.onStatus('failed', detail ?? 'Không thể kết nối tới máy chủ chat.');
      return;
    }
    const delay = RECONNECT_BASE_MS * 2 ** attempts;
    attempts += 1;
    handlers.onStatus('reconnecting', detail);
    reconnectTimer = setTimeout(connect, delay + Math.random() * delay * 0.25);
  }

  function startStage() {
    if (stageTimer !== null) {
      clearTimeout(stageTimer);
    }
    stageTimer = setTimeout(() => {
      scheduleReconnect('Hết thời gian chờ phản hồi từ máy chủ chat.');
    }, STAGE_TIMEOUT_MS);
  }

  function connect() {
    if (stopped || current) return;

    let config: ResolvedRealtimeConfig;
    try {
      config = overrideConfig ?? resolveRealtimeConfig();
    } catch (err) {
      halt(
        'failed',
        err instanceof Error ? err.message : 'Chưa cấu hình địa chỉ WebSocket trong .env.',
      );
      return;
    }

    const token = handlers.getAccessToken();
    if (!token) {
      halt('auth-required');
      return;
    }

    const pingIds = new Set<string>();

    // Không gán `debug` để tránh ghi header Authorization (chứa token) ra log.
    const client = new Client({
      brokerURL: config.wssUrl,
      stompVersions: new Versions(['1.2']),
      connectHeaders: {
        host: config.stompHost,
        Authorization: `Bearer ${token}`,
      },
      heartbeatIncoming: HEARTBEAT_MS,
      heartbeatOutgoing: HEARTBEAT_MS,
      reconnectDelay: 0,
      ...(Platform.OS !== 'web'
        ? {
            forceBinaryWSFrames: true,
            appendMissingNULLonIncoming: true,
          }
        : {}),
    });

    current = client;

    function sendPing() {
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
        if (stageTimer !== null) {
          clearTimeout(stageTimer);
          stageTimer = null;
        }
        if (pingTimer !== null) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        ready = true;
        attempts = 0;
        handlers.onStatus('ready');
      } else if (type === 'ACK_SERVER') {
        if (messageId) {
          const storedAt = typeof payload.storedAt === 'string' ? payload.storedAt : undefined;
          handlers.onAck(messageId, conversationId, storedAt);
        }
      } else if (type === 'ERROR') {
        handlers.onError({
          requestId,
          code: typeof payload.code === 'string' ? payload.code : 'UNKNOWN_ERROR',
          message:
            typeof payload.message === 'string'
              ? payload.message
              : 'Không gửi được tin nhắn.',
          retryable: payload.retryable === true,
        });
      } else if (type === 'RECEIPT_UPDATE') {
        if (
          messageId &&
          payload.status === 'READ' &&
          typeof payload.userId === 'string'
        ) {
          handlers.onReceipt?.({
            messageId,
            conversationId,
            userId: payload.userId,
            occurredAt: typeof payload.occurredAt === 'string' ? payload.occurredAt : undefined,
          });
        }
      } else if (type === 'CALL_STATE') {
        const callState = parseCallStateEvent(requestId, conversationId, payload);
        if (callState) {
          handlers.onCallState?.(callState);
        }
      } else if (type === 'MESSAGE') {
        const { text, senderId, sentAt } = payload;
        if (
          messageId &&
          typeof text === 'string' &&
          typeof senderId === 'string' &&
          typeof sentAt === 'string'
        ) {
          handlers.onMessage({
            messageId,
            conversationId,
            senderId,
            text,
            sentAt,
          });
        }
      }
    }

    client.onConnect = () => {
      if (current !== client) return;
      startStage();
      client.subscribe(QUEUE_DESTINATION, handleFrame, { id: 'realtime-1', ack: 'auto' });
      sendPing();
      pingTimer = setInterval(sendPing, PING_INTERVAL_MS);
    };

    client.onStompError = (frame: IFrame) => {
      if (current !== client) return;
      const code = frame.headers['x-uth-error-code'] ?? '';
      const message = frame.headers['message'] || 'Lỗi xác thực kết nối STOMP.';
      if (AUTH_ERROR_CODES.has(code)) {
        handleAuthExpired(message);
      } else if (code === 'ACCESS_DENIED') {
        halt('failed', message);
      } else {
        scheduleReconnect(message);
      }
    };

    client.onWebSocketClose = (event: CloseEvent) => {
      if (current !== client) return;
      if (event?.reason && AUTH_ERROR_CODES.has(event.reason)) {
        handleAuthExpired();
      } else {
        scheduleReconnect();
      }
    };

    startStage();
    client.activate();
  }

  const appStateSub = AppState.addEventListener('change', (nextState) => {
    const cameToForeground =
      (lastAppState === 'background' || lastAppState === 'inactive') &&
      nextState === 'active';
    lastAppState = nextState;

    if (cameToForeground && !stopped && (!current || !current.connected || !ready)) {
      attempts = 0;
      dropClient();
      handlers.onStatus('reconnecting', 'Đang kết nối lại sau khi mở lại ứng dụng...');
      connect();
    }
  });

  handlers.onStatus('connecting');
  connect();

  return {
    send(message: OutgoingMessage): boolean {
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
    sendReadReceipt(conversationId: string, messageId: string): boolean {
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
            conversationId: String(conversationId),
            payload: { status: 'READ' },
          }),
        });
        return true;
      } catch {
        return false;
      }
    },
    reconnect(options?: { force?: boolean }) {
      if (stopped) return;
      if (current) {
        if (!options?.force) return;
        // dropClient gỡ `current` trước khi deactivate nên mọi callback của client cũ bị bỏ qua.
        dropClient();
      }
      clearTimers();
      attempts = 0;
      handlers.onStatus('connecting');
      connect();
    },
    stop() {
      stopped = true;
      appStateSub.remove();
      dropClient();
    },
  };
}

// --- Wrapper tương thích ngược với API cũ (wsService) ---

export interface ConnectOptions {
  wssUrl: string;
  virtualHost: string;
  accessToken: string;
  onReady?: () => void;
  onMessage?: (env: RealtimeEnvelope<IncomingMessagePayload>) => void;
  onAckServer?: (env: RealtimeEnvelope<AckServerPayload>) => void;
  onError?: (env: RealtimeEnvelope<ErrorPayload>) => void;
  onStompError?: (errorCode: string | undefined, message: string) => void;
  onClose?: () => void;
}

class WebSocketService {
  private connection: RealtimeConnection | null = null;

  connect(options: ConnectOptions) {
    this.disconnect();
    this.connection = openRealtimeConnection(
      {
        getAccessToken: () => options.accessToken,
        onStatus: (status, detail) => {
          if (status === 'ready') {
            options.onReady?.();
          } else if (status === 'auth-required' || status === 'failed') {
            if (detail) {
              options.onStompError?.(status === 'auth-required' ? 'AUTH_ERROR' : undefined, detail);
            }
            options.onClose?.();
          } else if (status === 'reconnecting') {
            options.onClose?.();
          }
        },
        onMessage: (message) => {
          options.onMessage?.({
            protocolVersion: PROTOCOL_VERSION,
            type: 'MESSAGE',
            requestId: createUuid(),
            messageId: message.messageId,
            conversationId: message.conversationId,
            payload: {
              text: message.text,
              senderId: message.senderId,
              sentAt: message.sentAt,
            },
          });
        },
        onAck: (messageId, conversationId, storedAt) => {
          options.onAckServer?.({
            protocolVersion: PROTOCOL_VERSION,
            type: 'ACK_SERVER',
            requestId: createUuid(),
            messageId,
            conversationId,
            payload: {
              storedAt: storedAt ?? new Date().toISOString(),
            },
          });
        },
        onError: (error) => {
          options.onError?.({
            protocolVersion: PROTOCOL_VERSION,
            type: 'ERROR',
            requestId: error.requestId,
            conversationId: CONTROL_CONVERSATION,
            payload: {
              code: error.code,
              message: error.message,
              retryable: error.retryable,
            },
          });
        },
      },
      { wssUrl: options.wssUrl, stompHost: options.virtualHost },
    );
  }

  sendMessage(
    conversationId: string,
    text: string,
    existingMessageId?: string,
  ): { requestId: string; messageId: string } | null {
    const validationError = validateRealtimeText(text);
    if (validationError) {
      throw new Error(validationError);
    }
    const requestId = createUuid();
    const messageId = existingMessageId ?? createUuid();
    const sent = this.connection?.send({
      requestId,
      messageId,
      conversationId: String(conversationId),
      text,
    });
    return sent ? { requestId, messageId } : null;
  }

  disconnect() {
    this.connection?.stop();
    this.connection = null;
  }
}

export const wsService = new WebSocketService();