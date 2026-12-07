// navigasi (dashboard, dll)

import { NavLink, useNavigate } from 'react-router-dom';

export default function Sidebar({ onOpenGuide }) {
  const navigate = useNavigate();

  const storedUser = JSON.parse(localStorage.getItem('user') || '{}');
  const isOwner = storedUser.role?.toLowerCase() === 'owner';

const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: 'dashboard' },
  { label: 'Unggah Transaksi', path: '/unggah', icon: 'cloud_upload' },
  { label: 'Data Transaksi', path: '/transaksi', icon: 'receipt_long' },
  { label: 'Laporan', path: '/rekapitulasi', icon: 'bar_chart' },
  ...(isOwner
    ? [{ label: 'Pengaturan', path: '/pengaturan', icon: 'tune' }]
    : []),
  ];

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('user');
    navigate('/login');
  };
  
  return (
    <aside className="fixed left-0 top-14 h-[calc(100vh-3.5rem)] w-60 bg-[#fff8f3] border-r border-orange-200/70 z-40 flex flex-col justify-between py-5 px-3.5 select-none">
      {/* Top Brand & Navigation */}
      <div className="flex flex-col gap-6">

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

      {/* logout button */}
      <button
          type="button"
          onClick={handleLogout}
          className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-[#ba1a1a] bg-red-50/80 hover:bg-red-100 border border-red-200/70 transition-colors w-full"
        >
          <span className="material-symbols-outlined text-[18px]">logout</span>
          <span>Keluar</span>
        </button>
      </div>
    </aside>
  );
}