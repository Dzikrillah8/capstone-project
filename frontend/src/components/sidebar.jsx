import { useState, useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';

const GUIDE_STEPS = [
  {
    color: "bg-[#f97316]",
    title: "Langkah 1: Pilih Tanggal Transaksi",
    desc: 'Pilih "Hanya Tanggal Tertentu" agar data shift kemarin tidak terhitung ganda.',
  },
  {
    color: "bg-[#09a4e8]",
    title: "Langkah 2: Unggah Berkas Kasir",
    desc: "Pilih atau tarik berkas kasirq_pos.db, Excel, atau CSV dari perangkat (maks. 10 MB).",
  },
  {
    color: "bg-[#006c49]",
    title: "Langkah 3: Verifikasi & Proses Rekap",
    desc: "Cek ringkasan data yang terbaca, lalu klik Simpan & Proses Rekap",
  },
];

export default function Sidebar({ onOpenGuide, isOpen, onClose }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  const effectiveOpen = isOpen !== undefined ? isOpen : mobileOpen;
  const handleClose = () => {
    setMobileOpen(false);
    if (onClose) onClose();
  };

  useEffect(() => {
    const handleToggle = () => setMobileOpen((prev) => !prev);
    window.addEventListener('toggle-mobile-sidebar', handleToggle);
    return () => window.removeEventListener('toggle-mobile-sidebar', handleToggle);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  let storedUser;
  try {
    storedUser = JSON.parse(localStorage.getItem('user') || '{}') || {};
  } catch {
    storedUser = {};
  }
  const isOwner = storedUser.role?.toLowerCase() === 'owner';

const navItems = [
  { label: 'Dashboard', path: '/dashboard', icon: 'dashboard' },
  { label: 'Unggah Transaksi', path: '/unggah', icon: 'cloud_upload' },
  { label: 'Data Transaksi', path: '/transaksi', icon: 'receipt_long' },
  { label: 'Rekapitulasi Penjualan', path: '/rekapitulasi', icon: 'bar_chart' },
  ...(isOwner
    ? [
      { label: 'Log Aktivitas', path: '/audit-log', icon: 'security' },
      { label: 'Pengaturan', path: '/pengaturan', icon: 'tune' },
    ]
    : []),
  ];

  const handleConfirmLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('user');
    setIsLogoutModalOpen(false);
    navigate('/login');
  };
  
  return (
    <>
      {effectiveOpen && (
        <div
          onClick={handleClose}
          className="fixed inset-0 z-30 bg-[#0b1c30]/40 backdrop-blur-xs lg:hidden"
        />
      )}

    <aside 
    className={`fixed top-14 left-0 bottom-0 z-40 w-60 bg-[#fff8f3] border-r border-orange-200/70 flex flex-col justify-between p-4 transition-transform duration-200 ease-in-out ${
          effectiveOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
        >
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
          onClick={() => setIsGuideOpen(true)}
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
          onClick={() => setIsLogoutModalOpen(true)}
          className="flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold text-[#ba1a1a] bg-red-50/80 hover:bg-red-100 border border-red-200/70 transition-colors w-full"
        >
          <span className="material-symbols-outlined text-[18px]">logout</span>
          <span>Keluar</span>
        </button>
      </div>
    </aside>

    {/* modal panduan */}
    {isGuideOpen && (
        <div
          onClick={() => setIsGuideOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#213145]/60 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-lg rounded-2xl shadow-xl overflow-hidden flex flex-col"
          >
            <div className="p-6 border-b border-[#eff4ff] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#ffdbca] flex items-center justify-center text-[#9d4300]">
                  <span className="material-symbols-outlined text-[22px]">
                    menu_book
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#0b1c30]">
                    Panduan Singkat Unggah Transaksi
                  </h3>
                  <p className="text-xs text-[#584237]">
                    3 langkah mengunggah data transaksi Sun Orange Caravan
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#eff4ff] flex items-center justify-center text-[#584237] hover:text-[#0b1c30]"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <div className="p-6 flex flex-col gap-4">
              {GUIDE_STEPS.map((step, i) => (
                <div
                  key={step.title}
                  className="flex items-start gap-3 p-3 rounded-xl bg-[#eff4ff]"
                >
                  <div
                    className={`w-7 h-7 rounded-full text-white flex items-center justify-center font-bold text-xs shrink-0 ${step.color}`}
                  >
                    {i + 1}
                  </div>
                  <div>
                    <span className="font-bold text-sm text-[#0b1c30] block">
                      {step.title}
                    </span>
                    <p className="text-xs text-[#584237] mt-0.5">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="p-4 bg-[#eff4ff] flex justify-end">
              <button
                type="button"
                onClick={() => setIsGuideOpen(false)}
                className="px-4 py-2 rounded-lg bg-[#f97316] text-white font-semibold text-xs hover:opacity-95 shadow-sm"
              >
                Mengerti, Tutup Panduan
              </button>
            </div>
          </div>
        </div>
      )}

    {/* modal konfirmasi logout */}
      {isLogoutModalOpen && (
        <div
          onClick={() => setIsLogoutModalOpen(false)}
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1c30]/45 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-xl shadow-lg border border-[#e0c0b1]/40 p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5 text-[#ba1a1a]">
              <span className="material-symbols-outlined text-[24px]">
                logout
              </span>
              <h3 className="text-base font-bold text-[#0b1c30]">
                Konfirmasi Keluar
              </h3>
            </div>

            <p className="text-xs text-[#584237] leading-relaxed">
              Apakah Anda yakin ingin keluar dari akun{' '}
              <strong className="text-[#0b1c30]">
                {storedUser.name || 'pengguna'}
              </strong>
              ?
            </p>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsLogoutModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#e0c0b1]/60 text-xs font-semibold text-[#0b1c30] hover:bg-[#eff4ff] transition-colors"
              >
                Tidak
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="px-4 py-2 rounded-lg bg-[#ba1a1a] text-white text-xs font-semibold hover:opacity-90 transition-opacity"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}