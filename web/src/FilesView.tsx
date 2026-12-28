import React, { useState } from 'react';

interface FileItem {
  id: number;
  name: string;
  ext: string;
  color: string;
  bg: string;
  cat: 'doc' | 'img' | 'video' | 'other';
  size: string;
  mb: number;
  sender: string;
  av: string;
  room: string;
  date: string;
}

const MOCK_FILES: FileItem[] = [
  { id: 1, name: 'Ke_hoach_Hoi_thao_SV.docx', ext: 'DOCX', color: '#2563eb', bg: '#eff6ff', cat: 'doc', size: '452 KB', mb: 0.45, sender: 'Trần Minh', av: 'TM', room: 'Khoa CNTT', date: '26/12/2026' },
  { id: 2, name: 'Ke_hoach_sinh_hoat_CLB.pdf', ext: 'PDF', color: '#dc2626', bg: '#fef2f2', cat: 'doc', size: '2,4 MB', mb: 2.4, sender: 'Nguyễn Thị Mai', av: 'NM', room: 'CLB Lập trình UTH', date: '26/12/2026' },
  { id: 3, name: 'Poster_Hoi_thao.png', ext: 'PNG', color: '#7c3aed', bg: '#f5f3ff', cat: 'img', size: '1,8 MB', mb: 1.8, sender: 'Trần Minh', av: 'TM', room: 'Khoa CNTT', date: '25/12/2026' },
  { id: 4, name: 'Phan_cong_nhiem_vu.xlsx', ext: 'XLSX', color: '#059669', bg: '#ecfdf5', cat: 'doc', size: '128 KB', mb: 0.13, sender: 'Lê Hoàng', av: 'LH', room: 'CLB Lập trình UTH', date: '25/12/2026' },
  { id: 5, name: 'Video_sinh_hoat_CLB.mp4', ext: 'MP4', color: '#ea580c', bg: '#fff7ed', cat: 'video', size: '12,5 MB', mb: 12.5, sender: 'Nguyễn Văn An', av: 'VA', room: 'CLB Lập trình UTH', date: '24/12/2026' },
  { id: 6, name: 'Tai_lieu_tham_khao.zip', ext: 'ZIP', color: '#ca8a04', bg: '#fefce8', cat: 'other', size: '4,2 MB', mb: 4.2, sender: 'Trần Quốc Bảo', av: 'QB', room: 'CLB Lập trình UTH', date: '24/12/2026' },
];

