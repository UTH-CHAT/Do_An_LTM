import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  BadgeCheck,
  Ban,
  Bell,
  BookUser,
  Check,
  Mail,
  MessageSquare,
  MoreHorizontal,
  Search,
  Send,
  ShieldOff,
  Undo2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  getVietnameseFirstName,
  INCOMING_SIMULATED_CONTACT_ID,
  initialContacts,
  validateUthContactEmail,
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
import { Input } from '../ui/input';

type ContactTab = 'all' | 'friends' | 'requests' | 'sent' | 'blocked';
type SortOrder = 'asc' | 'desc';

const CONTACT_TABS: {
  id: ContactTab;
  label: string;
  icon: typeof Users;
}[] = [
  { id: 'all', label: 'Tất cả liên hệ', icon: Users },
  { id: 'friends', label: 'Bạn bè', icon: UserCheck },
  { id: 'requests', label: 'Lời mời kết bạn', icon: UserPlus },
  { id: 'sent', label: 'Bạn đã gửi', icon: Send },
  { id: 'blocked', label: 'Đã chặn', icon: Ban },
];

function ContactEmptyIllustration() {
  return (
    <svg
      width="124"
      height="104"
      viewBox="0 0 124 104"
      fill="none"
      aria-hidden="true"
      className="mx-auto"
    >
      {/* Subtle geometric mint backdrop */}
      <rect x="14" y="14" width="96" height="76" rx="18" className="fill-[#E8F6EE] dark:fill-[#1b1f27]" />
      <circle cx="96" cy="24" r="10" className="fill-[#DFF1EE] dark:fill-[#232730]" />
      {/* Minimalist contact card */}
      <rect
        x="26"
        y="24"
        width="72"
        height="56"
        rx="12"
        className="fill-white stroke-[#0B6B4C] dark:fill-[#121418] dark:stroke-[#5eead4]"
        strokeWidth="2"
      />
      <circle
        cx="48"
        cy="46"
        r="9"
        className="fill-[#DFF1EE] stroke-[#0B6B4C] dark:fill-[#1b1f27] dark:stroke-[#5eead4]"
        strokeWidth="2"
      />
      <path
        d="M36 67C37.5 60.5 42 58 48 58C54 58 58.5 60.5 60 67"
        className="stroke-[#0B6B4C] dark:stroke-[#5eead4]"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="66" y="40" width="22" height="5" rx="2.5" className="fill-[#0B6B4C] dark:fill-[#5eead4]" />
      <rect x="66" y="50" width="16" height="4" rx="2" className="fill-[#8FD8B5] dark:fill-[#3b4252]" />
      <rect x="66" y="59" width="20" height="4" rx="2" className="fill-[#D9E2E5] dark:fill-[#2c3340]" />
    </svg>
  );
}

