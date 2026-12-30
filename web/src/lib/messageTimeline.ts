import type { ChatMessage } from '@/data/mockChat';

/** So sánh hai seq dạng chuỗi thập phân không có số 0 ở đầu, không ép sang number để khỏi mất chính xác. */
export function compareSeq(a: string, b: string): number {
  if (a.length !== b.length) return a.length - b.length;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** 0: đã biết seq. 1: server đã lưu nhưng frame realtime không kèm seq. 2: chưa được server xác nhận. */
function rankOf(message: ChatMessage): number {
  if (message.seq) return 0;
  return message.delivery && message.delivery.state !== 'sent' ? 2 : 1;
}

/**
 * Tin chưa có seq luôn mới hơn phần lịch sử đã tải nên đứng sau. Trong nhóm này chỉ xếp được theo giờ
 * server (chính xác tới giây) rồi theo thứ tự nhận; lần tải lịch sử kế tiếp sẽ bổ sung seq và xếp đúng.
 */
export function sortTimeline(messages: ChatMessage[]): ChatMessage[] {
  return [...messages].sort((a, b) => {
    const rank = rankOf(a);
    const byRank = rank - rankOf(b);
    if (byRank !== 0) return byRank;
    if (a.seq && b.seq) return compareSeq(a.seq, b.seq);
    if (rank === 1) return Date.parse(a.sentAt ?? '') - Date.parse(b.sentAt ?? '') || 0;
    return 0;
  });
}

/** Gộp theo id. Bản mới ghi đè bản cũ nhưng không làm mất seq đã biết. */
export function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  if (incoming.length === 0) return current;
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    const known = byId.get(message.id);
    byId.set(message.id, {
      ...known,
      ...message,
      seq: message.seq ?? known?.seq,
      seen: message.seen || known?.seen,
    });
  }
  return sortTimeline([...byId.values()]);
}

/**
 * Bỏ các tin đã lưu trên server nhưng cũ hơn `oldest`, vì giữa chúng và `oldest` có thể còn thiếu tin.
 * Tin đang gửi hoặc gửi lỗi chỉ có ở máy này nên luôn được giữ.
 */
export function dropOlderThan(messages: ChatMessage[], oldest: ChatMessage): ChatMessage[] {
  return messages.filter((message) => {
    if (rankOf(message) === 2) return true;
    if (message.seq && oldest.seq) return compareSeq(message.seq, oldest.seq) >= 0;
    // Cùng giây thì không biết tin nào cũ hơn: thà tạm sai thứ tự còn hơn làm mất tin.
    return Date.parse(message.sentAt ?? '') >= Date.parse(oldest.sentAt ?? '');
  });
}

export function formatTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

/** Nhãn ngày theo giờ địa phương: "Hôm nay", "Hôm qua" hoặc dd/MM/yyyy. */
export function formatDay(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Hôm nay';
  if (date.toDateString() === yesterday.toDateString()) return 'Hôm qua';
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Danh sách hội thoại: tin hôm nay hiện giờ, tin ngày khác hiện ngày. */
export function formatListTime(value: string): string {
  const day = formatDay(value);
  return day === 'Hôm nay' ? formatTime(value) : day;
}