export function FilesView() {
  const [search, setSearch] = useState('');
  const [cat, setCat] = useState<'all' | 'doc' | 'img' | 'video' | 'other'>('all');
  const [selected, setSelected] = useState<FileItem>(MOCK_FILES[0]);

  const filtered = MOCK_FILES.filter(
    (f) =>
      (cat === 'all' || f.cat === cat) &&
      f.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const totalMb = MOCK_FILES.reduce((sum, f) => sum + f.mb, 0);

  const tabs = [
    { key: 'all', label: 'Tất cả' },
    { key: 'doc', label: 'Tài liệu' },
    { key: 'img', label: 'Hình ảnh' },
    { key: 'video', label: 'Video' },
    { key: 'other', label: 'Khác' },
  ] as const;

  return (
    <section
      style={{
        display: 'flex',
        flexDirection: 'row',
        flex: 1,
        width: '100%',
        minWidth: 0,
        height: '100%',
        background: '#f8fafc',
        color: '#0f172a',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        overflow: 'hidden',
        boxSizing: 'border-box',
      }}
    >
      {/* CỘT TRÁI: DANH SÁCH TỆP */}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: 'flex',
          flexDirection: 'column',
          borderRight: '1px solid #e2e8f0',
          background: '#ffffff',
          height: '100%',
        }}
      >
        {/* Header */}
        <header
          style={{
            padding: '18px 24px',
            borderBottom: '1px solid #f1f5f9',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexShrink: 0,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: '#0f172a' }}>
              Kho lưu trữ Tệp
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#64748b' }}>
              Đang dùng <strong style={{ color: '#0f766e' }}>{totalMb.toFixed(1)} MB</strong> / 1 GB dung lượng nhóm
            </p>
          </div>
          <button
            onClick={() => alert('Tính năng tải tệp lên đang phát triển')}
            style={{
              padding: '8px 16px',
              borderRadius: 10,
              border: 'none',
              background: '#0f766e',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            + Tải lên
          </button>
        </header>

        {/* Thanh lọc & tìm kiếm */}
        <div
          style={{
            padding: '12px 24px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setCat(t.key)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  border: cat === t.key ? '1px solid #0f766e' : '1px solid transparent',
                  background: cat === t.key ? '#ccfbf1' : 'transparent',
                  color: cat === t.key ? '#115e59' : '#475569',
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tệp nhanh..."
            style={{
              width: 210,
              padding: '7px 12px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              fontSize: 12.5,
              outline: 'none',
              color: '#0f172a',
            }}
          />
        </div>

        {/* Danh sách các dòng tệp */}
        <div style={{ flex: 1, overflowY: 'auto' }}>
          {filtered.length === 0 ? (
            <div style={{ padding: '60px 24px', textAlign: 'center', color: '#64748b', fontSize: 13 }}>
              Không tìm thấy tệp nào khớp với "{search}".
            </div>
          ) : (
            filtered.map((f) => {
              const isSelected = selected?.id === f.id;
              return (
                <div
                  key={f.id}
                  onClick={() => setSelected(f)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '13px 24px',
                    cursor: 'pointer',
                    borderBottom: '1px solid #f1f5f9',
                    background: isSelected ? '#f0fdfa' : '#ffffff',
                    borderLeft: isSelected ? '3px solid #0f766e' : '3px solid transparent',
                    boxSizing: 'border-box',
                  }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 8,
                      background: f.bg,
                      color: f.color,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 10,
                      fontWeight: 800,
                      flexShrink: 0,
                    }}
                  >
                    {f.ext}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        fontWeight: 600,
                        color: '#0f172a',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {f.name}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                      {f.room} • {f.sender}
                    </div>
                  </div>
                  <div style={{ fontSize: 12.5, color: '#475569', fontWeight: 500, whiteSpace: 'nowrap' }}>
                    {f.size}
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', whiteSpace: 'nowrap', width: 80, textAlign: 'right' }}>
                    {f.date}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* CỘT PHẢI: CHI TIẾT & XEM TRƯỚC */}
      <aside
        style={{
          width: 320,
          flexShrink: 0,
          height: '100%',
          background: '#f8fafc',
          padding: 20,
          display: 'flex',
          flexDirection: 'column',
          gap: 18,
          overflowY: 'auto',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6, color: '#64748b' }}>
          Chi tiết tệp
        </div>

        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 14,
            padding: '28px 16px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            textAlign: 'center',
            gap: 10,
          }}
        >
          <div
            style={{
              width: 60,
              height: 60,
              borderRadius: 14,
              background: selected.bg,
              color: selected.color,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 15,
              fontWeight: 800,
            }}
          >
            {selected.ext}
          </div>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', wordBreak: 'break-word' }}>
            {selected.name}
          </div>
          <span style={{ fontSize: 12, color: '#64748b' }}>Bản xem trước trực tiếp</span>
        </div>

        <div
          style={{
            background: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: 14,
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            fontSize: 13,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#64748b' }}>Định dạng</span>
            <strong style={{ color: '#0f172a' }}>{selected.ext}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#64748b' }}>Dung lượng</span>
            <strong style={{ color: '#0f172a' }}>{selected.size}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#64748b' }}>Người gửi</span>
            <strong style={{ color: '#0f172a' }}>{selected.sender}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#64748b' }}>Phòng chat</span>
            <strong style={{ color: '#0f172a' }}>{selected.room}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#64748b' }}>Ngày gửi</span>
            <strong style={{ color: '#0f172a' }}>{selected.date}</strong>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
          <button
            onClick={() => alert(`Đang tải xuống: ${selected.name}`)}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 10,
              border: 'none',
              background: '#0f766e',
              color: '#ffffff',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Tải xuống tệp
          </button>
          <button
            onClick={() => alert('Đang chuyển đến tin nhắn gốc...')}
            style={{
              width: '100%',
              padding: '10px 14px',
              borderRadius: 10,
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#334155',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Đi đến tin nhắn gốc
          </button>
        </div>
      </aside>
    </section>
  );
}