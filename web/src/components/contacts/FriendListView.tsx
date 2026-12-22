import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Filter,
  Mail,
  MessageSquare,
  MoreHorizontal,
  Search,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  getNameGroupLetter,
  getVietnameseFirstName,
  vietnameseCollator,
  type ContactPerson,
  type ContactRole,
} from '@/data/contacts';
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

type SortOrder = 'asc' | 'desc';
type RoleFilter = 'all' | ContactRole;

interface FriendListViewProps {
  friends: ContactPerson[];
  externalQuery: string;
  onRemoveFriend: (contactId: string) => void;
  onMessageFriend: (contact: ContactPerson) => void;
}

export function FriendListView({
  friends,
  externalQuery,
  onRemoveFriend,
  onMessageFriend,
}: FriendListViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [emailModalContact, setEmailModalContact] = useState<ContactPerson | null>(null);

  const menuRef = useRef<HTMLDivElement | null>(null);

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

  const effectiveQuery = (searchQuery || externalQuery).trim().toLowerCase();

  const groupedFriends = useMemo(() => {
    const filtered = friends.filter((person) => {
      if (roleFilter !== 'all' && person.role !== roleFilter) return false;
      if (!effectiveQuery) return true;
      return (
        person.fullName.toLowerCase().includes(effectiveQuery) ||
        person.department.toLowerCase().includes(effectiveQuery) ||
        person.email.toLowerCase().includes(effectiveQuery) ||
        (person.studentId?.includes(effectiveQuery) ?? false)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      const nameA = getVietnameseFirstName(a.fullName);
      const nameB = getVietnameseFirstName(b.fullName);
      const cmp = vietnameseCollator.compare(nameA, nameB) ||
        vietnameseCollator.compare(a.fullName, b.fullName);
      return sortOrder === 'asc' ? cmp : -cmp;
    });

    const groups = new Map<string, ContactPerson[]>();
    for (const person of sorted) {
      const letter = getNameGroupLetter(person.fullName);
      const bucket = groups.get(letter) ?? [];
      bucket.push(person);
      groups.set(letter, bucket);
    }

    return Array.from(groups.entries());
  }, [friends, roleFilter, effectiveQuery, sortOrder]);

  const totalDisplayed = groupedFriends.reduce((sum, [, items]) => sum + items.length, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-[16px] font-semibold text-[#0F2430]">
          Bạn bè ({friends.length})
        </h2>
        {effectiveQuery && (
          <span className="text-[14px] text-[#4D5F6B]">
            Hiển thị {totalDisplayed} kết quả phù hợp
          </span>
        )}
      </div>

      {/* White Card */}
      <div className="rounded-xl border border-[#D9E2E5] bg-white">
        {/* Filter / Sort Toolbar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-[#D9E2E5] p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#4D5F6B]" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bạn"
              aria-label="Tìm bạn"
              className="h-9 border-[#D9E2E5] bg-white pl-9 text-[16px] text-[#0F2430] placeholder:text-[#4D5F6B]/75 focus-visible:ring-[#056A60]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="relative inline-flex items-center">
              <ArrowUpDown className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#4D5F6B]" />
              <select
                aria-label="Sắp xếp theo tên"
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                className="h-9 cursor-pointer rounded-lg border border-[#D9E2E5] bg-white pl-8 pr-3 text-[16px] font-medium text-[#0F2430] outline-none transition-colors hover:border-[#056A60] focus-visible:ring-2 focus-visible:ring-[#056A60]"
              >
                <option value="asc">Tên (A-Z)</option>
                <option value="desc">Tên (Z-A)</option>
              </select>
            </label>

            <label className="relative inline-flex items-center">
              <Filter className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-[#4D5F6B]" />
              <select
                aria-label="Lọc theo vai trò"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as RoleFilter)}
                className="h-9 cursor-pointer rounded-lg border border-[#D9E2E5] bg-white pl-8 pr-3 text-[16px] font-medium text-[#0F2430] outline-none transition-colors hover:border-[#056A60] focus-visible:ring-2 focus-visible:ring-[#056A60]"
              >
                <option value="all">Tất cả</option>
                <option value="Sinh viên">Sinh viên</option>
                <option value="Giảng viên">Giảng viên</option>
                <option value="Nhân viên">Nhân viên</option>
              </select>
            </label>
          </div>
        </div>

        {/* Grouped Alphabetical Friend List */}
        {groupedFriends.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[#DFF1EE] text-[#056A60]">
              <Users className="h-6 w-6" />
            </div>
            <p className="text-[16px] font-semibold text-[#0F2430]">
              {friends.length === 0
                ? 'Danh sách bạn bè đang trống'
                : 'Không tìm thấy bạn bè phù hợp'}
            </p>
            <p className="mt-1 text-[14px] text-[#4D5F6B]">
              {friends.length === 0
                ? 'Hãy bấm nút Thêm bạn ở cột trái để kết nối với sinh viên, giảng viên và nhân viên UTH.'
                : 'Thử đổi từ khóa tìm kiếm hoặc bộ lọc vai trò khác.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#D9E2E5]/70">
            {groupedFriends.map(([letter, people]) => (
              <div key={letter} className="px-4 py-3">
                <div className="mb-2 px-2 text-[14px] font-bold uppercase tracking-wider text-[#056A60]">
                  {letter}
                </div>

                <div className="divide-y divide-[#D9E2E5]/45">
                  {people.map((person) => {
                    const isMenuOpen = openMenuId === person.id;
                    return (
                      <div
                        key={person.id}
                        className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-[#DFF1EE]/40"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <div
                            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
                            style={{ backgroundColor: person.avatarColor }}
                          >
                            {person.initials}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[17px] font-semibold text-[#0F2430]">
                              {person.fullName}
                            </p>
                            <p className="truncate text-[14px] text-[#4D5F6B]">
                              {person.role} · {person.department}
                            </p>
                          </div>
                        </div>

                        <div
                          ref={isMenuOpen ? menuRef : undefined}
                          className="relative shrink-0"
                        >
                          <button
                            type="button"
                            aria-label={`Tùy chọn cho ${person.fullName}`}
                            aria-expanded={isMenuOpen}
                            aria-haspopup="menu"
                            onClick={() =>
                              setOpenMenuId((cur) => (cur === person.id ? null : person.id))
                            }
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-[#4D5F6B] transition-colors hover:bg-[#DFF1EE] hover:text-[#056A60]"
                          >
                            <MoreHorizontal className="h-5 w-5" />
                          </button>

                          {isMenuOpen && (
                            <div
                              role="menu"
                              className="absolute right-0 top-full z-20 mt-1 w-44 rounded-xl border border-[#D9E2E5] bg-white p-1.5 shadow-lg"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setEmailModalContact(person);
                                }}
                                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[16px] text-[#0F2430] transition-colors hover:bg-[#DFF1EE]/60"
                              >
                                <Mail className="h-4 w-4 text-[#056A60]" />
                                <span>Xem email</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onMessageFriend(person);
                                }}
                                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[16px] text-[#0F2430] transition-colors hover:bg-[#DFF1EE]/60"
                              >
                                <MessageSquare className="h-4 w-4 text-[#056A60]" />
                                <span>Nhắn tin</span>
                              </button>
                              <div className="my-1 h-px bg-[#D9E2E5]" />
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  onRemoveFriend(person.id);
                                }}
                                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[16px] font-medium text-[#C62828] transition-colors hover:bg-[#C62828]/10"
                              >
                                <UserMinus className="h-4 w-4" />
                                <span>Xóa bạn</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Dialog Xem email / thông tin liên hệ */}
      <Dialog
        open={Boolean(emailModalContact)}
        onOpenChange={(open) => {
          if (!open) setEmailModalContact(null);
        }}
      >
        <DialogContent className="max-w-sm rounded-2xl border border-[#D9E2E5] bg-white p-6 text-[#0F2430]">
          <DialogHeader className="text-left">
            <DialogTitle className="text-[18px] font-bold text-[#0F2430]">
              Thông tin liên hệ
            </DialogTitle>
            <DialogDescription className="text-[14px] text-[#4D5F6B]">
              Thông tin tài khoản nội bộ UTH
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
                  <p className="truncate text-[16px] font-semibold text-[#0F2430]">
                    {emailModalContact.fullName}
                  </p>
                  <p className="truncate text-[14px] text-[#4D5F6B]">
                    {emailModalContact.role} · {emailModalContact.department}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 rounded-xl border border-[#D9E2E5] bg-[#E9EEF0]/50 p-3 text-[14px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#4D5F6B]">Email trường</span>
                  <span className="font-semibold text-[#056A60]">{emailModalContact.email}</span>
                </div>
                {emailModalContact.studentId && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#4D5F6B]">Mã số sinh viên</span>
                    <span className="font-semibold text-[#0F2430]">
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
              className="bg-[#056A60] text-white hover:bg-[#0B8578]"
            >
              Đóng
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
