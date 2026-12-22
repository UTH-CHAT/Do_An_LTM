import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  BadgeCheck,
  Ban,
  Bell,
  Mail,
  MessageSquare,
  MoreHorizontal,
  Send,
  ShieldOff,
  Undo2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  getNameGroupLetter,
  getVietnameseFirstName,
  INCOMING_SIMULATED_CONTACT_ID,
  initialContacts,
  vietnameseCollator,
  type ContactPerson,
} from '@/data/contacts';
import { cn } from '@/lib/utils';
import { Button } from '../ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { AddFriendDialog } from './AddFriendDialog';

type ContactTab = 'friends' | 'requests' | 'sent' | 'blocked';
type SortOrder = 'asc' | 'desc';

const CONTACT_TABS: {
  id: ContactTab;
  label: string;
  icon: typeof Users;
  status: ContactPerson['status'];
  unit: string;
  empty: string;
}[] = [
  { id: 'friends', label: 'Danh sách bạn bè', icon: Users, status: 'friend', unit: 'bạn bè', empty: 'Bạn chưa có bạn bè nào' },
  { id: 'requests', label: 'Lời mời kết bạn', icon: UserPlus, status: 'received', unit: 'lời mời', empty: 'Không có lời mời kết bạn nào' },
  { id: 'sent', label: 'Lời mời đã gửi', icon: Send, status: 'sent', unit: 'lời mời', empty: 'Bạn chưa gửi lời mời nào' },
  { id: 'blocked', label: 'Đã chặn', icon: Ban, status: 'blocked', unit: 'người', empty: 'Bạn chưa chặn ai' },
];

const primaryButton =
  'h-9 rounded-lg bg-[#0B6B4C] px-3.5 text-[16px] font-semibold text-white hover:bg-[#084F38] dark:bg-[#0B6B4C] dark:text-white dark:hover:bg-[#0d7d59]';
const outlineButton =
  'h-9 gap-1.5 rounded-lg border-[#D9E2E5] px-3.5 text-[16px] font-semibold text-[#4D5F6B] hover:bg-[#E9EEF0] dark:border-[#2a303c] dark:bg-transparent dark:text-[#cbd5e1] dark:hover:bg-[#1b1f27]';
const menuItem =
  'flex min-h-[40px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[16.5px] font-medium hover:bg-[#E8F6EE] dark:hover:bg-[#232730]';

