import { useState, useEffect } from 'react';

function getInitials(name = '') {
  const words = name.trim().split(/\s+/);
  return (
    words
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'SO'
  );
}

function formatWIBDateTime(date) {
  const datePart = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(date);

  const timePart = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })
    .format(date)
    .replace('.', ':');

  return { datePart, timePart };
}

export default function TopNavbar({ title, onNotificationClick, onMenuClick, children }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000 * 30);
    return () => clearInterval(timer);
  }, []);

  let storedUser;
  try {
    storedUser = JSON.parse(localStorage.getItem('user') || '{}') || {};
  } catch {
    storedUser = {};
  }
  const isOwner = storedUser.role?.toLowerCase() === 'owner';
  const { datePart, timePart } = formatWIBDateTime(now);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 w-full h-14 bg-[#fff8f3]/95 backdrop-blur-md border-b border-orange-200/70 px-5 flex items-center justify-between gap-4">
      {/* tombol menu HP */}
    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={() => {
            if (onMenuClick) onMenuClick();
            window.dispatchEvent(new Event('toggle-mobile-sidebar'));
          }}
          title="Buka Menu"
          className="lg:hidden p-1.5 -ml-1 rounded-lg text-[#584237] hover:bg-[#ffdbca]/60 hover:text-[#0b1c30] flex items-center justify-center shrink-0"
        >
          <span className="material-symbols-outlined text-[22px]">menu</span>
        </button>
      {/* logo brand + judul halaman */}
      {/* <div className="flex items-center gap-3 min-w-0"> */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center justify-center w-9 h-9 rounded-full bg-orange-100 border border-orange-200 shrink-0">
            <span className="material-symbols-outlined icon-filled text-[20px] text-[#f97316]">
              nutrition
            </span>
          </div>
          <span className="text-sm text-[#9d4300] font-extrabold tracking-tight">
            Sun Orange Caravan
          </span>
        </div>

        {title && (
          <>
            <span className="hidden sm:inline text-slate-300">/</span>
            <span className="hidden sm:inline text-sm font-bold text-[#0b1c30] truncate">
              {title}
            </span>
          </>
        )}
      </div>

      {/* tanggal / jam real time, notifikasi dan profil user */}
      <div className="flex items-center gap-3 ml-auto shrink-0">
        {children}

        <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-white/80 text-xs text-[#584237] border border-orange-200/80 shadow-2xs">
          <span className="material-symbols-outlined text-[15px] text-[#f97316]">
            calendar_today
          </span>
          <span className="font-medium text-[#0b1c30]">{datePart}</span>
          <span className="px-2 py-0.5 rounded-full bg-[#ffdbca]/60 text-[#9d4300] font-bold text-[11px] tabular-nums">
            {timePart} WIB
          </span>
        </div>

        {/* <button
          type="button"
          title="Notifikasi Baru"
          onClick={onNotificationClick}
          className="relative p-2 rounded-xl text-[#584237] hover:bg-[#e5eeff] hover:text-[#0b1c30] transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]">
            notifications
          </span>
          <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-500 ring-2 ring-[#fff8f3]"></span>
        </button> */}

        <div className="flex items-center gap-2.5 pl-3 border-l border-slate-200/80">
          <div className="w-8 h-8 rounded-full bg-[#ffdbca] text-[#783200] font-bold text-xs flex items-center justify-center ring-2 ring-[#f97316]/30 shrink-0">
            {getInitials(storedUser.name)}
          </div>
          <div className="hidden md:block text-left leading-tight">
            <p className="text-xs font-semibold text-[#0b1c30] whitespace-nowrap">
              {storedUser.name || 'Pengguna'}
            </p>
            <p className="text-[10px] font-bold text-[#584237]">
              {isOwner ? 'Owner' : 'Staf'}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}