export function ContactsPanel({ initialEmail }: { initialEmail?: string }) {
  const [contacts, setContacts] = useState<ContactPerson[]>(initialContacts);
  const [activeTab, setActiveTab] = useState<ContactTab>('friends');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');

  // Single top email search bar
  const [emailInput, setEmailInput] = useState(initialEmail ?? '');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [submittedQuery, setSubmittedQuery] = useState<string | null>(initialEmail ?? null);

  // Menu & modal states
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [emailModalContact, setEmailModalContact] = useState<ContactPerson | null>(null);
  const [incomingToast, setIncomingToast] = useState<ContactPerson | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [highlightList, setHighlightList] = useState(false);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabBtnRefs = useRef<Record<ContactTab, HTMLButtonElement | null>>({
    all: null,
    friends: null,
    requests: null,
    sent: null,
    blocked: null,
  });
  const contactListSectionRef = useRef<HTMLElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const [tabPill, setTabPill] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
    ready: boolean;
  }>({ left: 0, top: 0, width: 0, height: 40, ready: false });

  const measureActiveTab = useCallback(() => {
    const btn = tabBtnRefs.current[activeTab];
    if (!btn) return;
    setTabPill({
      left: btn.offsetLeft,
      top: btn.offsetTop,
      width: btn.offsetWidth,
      height: btn.offsetHeight,
      ready: true,
    });
  }, [activeTab]);

  useLayoutEffect(() => {
    measureActiveTab();
  }, [measureActiveTab]);

  useEffect(() => {
    const listEl = tabListRef.current;
    if (!listEl) return;
    const ro =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measureActiveTab()) : null;
    ro?.observe(listEl);
    window.addEventListener('resize', measureActiveTab);
    document.fonts?.ready.then(measureActiveTab).catch(() => {});
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureActiveTab);
    };
  }, [measureActiveTab]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const selectTabWithSlide = useCallback((tab: ContactTab, scrollToList = false) => {
    setActiveTab(tab);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';

    window.requestAnimationFrame(() => {
      tabBtnRefs.current[tab]?.scrollIntoView({
        behavior,
        inline: 'center',
        block: 'nearest',
      });
      if (scrollToList) {
        contactListSectionRef.current?.scrollIntoView({
          behavior,
          block: 'start',
        });
        setHighlightList(true);
        if (highlightTimerRef.current !== null) {
          window.clearTimeout(highlightTimerRef.current);
        }
        highlightTimerRef.current = window.setTimeout(() => {
          setHighlightList(false);
          highlightTimerRef.current = null;
        }, 1100);
      }
    });
  }, []);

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
    () => contacts.filter((c) => c.status === 'received').length,
    [contacts],
  );

  // Left column (40%): Search results from actual contacts state
  const searchResults = useMemo(() => {
    const list = submittedQuery
      ? contacts.filter((c) => c.email.toLowerCase().includes(submittedQuery))
      : contacts.filter((c) => c.status === 'none' || c.status === 'sent' || c.status === 'received');

    return [...list].sort((a, b) => {
      const cmp =
        vietnameseCollator.compare(
          getVietnameseFirstName(a.fullName),
          getVietnameseFirstName(b.fullName),
        ) || vietnameseCollator.compare(a.fullName, b.fullName);
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [contacts, submittedQuery, sortOrder]);

  // Right column (60%): Contact list for active tab
  const tabContacts = useMemo(() => {
    const filtered = contacts.filter((c) => {
      if (activeTab === 'all') return c.status !== 'blocked';
      if (activeTab === 'friends') return c.status === 'friend';
      if (activeTab === 'requests') return c.status === 'received';
      if (activeTab === 'sent') return c.status === 'sent';
      return c.status === 'blocked';
    });

    return [...filtered].sort((a, b) => {
      const cmp =
        vietnameseCollator.compare(
          getVietnameseFirstName(a.fullName),
          getVietnameseFirstName(b.fullName),
        ) || vietnameseCollator.compare(a.fullName, b.fullName);
      return sortOrder === 'asc' ? cmp : -cmp;
    });
  }, [contacts, activeTab, sortOrder]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = emailInput.trim();
    if (!trimmed) {
      setSearchError(null);
      setSubmittedQuery(null);
      return;
    }

    const validation = validateUthContactEmail(trimmed);
    if (!validation.valid) {
      setSearchError(validation.error);
      setSubmittedQuery(null);
      return;
    }

    setSearchError(null);
    setSubmittedQuery(validation.normalized);
  };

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

  const activeTabMeta = CONTACT_TABS.find((t) => t.id === activeTab) ?? CONTACT_TABS[0];

  return (
    <section
      className="workspace-full-panel overflow-x-hidden bg-[#F4F7F6] text-[#0F2430] dark:bg-[#090b0e] dark:text-[#f1f3f7]"
      aria-label="Danh bạ UTH Chat"
    >
      <div className="mobile-scroll-smooth flex-1 overflow-y-auto px-3 py-3.5 pb-[max(20px,env(safe-area-inset-bottom))] sm:px-6 sm:py-5 lg:px-8">
        <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-3.5 sm:gap-5">
          {/* Header: Icon + Title + Subtitle (left) | Notification Bell ONLY (right) */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B6B4C] text-white dark:border dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#f1f3f7] sm:h-12 sm:w-12">
                <BookUser className="h-5 w-5 sm:h-6 sm:w-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-[20px] font-bold leading-tight tracking-tight text-[#0F2430] dark:text-[#f1f3f7] sm:text-[26px]">
                  Danh bạ
                </h1>
                <p className="mt-0.5 text-[13.5px] leading-snug text-[#4D5F6B] dark:text-[#9aa3b2] sm:text-[15.5px]">
                  Kết nối với bạn bè và giảng viên trong cộng đồng UTH
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => selectTabWithSlide('requests', true)}
              aria-label={
                receivedCount > 0
                  ? `Thông báo: ${receivedCount} lời mời kết bạn`
                  : 'Thông báo danh bạ'
              }
              title="Lời mời kết bạn"
              className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#D9E2E5] bg-white text-[#0F2430] transition-[transform,colors] active:scale-95 hover:border-[#0B6B4C] hover:text-[#0B6B4C] dark:border-[#232730] dark:bg-[#121418] dark:text-[#f1f3f7] dark:hover:border-[#3b4252] dark:hover:bg-[#1b1f27]"
            >
              <Bell className="h-5 w-5" />
              {receivedCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#C62828] px-1 text-[11px] font-bold text-white">
                  {receivedCount}
                </span>
              )}
            </button>
          </header>

          {/* Single Full-Width Email Search Bar (above navigation tabs) */}
          <div className="space-y-2">
            <form
              onSubmit={handleSearchSubmit}
              className="flex w-full flex-col gap-2 rounded-xl border border-[#D9E2E5] bg-white p-2 dark:border-[#232730] dark:bg-[#121418] sm:flex-row sm:items-center"
            >
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-[#4D5F6B] dark:text-[#9aa3b2]" />
                <Input
                  value={emailInput}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setEmailInput(nextVal);
                    if (searchError) setSearchError(null);
                    if (!nextVal.trim()) setSubmittedQuery(null);
                  }}
                  placeholder="Nhập email UTH để tìm kiếm..."
                  aria-label="Nhập email UTH để tìm kiếm người dùng"
                  className="h-11 border-0 bg-transparent pl-10 pr-10 text-[16px] text-[#0F2430] shadow-none placeholder:text-[#4D5F6B] focus-visible:ring-0 dark:text-[#f1f3f7] dark:placeholder:text-[#7a8494]"
                />
                {emailInput && (
                  <button
                    type="button"
                    aria-label="Xóa nội dung tìm kiếm"
                    onClick={() => {
                      setEmailInput('');
                      setSearchError(null);
                      setSubmittedQuery(null);
                    }}
                    className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#4D5F6B] active:scale-95 hover:bg-[#E9EEF0] hover:text-[#0F2430] dark:text-[#9aa3b2] dark:hover:bg-[#1b1f27] dark:hover:text-[#f1f3f7]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <Button
                type="submit"
                className="h-11 w-full shrink-0 gap-2 rounded-lg bg-[#0B6B4C] px-5 text-[15px] font-semibold text-white active:scale-[0.98] hover:bg-[#084F38] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544] sm:w-auto sm:text-[15.5px]"
              >
                <Search className="h-4 w-4" />
                <span>Tìm kiếm</span>
              </Button>
            </form>

            {searchError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#C62828]/25 bg-white px-3.5 py-2.5 text-[14px] font-medium text-[#C62828] dark:border-red-500/35 dark:bg-[#1b1315] dark:text-red-400"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{searchError}</span>
              </div>
            )}
          </div>

          {/* Navigation Bar: Smooth Horizontal Swipeable Tabs on Mobile + Sort Dropdown */}
          <div className="flex flex-col gap-2.5 rounded-xl border border-[#D9E2E5] bg-white p-2 dark:border-[#232730] dark:bg-[#121418] lg:flex-row lg:items-center lg:justify-between lg:gap-3">
            <div
              ref={tabListRef}
              role="tablist"
              aria-label="Bộ lọc danh bạ"
              className="no-scrollbar relative flex flex-nowrap items-center gap-1.5 overflow-x-auto snap-x snap-mandatory touch-pan-x lg:flex-wrap lg:overflow-visible"
            >
              {/* Smooth sliding active tab indicator */}
              <span
                aria-hidden="true"
                className={cn(
                  'pointer-events-none absolute left-0 top-0 z-0 rounded-lg bg-[#0B6B4C] transition-[transform,width,height,opacity] duration-300 ease-[cubic-bezier(0.25,0.8,0.25,1)] motion-reduce:transition-none dark:bg-[#232833]',
                  tabPill.ready ? 'opacity-100' : 'opacity-0',
                )}
                style={{
                  width: `${tabPill.width}px`,
                  height: `${tabPill.height}px`,
                  transform: `translate3d(${tabPill.left}px, ${tabPill.top}px, 0)`,
                }}
              />

              {CONTACT_TABS.map((tab) => {
                const TabIcon = tab.icon;
                const isActive = activeTab === tab.id;
                const showBadge = tab.id === 'requests' && receivedCount > 0;

                return (
                  <button
                    key={tab.id}
                    ref={(node) => {
                      tabBtnRefs.current[tab.id] = node;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => selectTabWithSlide(tab.id)}
                    className={cn(
                      'relative z-10 inline-flex h-10 shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-[14px] font-semibold transition-[transform,colors] active:scale-[0.97] sm:gap-2 sm:px-4 sm:text-[15px]',
                      isActive
                        ? 'text-white'
                        : 'text-[#4D5F6B] hover:bg-[#E8F6EE]/70 hover:text-[#0F2430] dark:text-[#9aa3b2] dark:hover:bg-[#1b1f27]/70 dark:hover:text-[#f1f3f7]',
                    )}
                  >
                    <TabIcon className="h-4 w-4 shrink-0 sm:h-[18px] sm:w-[18px]" />
                    <span>{tab.label}</span>
                    {showBadge && (
                      <span
                        className={cn(
                          'flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11.5px] font-bold',
                          isActive
                            ? 'bg-white text-[#0B6B4C] dark:bg-[#C62828] dark:text-white'
                            : 'bg-[#C62828] text-white',
                        )}
                      >
                        {receivedCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <label className="relative inline-flex w-full items-center lg:w-auto">
              <ArrowUpDown className="pointer-events-none absolute left-3 h-4 w-4 text-[#4D5F6B] dark:text-[#9aa3b2]" />
              <select
                aria-label="Sắp xếp danh bạ"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                className="h-10 w-full cursor-pointer rounded-lg border border-[#D9E2E5] bg-[#F4F7F6] pl-9 pr-3.5 text-[14.5px] font-semibold text-[#0F2430] outline-none transition-colors hover:border-[#0B6B4C] focus-visible:ring-2 focus-visible:ring-[#0B6B4C] dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#f1f3f7] dark:hover:border-[#3b4252] lg:w-auto sm:text-[15px]"
              >
                <option value="asc">Tên (A-Z)</option>
                <option value="desc">Tên (Z-A)</option>
              </select>
            </label>
          </div>

          {/* Main 2-Column Content (40 : 60 ratio on desktop, single smooth scroll on mobile) */}
          <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:min-h-[520px] lg:grid-cols-[minmax(0,40fr)_minmax(0,60fr)]">
            {/* LEFT COLUMN (40%) — Search Results */}
            <section
              aria-label="Kết quả tìm kiếm"
              className="flex flex-col overflow-hidden rounded-2xl border border-[#D9E2E5] bg-white dark:border-[#232730] dark:bg-[#121418]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D9E2E5] px-4 py-3.5 dark:border-[#232730] sm:px-5 sm:py-4">
                <div className="min-w-0">
                  <h2 className="text-[16px] font-bold text-[#0F2430] dark:text-[#f1f3f7] sm:text-[17px]">
                    Kết quả tìm kiếm
                  </h2>
                  {submittedQuery && (
                    <p className="break-all text-[13.5px] text-[#4D5F6B] dark:text-[#9aa3b2] sm:truncate sm:text-[14px]">
                      Email: <span className="font-semibold text-[#0B6B4C] dark:text-[#5eead4]">{submittedQuery}</span>
                    </p>
                  )}
                </div>
                <span className="shrink-0 rounded-full bg-[#E8F6EE] px-2.5 py-1 text-[13px] font-semibold text-[#0B6B4C] dark:bg-[#1b1f27] dark:text-[#cbd5e1] sm:px-3 sm:text-[13.5px]">
                  {searchResults.length} kết quả
                </span>
              </div>

              <div className="flex-1 divide-y divide-[#D9E2E5]/65 p-2.5 dark:divide-[#232730] sm:p-3 lg:overflow-y-auto">
                {searchResults.length === 0 ? (
                  <div className="flex min-h-[220px] flex-col items-center justify-center px-4 py-8 text-center sm:min-h-[280px] sm:py-10">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#E8F6EE] text-[#0B6B4C] dark:bg-[#1b1f27] dark:text-[#9aa3b2]">
                      <Search className="h-5 w-5" />
                    </div>
                    <p className="text-[15.5px] font-semibold text-[#0F2430] dark:text-[#f1f3f7] sm:text-[16px]">
                      Không tìm thấy người dùng phù hợp
                    </p>
                    <p className="mt-1 max-w-xs text-[14px] text-[#4D5F6B] dark:text-[#9aa3b2] sm:text-[14.5px]">
                      Kiểm tra lại địa chỉ email @uth.edu.vn hoặc xóa từ khóa để xem danh sách gợi ý.
                    </p>
                  </div>
                ) : (
                  searchResults.map((person) => (
                    <div
                      key={person.id}
                      className="flex flex-col gap-3 rounded-xl px-2.5 py-3 transition-colors hover:bg-[#F4F7F6] dark:hover:bg-[#1b1f27] sm:flex-row sm:items-center sm:justify-between sm:px-3 sm:py-3.5"
                    >
                      <div className="flex min-w-0 items-start gap-3 sm:gap-3.5">
                        <div className="relative shrink-0">
                          <div
                            className="flex h-11 w-11 items-center justify-center rounded-full text-[14px] font-bold text-white sm:h-12 sm:w-12 sm:text-[15px]"
                            style={{ backgroundColor: person.avatarColor }}
                          >
                            {person.initials}
                          </div>
                          <span
                            title={person.online ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                            className={cn(
                              'absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white dark:border-[#121418]',
                              person.online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600',
                            )}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 text-[15.5px] font-semibold leading-snug text-[#0F2430] dark:text-[#f1f3f7] sm:text-[16.5px]">
                            <span className="break-words sm:truncate">{person.fullName}</span>
                            {person.verified && (
                              <BadgeCheck
                                className="h-[17px] w-[17px] shrink-0 text-[#0B6B4C] dark:text-[#5eead4] sm:h-[18px] sm:w-[18px]"
                                aria-label="Tài khoản UTH đã xác thực"
                              />
                            )}
                          </p>
                          <p className="mt-0.5 text-[13.5px] leading-snug text-[#4D5F6B] dark:text-[#9aa3b2] sm:truncate sm:text-[14.5px]">
                            {person.role} · {person.department}
                          </p>
                          <p className="mt-0.5 break-all text-[13px] font-medium text-[#0B6B4C] dark:text-[#5eead4] sm:truncate sm:text-[14px]">
                            {person.email}
                          </p>
                        </div>
                      </div>

                      <div className="w-full shrink-0 sm:w-auto sm:pt-0.5">
                        {person.status === 'none' && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleSendRequest(person)}
                            className="h-10 w-full gap-1.5 rounded-lg bg-[#0B6B4C] px-3.5 text-[14px] font-semibold text-white active:scale-[0.98] hover:bg-[#084F38] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544] sm:h-9 sm:w-auto"
                          >
                            <UserPlus className="h-4 w-4" />
                            Kết bạn
                          </Button>
                        )}
                        {person.status === 'sent' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleRevokeRequest(person)}
                            className="h-10 w-full gap-1.5 rounded-lg border-[#D9E2E5] px-3 text-[14px] font-medium text-[#4D5F6B] active:scale-[0.98] hover:bg-[#E9EEF0] dark:border-[#2a303c] dark:bg-transparent dark:text-[#cbd5e1] dark:hover:bg-[#1b1f27] sm:h-9 sm:w-auto"
                          >
                            <Undo2 className="h-4 w-4" />
                            Thu hồi
                          </Button>
                        )}
                        {person.status === 'received' && (
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => handleAcceptRequest(person)}
                            className="h-10 w-full gap-1.5 rounded-lg bg-[#0B6B4C] px-3.5 text-[14px] font-semibold text-white active:scale-[0.98] hover:bg-[#084F38] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544] sm:h-9 sm:w-auto"
                          >
                            <Check className="h-4 w-4" />
                            Đồng ý
                          </Button>
                        )}
                        {person.status === 'friend' && (
                          <span className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-[#E8F6EE] px-3 py-1.5 text-[14px] font-semibold text-[#0B6B4C] dark:bg-[#1b1f27] dark:text-[#5eead4] sm:w-auto">
                            <UserCheck className="h-4 w-4" />
                            Bạn bè
                          </span>
                        )}
                        {person.status === 'blocked' && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => handleUnblockUser(person)}
                            className="h-10 w-full gap-1.5 rounded-lg border-[#D9E2E5] px-3 text-[14px] font-medium text-[#4D5F6B] active:scale-[0.98] hover:bg-[#E9EEF0] dark:border-[#2a303c] dark:bg-transparent dark:text-[#cbd5e1] dark:hover:bg-[#1b1f27] sm:h-9 sm:w-auto"
                          >
                            <ShieldOff className="h-4 w-4" />
                            Bỏ chặn
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* RIGHT COLUMN (60%) — Contact List for Active Tab */}
            <section
              ref={contactListSectionRef}
              aria-label={activeTabMeta.label}
              className={cn(
                'relative flex scroll-mt-3 flex-col overflow-hidden rounded-2xl border bg-white transition-[box-shadow,border-color] duration-300 dark:bg-[#121418]',
                highlightList
                  ? 'border-[#0B6B4C] ring-2 ring-[#0B6B4C]/35 dark:border-[#5eead4] dark:ring-[#5eead4]/35'
                  : 'border-[#D9E2E5] dark:border-[#232730]',
              )}
            >
              {/* Subtle geometric mint accents in corners (no leaves/flowers/scenery) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-[#E8F6EE]/80 dark:bg-white/[0.03]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-10 -left-10 h-28 w-28 rounded-2xl rotate-12 bg-[#DFF1EE]/65 dark:bg-white/[0.025]"
              />

              <div className="relative z-10 flex items-center justify-between gap-2 border-b border-[#D9E2E5] px-4 py-3.5 dark:border-[#232730] sm:px-5 sm:py-4">
                <h2 className="text-[16px] font-bold text-[#0F2430] dark:text-[#f1f3f7] sm:text-[17px]">
                  {activeTabMeta.label}
                </h2>
                <span className="shrink-0 rounded-full bg-[#F4F7F6] px-2.5 py-1 text-[13px] font-semibold text-[#4D5F6B] dark:bg-[#1b1f27] dark:text-[#cbd5e1] sm:px-3 sm:text-[13.5px]">
                  {tabContacts.length} liên hệ
                </span>
              </div>

              <div className="relative z-10 flex-1 p-2.5 sm:p-4 lg:overflow-y-auto">
                {tabContacts.length === 0 ? (
                  <div className="flex min-h-[260px] flex-col items-center justify-center px-5 py-10 text-center sm:min-h-[360px]">
                    <ContactEmptyIllustration />
                    <h3 className="mt-4 text-[17px] font-bold text-[#0F2430] dark:text-[#f1f3f7] sm:text-[18px]">
                      Chưa có liên hệ nào
                    </h3>
                    <p className="mt-1.5 max-w-sm text-[14.5px] leading-relaxed text-[#4D5F6B] dark:text-[#9aa3b2] sm:text-[15.5px]">
                      Hãy tìm kiếm bằng email UTH để kết nối với bạn bè và giảng viên trong trường
                      nhé!
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#D9E2E5]/60 dark:divide-[#232730]">
                    {tabContacts.map((person) => {
                      const isMenuOpen = openMenuId === person.id;
                      const isFriendRow = person.status === 'friend';

                      return (
                        <div
                          key={person.id}
                          className={cn(
                            'flex gap-3 rounded-xl px-2.5 py-3 transition-colors hover:bg-[#F4F7F6]/85 dark:hover:bg-[#1b1f27] sm:px-3 sm:py-3.5',
                            isFriendRow
                              ? 'flex-row items-start justify-between sm:items-center'
                              : 'flex-col sm:flex-row sm:items-center sm:justify-between',
                          )}
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-3.5">
                            <div className="relative shrink-0">
                              <div
                                className="flex h-11 w-11 items-center justify-center rounded-full text-[14px] font-bold text-white sm:h-12 sm:w-12 sm:text-[15px]"
                                style={{ backgroundColor: person.avatarColor }}
                              >
                                {person.initials}
                              </div>
                              <span
                                title={person.online ? 'Đang trực tuyến' : 'Ngoại tuyến'}
                                className={cn(
                                  'absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full border-2 border-white dark:border-[#121418]',
                                  person.online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600',
                                )}
                              />
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="flex items-center gap-1.5 text-[15.5px] font-semibold leading-snug text-[#0F2430] dark:text-[#f1f3f7] sm:text-[17px]">
                                <span className="break-words sm:truncate">{person.fullName}</span>
                                {person.verified && (
                                  <BadgeCheck
                                    className="h-[17px] w-[17px] shrink-0 text-[#0B6B4C] dark:text-[#5eead4] sm:h-[18px] sm:w-[18px]"
                                    aria-label="Đã xác thực"
                                  />
                                )}
                              </p>
                              <p className="mt-0.5 text-[13.5px] leading-snug text-[#4D5F6B] dark:text-[#9aa3b2] sm:truncate sm:text-[14.5px]">
                                {person.role} · {person.department}
                              </p>
                              <p className="mt-0.5 break-all text-[13px] text-[#4D5F6B] dark:text-[#7f8a9a] sm:truncate sm:text-[14px]">
                                {person.email}
                              </p>
                              {activeTab === 'requests' && person.requestNote && (
                                <p className="mt-2 rounded-lg border border-[#D9E2E5] bg-[#F4F7F6] px-3 py-2 text-[13.5px] leading-relaxed text-[#0F2430] dark:border-[#232730] dark:bg-[#1b1f27] dark:text-[#e2e8f0] sm:text-[14.5px]">
                                  {person.requestNote}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Row Actions */}
                          <div
                            className={cn(
                              'shrink-0 items-center gap-2',
                              isFriendRow
                                ? 'flex'
                                : person.status === 'received'
                                  ? 'grid w-full grid-cols-2 sm:flex sm:w-auto'
                                  : 'flex w-full sm:w-auto',
                            )}
                          >
                            {person.status === 'received' && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleRejectRequest(person)}
                                  className="h-10 w-full rounded-lg border-[#D9E2E5] px-3.5 text-[14px] font-semibold text-[#4D5F6B] active:scale-[0.98] hover:bg-[#E9EEF0] dark:border-[#2a303c] dark:bg-transparent dark:text-[#cbd5e1] dark:hover:bg-[#1b1f27] sm:h-9 sm:w-auto"
                                >
                                  Từ chối
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() => handleAcceptRequest(person)}
                                  className="h-10 w-full rounded-lg bg-[#0B6B4C] px-3.5 text-[14px] font-semibold text-white active:scale-[0.98] hover:bg-[#084F38] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544] sm:h-9 sm:w-auto"
                                >
                                  Đồng ý
                                </Button>
                              </>
                            )}

                            {person.status === 'sent' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleRevokeRequest(person)}
                                className="h-10 w-full gap-1.5 rounded-lg border-[#D9E2E5] px-3.5 text-[14px] font-semibold text-[#4D5F6B] active:scale-[0.98] hover:bg-[#E9EEF0] dark:border-[#2a303c] dark:bg-transparent dark:text-[#cbd5e1] dark:hover:bg-[#1b1f27] sm:h-9 sm:w-auto"
                              >
                                <Undo2 className="h-4 w-4" />
                                Thu hồi
                              </Button>
                            )}

                            {person.status === 'blocked' && (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => handleUnblockUser(person)}
                                className="h-10 w-full gap-1.5 rounded-lg border-[#D9E2E5] px-3.5 text-[14px] font-semibold text-[#0F2430] active:scale-[0.98] hover:bg-[#E8F6EE] dark:border-[#2a303c] dark:bg-transparent dark:text-[#f1f3f7] dark:hover:bg-[#1b1f27] sm:h-9 sm:w-auto"
                              >
                                <ShieldOff className="h-4 w-4 text-[#0B6B4C] dark:text-[#5eead4]" />
                                Bỏ chặn
                              </Button>
                            )}

                            {person.status === 'none' && (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => handleSendRequest(person)}
                                className="h-10 w-full gap-1.5 rounded-lg bg-[#0B6B4C] px-3.5 text-[14px] font-semibold text-white active:scale-[0.98] hover:bg-[#084F38] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544] sm:h-9 sm:w-auto"
                              >
                                <UserPlus className="h-4 w-4" />
                                Kết bạn
                              </Button>
                            )}

                            {person.status === 'friend' && (
                              <div
                                ref={isMenuOpen ? menuRef : undefined}
                                className="relative"
                              >
                                <button
                                  type="button"
                                  aria-label={`Tùy chọn cho ${person.fullName}`}
                                  aria-expanded={isMenuOpen}
                                  aria-haspopup="menu"
                                  onClick={() =>
                                    setOpenMenuId((cur) =>
                                      cur === person.id ? null : person.id,
                                    )
                                  }
                                  className="flex h-10 w-10 items-center justify-center rounded-lg text-[#4D5F6B] transition-[transform,colors] active:scale-95 hover:bg-[#E8F6EE] hover:text-[#0B6B4C] dark:text-[#9aa3b2] dark:hover:bg-[#232730] dark:hover:text-[#f1f3f7]"
                                >
                                  <MoreHorizontal className="h-5 w-5" />
                                </button>

                                {isMenuOpen && (
                                  <div
                                    role="menu"
                                    className="absolute right-0 top-full z-20 mt-1 w-48 max-w-[calc(100vw-80px)] rounded-xl border border-[#D9E2E5] bg-white p-1.5 shadow-lg dark:border-[#232730] dark:bg-[#161920]"
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setEmailModalContact(person);
                                      }}
                                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[15px] font-medium text-[#0F2430] active:bg-[#E8F6EE] hover:bg-[#E8F6EE] dark:text-[#f1f3f7] dark:hover:bg-[#232730]"
                                    >
                                      <Mail className="h-4 w-4 text-[#0B6B4C] dark:text-[#5eead4]" />
                                      <span>Xem email</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        setActionToast(
                                          `Đã chọn nhắn tin với ${person.fullName}.`,
                                        );
                                      }}
                                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[15px] font-medium text-[#0F2430] active:bg-[#E8F6EE] hover:bg-[#E8F6EE] dark:text-[#f1f3f7] dark:hover:bg-[#232730]"
                                    >
                                      <MessageSquare className="h-4 w-4 text-[#0B6B4C] dark:text-[#5eead4]" />
                                      <span>Nhắn tin</span>
                                    </button>
                                    <div className="my-1 h-px bg-[#D9E2E5] dark:bg-[#232730]" />
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        handleBlockUser(person);
                                      }}
                                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[15px] font-medium text-[#4D5F6B] active:bg-[#E9EEF0] hover:bg-[#E9EEF0] dark:text-[#cbd5e1] dark:hover:bg-[#232730]"
                                    >
                                      <Ban className="h-4 w-4" />
                                      <span>Chặn</span>
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        handleRemoveFriend(person);
                                      }}
                                      className="flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[15px] font-semibold text-[#C62828] active:bg-[#C62828]/10 hover:bg-[#C62828]/10 dark:text-red-400 dark:hover:bg-red-500/15"
                                    >
                                      <UserMinus className="h-4 w-4" />
                                      <span>Xóa bạn</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>

      {/* Dialog Xem email / thông tin liên hệ */}
      <Dialog
        open={Boolean(emailModalContact)}
        onOpenChange={(open) => {
          if (!open) setEmailModalContact(null);
        }}
      >
        <DialogContent className="w-[calc(100vw-24px)] max-w-sm rounded-2xl border border-[#D9E2E5] bg-white p-5 text-[#0F2430] dark:border-[#232730] dark:bg-[#121418] dark:text-[#f1f3f7] sm:p-6">
          <DialogHeader className="text-left">
            <DialogTitle className="text-[17px] font-bold text-[#0F2430] dark:text-[#f1f3f7]">
              Thông tin liên hệ
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#4D5F6B] dark:text-[#9aa3b2]">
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
                  <p className="break-words text-[16px] font-semibold text-[#0F2430] dark:text-[#f1f3f7]">
                    {emailModalContact.fullName}
                  </p>
                  <p className="text-[13.5px] text-[#4D5F6B] dark:text-[#9aa3b2]">
                    {emailModalContact.role} · {emailModalContact.department}
                  </p>
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-[#D9E2E5] bg-[#F4F7F6] p-3.5 text-[14px] dark:border-[#232730] dark:bg-[#1b1f27]">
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
              className="h-10 w-full bg-[#0B6B4C] text-[15px] text-white hover:bg-[#084F38] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544] sm:w-auto"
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
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0B6B4C] dark:text-[#5eead4]">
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
              <p className="truncate text-[15px] font-semibold text-[#0F2430] dark:text-[#f1f3f7]">
                {incomingToast.fullName}
              </p>
              <p className="truncate text-[13px] text-[#4D5F6B] dark:text-[#9aa3b2]">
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
              className="h-9 border-[#D9E2E5] text-[13.5px] text-[#4D5F6B] dark:border-[#2a303c] dark:bg-transparent dark:text-[#cbd5e1] dark:hover:bg-[#232730]"
            >
              Để sau
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                selectTabWithSlide('requests', true);
                setIncomingToast(null);
              }}
              className="h-9 bg-[#0B6B4C] text-[13.5px] font-semibold text-white hover:bg-[#084F38] dark:bg-[#232833] dark:text-[#f1f3f7] dark:hover:bg-[#2e3544]"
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
          className="fixed bottom-[max(14px,env(safe-area-inset-bottom))] left-[66px] right-3 z-50 rounded-xl bg-[#0F2430] px-4 py-2.5 text-[13.5px] font-medium text-white shadow-lg dark:border dark:border-[#2a303c] dark:bg-[#1b1f27] sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-[360px]"
        >
          {actionToast}
        </div>
      )}
    </section>
  );
}