export function ContactsPanel({ initialEmail }: { initialEmail?: string }) {
  const [contacts, setContacts] = useState<ContactPerson[]>(initialContacts);
  const [activeTab, setActiveTab] = useState<ContactTab>('friends');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  // Tìm người mới nằm trong hộp thoại, chỉ mở khi người dùng bấm (hoặc đến từ ô tìm ở trang chủ)
  const [addFriendOpen, setAddFriendOpen] = useState(Boolean(initialEmail));
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [emailModalContact, setEmailModalContact] = useState<ContactPerson | null>(null);
  const [incomingToast, setIncomingToast] = useState<ContactPerson | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Close action menu on outside click or Escape
  useEffect(() => {
    if (!openMenuId) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpenMenuId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuId]);

  // Simulate incoming friend request after 5 seconds
  useEffect(() => {
    const timer = window.setTimeout(() => {
      let newlyReceived: ContactPerson | null = null;
      setContacts((prev) =>
        prev.map((person) => {
          if (person.id === INCOMING_SIMULATED_CONTACT_ID && person.status === 'none') {
            const updated: ContactPerson = {
              ...person,
              status: 'received',
              requestTime: 'Vừa xong',
            };
            newlyReceived = updated;
            return updated;
          }
          return person;
        }),
      );
      if (newlyReceived) {
        setIncomingToast(newlyReceived);
      }
    }, 5000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!actionToast) return;
    const timer = window.setTimeout(() => setActionToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [actionToast]);

  const receivedCount = useMemo(
    () => contacts.filter((contact) => contact.status === 'received').length,
    [contacts],
  );

  const activeTabMeta = CONTACT_TABS.find((tab) => tab.id === activeTab) ?? CONTACT_TABS[0];

  const tabContacts = useMemo(
    () =>
      contacts
        .filter((contact) => contact.status === activeTabMeta.status)
        .sort((a, b) => {
          const order =
            vietnameseCollator.compare(
              getVietnameseFirstName(a.fullName),
              getVietnameseFirstName(b.fullName),
            ) || vietnameseCollator.compare(a.fullName, b.fullName);
          return sortOrder === 'asc' ? order : -order;
        }),
    [contacts, activeTabMeta.status, sortOrder],
  );

  // Bạn bè chia theo chữ cái đầu của tên; các mục còn lại là một danh sách liền
  const groups = useMemo(() => {
    if (activeTab !== 'friends') return [{ letter: '', people: tabContacts }];
    const result: { letter: string; people: ContactPerson[] }[] = [];
    tabContacts.forEach((person) => {
      const letter = getNameGroupLetter(person.fullName);
      const last = result[result.length - 1];
      if (last?.letter === letter) last.people.push(person);
      else result.push({ letter, people: [person] });
    });
    return result;
  }, [activeTab, tabContacts]);

  const updateStatus = (
    contactId: string,
    nextStatus: ContactPerson['status'],
    toastMessage: string,
  ) => {
    setContacts((prev) =>
      prev.map((c) =>
        c.id === contactId
          ? {
              ...c,
              status: nextStatus,
              requestTime: nextStatus === 'sent' ? 'Vừa xong' : c.requestTime,
            }
          : c,
      ),
    );
    setActionToast(toastMessage);
    if (incomingToast?.id === contactId && nextStatus !== 'received') {
      setIncomingToast(null);
    }
  };

  const handleSendRequest = (person: ContactPerson) =>
    updateStatus(person.id, 'sent', `Đã gửi lời mời kết bạn tới ${person.fullName}.`);

  const handleRevokeRequest = (person: ContactPerson) =>
    updateStatus(person.id, 'none', `Đã thu hồi lời mời kết bạn với ${person.fullName}.`);

  const handleAcceptRequest = (person: ContactPerson) =>
    updateStatus(person.id, 'friend', `Bạn và ${person.fullName} đã trở thành bạn bè.`);

  const handleRejectRequest = (person: ContactPerson) =>
    updateStatus(person.id, 'none', `Đã từ chối lời mời kết bạn từ ${person.fullName}.`);

  const handleRemoveFriend = (person: ContactPerson) =>
    updateStatus(person.id, 'none', `Đã xóa ${person.fullName} khỏi danh sách bạn bè.`);

  const handleBlockUser = (person: ContactPerson) =>
    updateStatus(person.id, 'blocked', `Đã chặn ${person.fullName}.`);

  const handleUnblockUser = (person: ContactPerson) =>
    updateStatus(person.id, 'none', `Đã bỏ chặn ${person.fullName}.`);

  const renderFriendMenu = (person: ContactPerson) => {
    const isOpen = openMenuId === person.id;
    const openUp = tabContacts.length > 4 && tabContacts.indexOf(person) >= tabContacts.length - 3;
    const run = (action: () => void) => () => {
      setOpenMenuId(null);
      action();
    };

    return (
      <div ref={isOpen ? menuRef : undefined} className="relative">
        <button
          type="button"
          aria-label={`Tùy chọn cho ${person.fullName}`}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          onClick={() => setOpenMenuId(isOpen ? null : person.id)}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-[#4D5F6B] hover:bg-[#DDEBE4] hover:text-[#0B6B4C] dark:text-[#9aa3b2] dark:hover:bg-[#232730] dark:hover:text-[#f1f3f7]"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>

        {isOpen && (
          <div
            role="menu"
            className={cn(
              'absolute right-0 z-20 w-48 rounded-xl border border-[#D9E2E5] bg-white p-1.5 text-[#0F2430] shadow-lg dark:border-[#232730] dark:bg-[#161920] dark:text-[#f1f3f7]',
              openUp ? 'bottom-full mb-1' : 'top-full mt-1',
            )}
          >
            <button type="button" role="menuitem" className={menuItem} onClick={run(() => setEmailModalContact(person))}>
              <Mail className="h-4 w-4" />
              Xem thông tin
            </button>
            <button
              type="button"
              role="menuitem"
              className={menuItem}
              onClick={run(() => setActionToast(`Đã chọn nhắn tin với ${person.fullName}.`))}
            >
              <MessageSquare className="h-4 w-4" />
              Nhắn tin
            </button>
            <div className="my-1 h-px bg-[#D9E2E5] dark:bg-[#232730]" />
            <button type="button" role="menuitem" className={menuItem} onClick={run(() => handleBlockUser(person))}>
              <Ban className="h-4 w-4" />
              Chặn
            </button>
            <button
              type="button"
              role="menuitem"
              className={cn(menuItem, 'text-[#C62828] hover:bg-[#C62828]/10 dark:text-red-400 dark:hover:bg-red-500/15')}
              onClick={run(() => handleRemoveFriend(person))}
            >
              <UserMinus className="h-4 w-4" />
              Xóa bạn
            </button>
          </div>
        )}
      </div>
    );
  };

  const renderActions = (person: ContactPerson) => {
    if (person.status === 'friend') return renderFriendMenu(person);
    if (person.status === 'received') {
      return (
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => handleRejectRequest(person)} className={outlineButton}>
            Từ chối
          </Button>
          <Button type="button" onClick={() => handleAcceptRequest(person)} className={primaryButton}>
            Đồng ý
          </Button>
        </div>
      );
    }
    if (person.status === 'sent') {
      return (
        <Button type="button" variant="outline" onClick={() => handleRevokeRequest(person)} className={outlineButton}>
          <Undo2 className="h-4 w-4" />
          Thu hồi
        </Button>
      );
    }
    return (
      <Button type="button" variant="outline" onClick={() => handleUnblockUser(person)} className={outlineButton}>
        <ShieldOff className="h-4 w-4" />
        Bỏ chặn
      </Button>
    );
  };

  return (
    <section
      className="workspace-full-panel bg-white text-[#0F2430] dark:bg-[#090b0e] dark:text-[#f1f3f7]"
      aria-label="Danh bạ UTH Chat"
    >
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Cột trái: các mục danh bạ */}
        <aside className="shrink-0 border-b border-[#D9E2E5] dark:border-[#232730] dark:bg-[#121418] md:w-[280px] md:border-b-0 md:border-r lg:w-[320px]">
          <div className="flex h-16 items-center justify-between px-4">
            <h1 className="text-[22px] font-bold tracking-tight">Danh bạ</h1>
            <button
              type="button"
              onClick={() => setAddFriendOpen(true)}
              aria-label="Thêm bạn bằng email"
              title="Thêm bạn bằng email"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-[#0B6B4C] hover:bg-[#E8F6EE] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6B4C] dark:text-[#5eead4] dark:hover:bg-[#1b1f27]"
            >
              <UserPlus className="h-5 w-5" />
            </button>
          </div>

          <nav
            aria-label="Các mục danh bạ"
            className="no-scrollbar flex gap-1 overflow-x-auto px-2 pb-2 md:flex-col md:overflow-visible"
          >
            {CONTACT_TABS.map((tab) => {
              const TabIcon = tab.icon;
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => {
                    setOpenMenuId(null);
                    setActiveTab(tab.id);
                  }}
                  className={cn(
                    'flex h-11 shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 text-left text-[17px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B6B4C] md:h-12',
                    isActive
                      ? 'bg-[#E0F2E8] text-[#0B5A43] dark:bg-[#232833] dark:text-[#f1f3f7]'
                      : 'text-[#33454F] hover:bg-[#F1F6F3] dark:text-[#b6bdc9] dark:hover:bg-[#1b1f27]',
                  )}
                >
                  <TabIcon className="h-5 w-5 shrink-0" />
                  <span className="md:flex-1">{tab.label}</span>
                  {tab.id === 'requests' && receivedCount > 0 && (
                    <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#C62828] px-1.5 text-[12px] font-bold text-white">
                      {receivedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Cột phải: danh sách của mục đang chọn */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header className="flex min-h-[56px] shrink-0 items-center justify-between gap-3 border-b border-[#D9E2E5] px-4 dark:border-[#232730] md:h-16 md:px-6">
            <h2 className="min-w-0 text-[18px] font-bold md:text-[19px]">
              {activeTabMeta.label}
              <span className="ml-2 whitespace-nowrap text-[16px] font-medium text-[#4D5F6B] dark:text-[#9aa3b2]">
                {tabContacts.length} {activeTabMeta.unit}
              </span>
            </h2>
            {tabContacts.length > 1 && (
              <button
                type="button"
                onClick={() => setSortOrder((order) => (order === 'asc' ? 'desc' : 'asc'))}
                aria-label={sortOrder === 'asc' ? 'Đang xếp tên A đến Z, bấm để đảo' : 'Đang xếp tên Z đến A, bấm để đảo'}
                className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[16px] font-semibold text-[#4D5F6B] hover:bg-[#F1F6F3] dark:text-[#9aa3b2] dark:hover:bg-[#1b1f27]"
              >
                <ArrowUpDown className="h-4 w-4" />
                {sortOrder === 'asc' ? 'A–Z' : 'Z–A'}
              </button>
            )}
          </header>

          <div className="mobile-scroll-smooth min-h-0 flex-1 overflow-y-auto px-1.5 py-2 pb-[max(20px,env(safe-area-inset-bottom))] md:px-3">
            {tabContacts.length === 0 ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center px-5 text-center">
                <p className="text-[18px] font-semibold">{activeTabMeta.empty}</p>
                {activeTab === 'friends' && (
                  <Button type="button" onClick={() => setAddFriendOpen(true)} className={cn(primaryButton, 'mt-4 gap-1.5')}>
                    <UserPlus className="h-4 w-4" />
                    Thêm bạn
                  </Button>
                )}
              </div>
            ) : (
              groups.map((group) => (
                <section key={group.letter || activeTab} aria-label={group.letter ? `Tên vần ${group.letter}` : undefined}>
                  {group.letter && (
                    <h3 className="px-3 pb-1 pt-3 text-[16px] font-bold text-[#0B6B4C] dark:text-[#5eead4]">
                      {group.letter}
                    </h3>
                  )}
                  <ul>
                    {group.people.map((person) => (
                      <li
                        key={person.id}
                        className={cn(
                          'flex gap-3 rounded-lg px-3 py-2.5 hover:bg-[#F1F6F3] dark:hover:bg-[#1b1f27]',
                          person.status === 'friend'
                            ? 'items-center'
                            : 'flex-col sm:flex-row sm:items-center',
                        )}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <div className="relative shrink-0">
                            <div
                              className="flex h-12 w-12 items-center justify-center rounded-full text-[15px] font-bold text-white"
                              style={{ backgroundColor: person.avatarColor }}
                            >
                              {person.initials}
                            </div>
                            {person.online && (
                              <span
                                title="Đang trực tuyến"
                                className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500 dark:border-[#090b0e]"
                              />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-1.5 text-[18px] font-semibold leading-snug">
                              <span className="truncate">{person.fullName}</span>
                              {person.verified && (
                                <BadgeCheck
                                  className="h-4 w-4 shrink-0 text-[#0B6B4C] dark:text-[#5eead4]"
                                  aria-label="Đã xác thực"
                                />
                              )}
                            </p>
                            <p className="mt-0.5 truncate text-[16px] text-[#4D5F6B] dark:text-[#9aa3b2]">
                              {person.role} · {person.department}
                            </p>
                            {person.status === 'received' && person.requestNote && (
                              <p className="mt-1 text-[16px] leading-snug text-[#33454F] dark:text-[#cbd5e1]">
                                {person.requestNote}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className={cn('shrink-0', person.status !== 'friend' && 'pl-[60px] sm:pl-0')}>
                          {renderActions(person)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            )}
          </div>
        </div>
      </div>

      <AddFriendDialog
        open={addFriendOpen}
        initialEmail={initialEmail}
        contacts={contacts}
        onOpenChange={setAddFriendOpen}
        onSendRequest={handleSendRequest}
        onRevokeRequest={handleRevokeRequest}
        onAcceptRequest={handleAcceptRequest}
        onUnblock={handleUnblockUser}
      />

      {/* Dialog Xem email / thông tin liên hệ */}
      <Dialog
        open={Boolean(emailModalContact)}
        onOpenChange={(open) => {
          if (!open) setEmailModalContact(null);
        }}
      >
        <DialogContent className="w-[calc(100vw-24px)] max-w-sm rounded-2xl border border-[#D9E2E5] bg-white p-5 text-[#0F2430] dark:border-[#232730] dark:bg-[#121418] dark:text-[#f1f3f7] sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="text-[19px] font-bold text-[#0F2430] dark:text-[#f1f3f7]">
              Thông tin liên hệ
            </DialogTitle>
            <DialogDescription className="text-[16px] text-[#4D5F6B] dark:text-[#9aa3b2]">
              Tài khoản thành viên UTH
            </DialogDescription>
          </DialogHeader>

          {emailModalContact && (
            <div className="my-2 space-y-3">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                  style={{ backgroundColor: emailModalContact.avatarColor }}
                >
                  {emailModalContact.initials}
                </div>
                <div className="min-w-0">
                  <p className="break-words text-[18px] font-semibold text-[#0F2430] dark:text-[#f1f3f7]">
                    {emailModalContact.fullName}
                  </p>
                  <p className="text-[15.5px] text-[#4D5F6B] dark:text-[#9aa3b2]">
                    {emailModalContact.role} · {emailModalContact.department}
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[#D9E2E5] bg-[#F4F7F6] p-3.5 text-[16px] dark:border-[#232730] dark:bg-[#1b1f27]">
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                  <span className="text-[#4D5F6B] dark:text-[#9aa3b2]">Email UTH</span>
                  <span className="break-all font-semibold text-[#0B6B4C] dark:text-[#5eead4]">{emailModalContact.email}</span>
                </div>
                {emailModalContact.studentId && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4D5F6B] dark:text-[#9aa3b2]">MSSV</span>
                    <span className="font-semibold text-[#0F2430] dark:text-[#f1f3f7]">
                      {emailModalContact.studentId}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              onClick={() => setEmailModalContact(null)}
              className="h-10 w-full bg-[#0B6B4C] text-[17px] text-white hover:bg-[#084F38] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544] sm:w-auto"
            >
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Thông báo lời mời kết bạn mới sau 5 giây */}
      {incomingToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[max(14px,env(safe-area-inset-bottom))] left-[66px] right-3 z-50 rounded-xl border border-[#D9E2E5] bg-white p-3.5 shadow-lg dark:border-[#232730] dark:bg-[#161920] sm:bottom-5 sm:left-auto sm:right-5 sm:w-[340px] sm:p-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-[15px] font-semibold text-[#0B6B4C] dark:text-[#5eead4]">
              <Bell className="h-4 w-4" />
              <span>Lời mời kết bạn mới</span>
            </div>
            <button
              type="button"
              onClick={() => setIncomingToast(null)}
              aria-label="Đóng thông báo"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[#4D5F6B] hover:bg-[#E9EEF0] hover:text-[#0F2430] dark:text-[#9aa3b2] dark:hover:bg-[#232730] dark:hover:text-[#f1f3f7]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 flex items-center gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white sm:h-11 sm:w-11"
              style={{ backgroundColor: incomingToast.avatarColor }}
            >
              {incomingToast.initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] font-semibold text-[#0F2430] dark:text-[#f1f3f7]">
                {incomingToast.fullName}
              </p>
              <p className="truncate text-[15px] text-[#4D5F6B] dark:text-[#9aa3b2]">
                {incomingToast.role} · {incomingToast.department}
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIncomingToast(null)}
              className="h-9 border-[#D9E2E5] text-[15.5px] text-[#4D5F6B] dark:border-[#2a303c] dark:bg-transparent dark:text-[#cbd5e1] dark:hover:bg-[#232730]"
            >
              Để sau
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setActiveTab('requests');
                setAddFriendOpen(false);
                setIncomingToast(null);
              }}
              className="h-9 bg-[#0B6B4C] text-[15.5px] font-semibold text-white hover:bg-[#084F38] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544]"
            >
              Xem lời mời
            </Button>
          </div>
        </div>
      )}

      {/* Toast phản hồi thao tác ngắn */}
      {actionToast && !incomingToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[max(14px,env(safe-area-inset-bottom))] left-[66px] right-3 z-50 rounded-xl bg-[#0F2430] px-4 py-2.5 text-[15.5px] font-medium text-white shadow-lg dark:border dark:border-[#2a303c] dark:bg-[#1b1f27] sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-[360px]"
        >
          {actionToast}
        </div>
      )}
    </section>
  );
}
