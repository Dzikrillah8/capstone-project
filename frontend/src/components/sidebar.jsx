// navigasi (dashboard, dll)

import { NavLink } from 'react-router-dom';

const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: 'dashboard' },
  { label: 'Unggah Transaksi', path: '/unggah', icon: 'cloud_upload' },
  { label: 'Data Transaksi', path: '/transaksi', icon: 'receipt_long' },
  { label: 'Laporan', path: '/rekapitulasi', icon: 'bar_chart' },
  { label: 'Pengaturan', path: '/pengaturan', icon: 'tune' },
];

export default function Sidebar({ onOpenGuide }) {
  return (
    <aside className="fixed left-0 top-0 h-screen w-60 bg-[#fff8f3] border-r border-orange-200/70 z-50 flex flex-col justify-between py-5 px-3.5 select-none">
      {/* Top Brand & Navigation */}
      <div className="flex flex-col gap-6">
        {/* Brand Header */}
        <div className="flex items-center gap-3 px-2">
          <div className="relative flex items-center justify-center w-10 h-10 rounded-full bg-orange-100 border border-orange-200 shrink-0">
            <span className="material-symbols-outlined icon-filled text-[22px] text-[#f97316]">
              nutrition
            </span>
        
          </div>
          <div className="min-w-0">
            <p className="text-sm font-extrabold text-[#9d4300] leading-tight truncate">
              Sun Orange
            </p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex flex-col gap-1.5">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                  isActive
                    ? 'bg-[#f97316] text-white shadow-md shadow-orange-500/20'
                    : 'text-[#584237] hover:bg-orange-100/70 hover:text-[#9d4300]'
                }`
              }
            >
              <span className="material-symbols-outlined text-[20px]">
                {item.icon}
              </span>
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Bottom Guide & User Profile */}
      <div className="flex flex-col gap-3 pt-3 border-t border-orange-200/60">
        <button
          type="button"
          onClick={onOpenGuide}
          className="flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#584237] hover:bg-orange-100/70 hover:text-[#9d4300] transition-colors w-full text-left"
        >
          <span className="material-symbols-outlined text-[20px]">
            help_outline
          </span>
          <span>Panduan Rekap</span>
        </button>

        <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-white/80 border border-orange-200/60">
          <img
            src="https://lh3.googleusercontent.com/aida-public/AB6AXuCSgvXwjNDwrdMg9X-79lPAIcMaHS_nA9BPTD42FaypcWbnr-DFUtJLbuboy6SWS3RWtjRjPIOUB7BXqtwWisDYre-ecGF4MDPpMwFrNXF1IJhWmjzY3TJmqDspQXqokIHYhOwVZ6vAJThpF2263sW6WMi2Ai2c-wozIEOHeYsAhuhkdo_USR29bbXHXcgkjplp81KQBWpxah6cFYuCuk9SwwrcUh1-d6pFEJsruXA"
            alt="Siti Rahmawati"
            className="w-8 h-8 rounded-full object-cover ring-2 ring-orange-200 shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">
              Faren Tresandra
            </p>
            <p className="text-[10px] text-slate-500 truncate">
              Kasir
            </p>
          </div>
        </div>
      </div>
    </aside>
  );
}