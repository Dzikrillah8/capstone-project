import { useState, useEffect, useMemo, useRef } from 'react';
import Sidebar from '../components/sidebar';
import api from '../services/api';
import TopNavbar from '../components/topNavbar';

// palet warna avatar untuk baris daftar staf
const AVATAR_STYLES = [
    'bg-[#ffdbca] text-[#783200]',
    'bg-[#c9e6ff] text-[#004c6e]',
    'bg-[#6cf8bb] text-[#005236]',
    'bg-[#dce9ff] text-[#584237]',
];

// mengambil inisial maks 2 huruf dari nama pengguna
function getInitials(name = '') {
    const words = name.trim().split(/\s+/);
    return (
        words
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('') || 'KR'
    );
}

// aturan kata sandi: min 8 karakter dgn kombinasi huruf dan angka
const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/;

function evaluatePasswordStrength(pwd) {
    if (!pwd) {
    return {
        score: 0,
        label: 'Kosong',
        color: 'bg-slate-200',
        badgeClass: 'bg-slate-100 text-slate-600',
        dotClass: 'bg-slate-400',
    };
}
let score = 0;
if (pwd.length >= 8) score++;
if (/[A-Z]/.test(pwd)) score++;
if (/[0-9]/.test(pwd)) score++;if (/[^A-Za-z0-9]/.test(pwd)) score++;

if (score <= 1) {
    return {
        score: 1,
        label: 'Lemah',
        color: 'bg-[#ba1a1a]',
        badgeClass: 'bg-[#ffdad6] text-[#93000a]',
        dotClass: 'bg-[#ba1a1a]',
    };
}
if (score <= 3) {
    return {
        score: 3,
        label: 'Sedang',
        color: 'bg-[#f97316]',
        badgeClass: 'bg-[#ffdbca] text-[#783200]',
        dotClass: 'bg-[#f97316]',
    };
}
return {
    score: 4,
    label: 'Kuat',
    color: 'bg-[#006c49]',
    badgeClass: 'bg-[#6cf8bb] text-[#005236]',
    dotClass: 'bg-[#006c49]',
};
}

export default function SettingsPage() {
    // data sesi pengguna yang login
    const [currentUser, setCurrentUser] = useState(() =>
    JSON.parse(localStorage.getItem('user') || '{}')
);
const isOwner = currentUser.role === 'owner';

// state daftar staf & pencatian
const [employees, setEmployees] = useState([]);
const [isLoadingList, setIsLoadingList] = useState(false);
const [searchQuery, setSearchQuery] = useState('');
const [, setIsGuideOpen] = useState(false);

// State edit profil & keamanan akun 
  const [activeProfileEdit, setActiveProfileEdit] = useState(null);
  const [profileForm, setProfileForm] = useState({
    name: '',
    email: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [profileError, setProfileError] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // membuka form edit
  const openProfileSection = (section) => {
    setActiveProfileEdit(section);
    setProfileError('');
    setProfileForm({
      name: currentUser.name || '',
      email: currentUser.email || '',
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
  };

// State Modal Tambah staf Baru
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSubmittingAdd, setIsSubmittingAdd] = useState(false);
  const [addError, setAddError] = useState('');
  const [newEmployee, setNewEmployee] = useState({
    name: '',
    username: '',
    role: 'Staf',
    password: '',
  });

  // State Modal Edit staf 
const [editTarget, setEditTarget] = useState(null);
const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
const [editError, setEditError] = useState('');
const [editForm, setEditForm] = useState({
  name: '',
  username: '',
  role: 'Staf',
  active: true,
})

  // State Modal Ganti Kata Sandi
  const [passwordTarget, setPasswordTarget] = useState(null); // { id, name, email }
  const [isSubmittingPwd, setIsSubmittingPwd] = useState(false);
  const [passwordForm, setPasswordForm] = useState({
    name:'',
    email: '',
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showPwd, setShowPwd] = useState({
    current: false,
    new: false,
    confirm: false,
  });
  const [passwordError, setPasswordError] = useState('');

  // State Modal Konfirmasi Hapus
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // State Toast Notifikasi
  // State Toast Notifikasi: { type: 'success' | 'error', message: string } | null
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const showToast = (message, type = 'success') => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 5000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Ambil daftar staf dari backend 
  const fetchEmployees = async () => {
    if (!isOwner) return;
    setIsLoadingList(true);
    try {
      const response = await api.get('/users');
      setEmployees(response.data.data.employees || []);
    } catch (err) {
      showToast(
        err.response?.data?.message || 'Gagal memuat data staf dari server.'
      );
    } finally {
      setIsLoadingList(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, [isOwner]);

  // membuka modal ganti kata sandi
  const openPasswordModal = (target) => {
    setPasswordTarget(target);
    setPasswordForm({
      name: target.name || '',
      email: target.email || '',
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
    setShowPwd({ current: false, new: false, confirm: false });
    setPasswordError('');
  };

  const strength = useMemo(
    () => evaluatePasswordStrength(passwordForm.newPassword),
    [passwordForm.newPassword]
  );

  const filteredEmployees = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    if (!query) return employees;
    return employees.filter(
      (emp) =>
        emp.name.toLowerCase().includes(query) ||
        emp.username.toLowerCase().includes(query)
    );
  }, [employees, searchQuery]);

  // menyimpan perubahan nama, email, atau password
  const handleSaveProfileSection = async (e) => {
    e.preventDefault();
    setProfileError('');

    const payload = {};

    if (activeProfileEdit === 'name') {
      if (!profileForm.name.trim() || profileForm.name.trim().length < 2) {
        setProfileError('Nama minimal 2 karakter.');
        return;
      }
      payload.name = profileForm.name.trim();
    }

    if (activeProfileEdit === 'email') {
      if (!profileForm.email.trim()) {
        setProfileError('Email baru wajib diisi.');
        return;
      }
      if (!profileForm.currentPassword) {
        setProfileError('Masukkan kata sandi saat ini untuk verifikasi.');
        return;
      }
      payload.email = profileForm.email.trim();
      payload.currentPassword = profileForm.currentPassword;
    }

    if (activeProfileEdit === 'password') {
      if (!profileForm.currentPassword) {
        setProfileError('Masukkan kata sandi saat ini.');
        return;
      }
      if (!PASSWORD_REGEX.test(profileForm.newPassword)) {
        setProfileError(
          'Kata sandi baru minimal 8 karakter kombinasi huruf dan angka.'
        );
        return;
      }
      if (profileForm.newPassword !== profileForm.confirmPassword) {
        setProfileError('Konfirmasi kata sandi baru tidak cocok.');
        return;
      }
      payload.currentPassword = profileForm.currentPassword;
      payload.newPassword = profileForm.newPassword;
    }

    setIsSavingProfile(true);
    try {
      const response = await api.patch(
        `/users/${currentUser.id}/password`,
        payload
      );

      // sinkron data profil terbaru 
      const updatedUser = {
        ...currentUser,
        name: response.data.data?.name || currentUser.name,
        email: response.data.data?.email || currentUser.email,
      };
      localStorage.setItem('user', JSON.stringify(updatedUser));
      setCurrentUser(updatedUser);

      showToast(response.data?.message || 'Perubahan akun berhasil disimpan.');
      setActiveProfileEdit(null);
    } catch (err) {
      setProfileError(
        err.response?.data?.message || 'Gagal menyimpan perubahan akun.'
      );
    } finally {
      setIsSavingProfile(false);
    }
  };

  // menambahkan akun staf baru ke database via POST /api/v1/users
  const handleAddEmployeeSubmit = async (e) => {
    e.preventDefault();
    if (!PASSWORD_REGEX.test(newEmployee.password)) {
      setAddError(
        'Kata sandi awal harus minimal 8 karakter kombinasi huruf dan angka.'
      );
      return;
    }
    setIsSubmittingAdd(true);
    setAddError('');

    try {
      const response = await api.post('/users', {
        name: newEmployee.name,
        username: newEmployee.username,
        role: newEmployee.role,
        password: newEmployee.password,
      });

      const createdEmployee = response.data.data.employee;
      setEmployees((prev) => [createdEmployee, ...prev]);
      setNewEmployee({
        name: '',
        username: '',
        role: 'Staf',
        password: '',
      });
      setIsAddModalOpen(false);
      showToast('Akun staf baru berhasil disimpan ke database.');
    } catch (err) {
      setAddError(
        err.response?.data?.message || 'Gagal menambahkan akun staf.'
      );
    } finally {
      setIsSubmittingAdd(false);
    }
  };

  const openEditModal = (emp) => {
  setEditTarget(emp);
  setEditForm({
    name: emp.name || '',
    username: emp.email || emp.username || '',
    role: emp.shiftRole || 'Staf',
    active: emp.active ?? true,
  });
  setEditError('');
};

// menyimpan perubahan data staf via PUT /users/:id
const handleEditEmployeeSubmit = async (e) => {
  e.preventDefault();
  if (!editTarget) return;
  setIsSubmittingEdit(true);
  setEditError('');

  try {
    const response = await api.put(`/users/${editTarget.id}`, {
      name: editForm.name,
      username: editForm.username,
      role: editForm.role,
      active: editForm.active,
    });

    const updatedEmp = response.data.data.employee;
    setEmployees((prev) =>
      prev.map((emp) => (emp.id === editTarget.id ? updatedEmp : emp))
    );
    setEditTarget(null);
    showToast(`Data akun ${updatedEmp.name} berhasil diperbarui.`);
  } catch (err) {
    setEditError(
      err.response?.data?.message || 'Gagal memperbarui data akun staf.'
    );
  } finally {
    setIsSubmittingEdit(false);
  }
};

  // memperbarui email / atau password via PATCH /api/v1/users/:id/password
  const handlePasswordSubmit = async (e) => {
    e?.preventDefault();
    const isChangingPwd = passwordForm.newPassword.length > 0;
    const isChangingEmail =
      passwordForm.email.trim().toLowerCase() !==
      (passwordTarget.email || '').toLowerCase();
    const isChangingName =
      passwordForm.name.trim() !== (passwordTarget.name || '');

    if (!isChangingName && !isChangingEmail && !isChangingPwd) {
      setPasswordError('Belum ada perubahan yang dilakukan.');
      return;
    }

    if (isChangingPwd) {
      if (!PASSWORD_REGEX.test(passwordForm.newPassword)) {
        setPasswordError(
          'Kata sandi baru harus minimal 8 karakter kombinasi huruf dan angka.'
        );
        return;
      }
      if (passwordForm.newPassword !== passwordForm.confirmPassword) {
        setPasswordError('Konfirmasi kata sandi baru tidak cocok.');
        return;
      }
    }

    if (isEditingSelf && (isChangingEmail || isChangingPwd) && !passwordForm.currentPassword) {
      setPasswordError(
        'Masukkan kata sandi saat ini untuk mengubah email atau kata sandi.'
      );
      return;
    }

    setIsSubmittingPwd(true);
    setPasswordError('');

    try {
      const response = await api.patch(
        `/users/${passwordTarget.id}/password`,
        {
          name: passwordForm.name,
          email: passwordForm.email,
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }
      );

      const updatedName = response.data.data?.name || passwordForm.name;
      const updatedEmail = response.data.data?.email || passwordForm.email;

      if (passwordTarget.id === currentUser.id) {
        const updatedUser = { 
          ...currentUser, 
          name: updatedName,
          email: updatedEmail,
        };
        localStorage.setItem('user', JSON.stringify(updatedUser));
        setCurrentUser(updatedUser);
      } else {
        setEmployees((prev) =>
          prev.map((emp) =>
            emp.id === passwordTarget.id 
        ? { ...emp, name: updatedName, email: updatedEmail } 
        : emp
          )
        );
      }

      // Menampilkan pesan langsung dari backend (termasuk info notifikasi email terkirim)
      showToast(
        response.data?.message ||
          `Profil dan keamanan akun ${updatedName} berhasil diperbarui.`
      );
      setPasswordTarget(null);
    } catch (err) {
      setPasswordError(
        err.response?.data?.message || 'Gagal memperbarui profil.'
      );
    } finally {
      setIsSubmittingPwd(false);
    }
  };

  // menghapus akun staf dari db via Delete /api/v1/users/:id
  const handleDeleteEmployee = async () => {
    if (!deleteTarget || isDeleting) return;
    const { id, name } = deleteTarget;

    setIsDeleting(true);
    try {
      await api.delete(`/users/${id}`);
      setEmployees((prev) => prev.filter((emp) => emp.id !== id));
      showToast(`Akun ${name} berhasil dihapus.`, 'success');
    } catch (err) {
      showToast(
        err.response?.data?.message || 'Gagal menghapus akun staf.',
        'error'
      );
    } finally {
      setIsDeleting(false);
      setDeleteTarget(null);
    }
  };

  const isEditingSelf = passwordTarget?.id === currentUser.id;

  return (
    <div className="bg-[#f8f9ff] text-[#0b1c30] antialiased min-h-screen flex">
      <TopNavbar title="Pengaturan Akun" />
      <Sidebar onOpenGuide={() => setIsGuideOpen(true)} />

        {/* Main Content Grid */}
        <div className="flex-1 pl-0 lg:pl-60 pt-14 flex flex-col min-h-screen min-w-0">
        <main className="flex-1 p-8 max-w-[1440px] w-full mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Kolom Kiri (8 Kolom): Manajemen Akun staf (Khusus Owner) */}
            {isOwner && (
              <div className="lg:col-span-8 space-y-6">
                <section className="bg-white rounded-xl shadow-sm border border-[#e0c0b1]/40 overflow-hidden">
                  <div className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#e5eeff]">
                    <div>
                      <h2 className="text-lg font-bold text-[#0b1c30]">
                        Manajemen Akun Staf
                      </h2>
                      <p className="text-sm text-[#584237] mt-0.5">
                        Kelola akses login staf Sun Orange Caravan
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setAddError('');
                        setIsAddModalOpen(true);
                      }}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#f97316] text-white font-semibold text-sm hover:bg-[#9d4300] transition-all duration-150 active:scale-[0.98] shrink-0 shadow-sm"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        person_add
                      </span>
                      <span>Tambah Akun Staf</span>
                    </button>
                  </div>

                  {/* Bilah Pencarian */}
                  <div className="p-6 bg-[#f8f9ff]/60 border-b border-[#e5eeff]">
                    <div className="relative">
                      <span className="material-symbols-outlined text-[20px] text-[#584237] absolute left-3 top-1/2 -translate-y-1/2">
                        search
                      </span>
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama atau username staf..."
                        className="w-full h-10 pl-10 pr-4 rounded-lg bg-white border border-[#e0c0b1]/60 text-sm text-[#0b1c30] placeholder:text-[#584237]/60 focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20 transition-all"
                      />
                    </div>
                  </div>

                  {/* Tabel Daftar Akun staf */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#eff4ff]/70 border-b border-[#e5eeff]">
                          <th className="py-3.5 px-6 text-[11px] font-bold tracking-wider text-[#584237] uppercase">
                            Nama
                          </th>
                          <th className="py-3.5 px-4 text-[11px] font-bold tracking-wider text-[#584237] uppercase">
                            Peran
                          </th>
                          <th className="py-3.5 px-4 text-[11px] font-bold tracking-wider text-[#584237] uppercase">
                            Status
                          </th>
                          <th className="py-3.5 px-6 text-[11px] font-bold tracking-wider text-[#584237] uppercase text-right">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e5eeff]">
                        {isLoadingList ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="py-8 px-6 text-center text-sm text-[#584237]"
                            >
                              Memuat daftar akun staf...
                            </td>
                          </tr>
                        ) : filteredEmployees.length === 0 ? (
                          <tr>
                            <td
                              colSpan={4}
                              className="py-8 px-6 text-center text-sm text-[#584237]"
                            >
                              Belum ada akun staf yang terdaftar.
                            </td>
                          </tr>
                        ) : (
                          filteredEmployees.map((emp, idx) => (
                            <tr
                              key={emp.id}
                              className="hover:bg-[#ffdbca]/20 transition-colors"
                            >
                              <td className="py-4 px-6">
                                <div className="flex items-center gap-3">
                                  <div
                                    className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs shrink-0 ${
                                      AVATAR_STYLES[idx % AVATAR_STYLES.length]
                                    }`}
                                  >
                                    {getInitials(emp.name)}
                                  </div>
                                  <div>
                                    <p className="text-sm font-semibold text-[#0b1c30]">
                                      {emp.name}
                                    </p>
                                    <p className="font-mono-num text-xs text-[#584237]">
                                      {emp.username}
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="py-4 px-4">
                                <span className="text-sm text-[#0b1c30] font-medium">
                                  {emp.shiftRole || 'Staf'}
                                </span>
                              </td>

                              <td className="py-4 px-4">
                                {emp.active ? (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#6cf8bb]/50 text-[#005236]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#006c49]"></span>
                                    Aktif
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#ffdad6]/60 text-[#93000a]">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#ba1a1a]"></span>
                                    Nonaktif
                                  </span>
                                )}
                              </td>

                              <td className="py-4 px-6 text-right">
                                <div className="inline-flex items-center justify-end gap-2">

                                    <button
      type="button"
      onClick={() => openEditModal(emp)}
      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#eff4ff] text-[#0b1c30] hover:bg-[#dce9ff] transition-colors text-xs font-medium"
    >
      <span className="material-symbols-outlined text-[16px]">
        edit
      </span>
      <span>Edit</span>
    </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      openPasswordModal({
                                        id: emp.id,
                                        name: emp.name,
                                        email: emp.email,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#e0c0b1]/60 text-xs font-medium text-[#0b1c30] hover:bg-[#eff4ff] transition-colors"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">
                                      key
                                    </span>
                                    <span>Ganti Kata Sandi</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(emp)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ffdad6]/40 text-[#ba1a1a] hover:bg-[#ffdad6] transition-colors text-xs font-medium"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">
                                      delete
                                    </span>
                                    <span>Hapus</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}

            {/* Kolom Profil & Keamanan Akun Sendiri (Owner maupun staf) */}
            <div
              className={`${
                isOwner ? 'lg:col-span-4' : 'lg:col-span-6 lg:col-start-4'
              }`}
            >
              <section className="bg-white rounded-xl shadow-sm border border-[#e0c0b1]/40 overflow-hidden">
                {/* Header Kartu */}
                <div className="p-6 border-b border-[#e5eeff]">
                  <h2 className="text-base font-bold text-[#0b1c30]">
                    {isOwner
                      ? 'Profil & Keamanan Owner'
                      : 'Profil & Keamanan Akun'}
                  </h2>
                  <p className="text-xs text-[#584237] mt-0.5">
                    Pilih bagian informasi akun yang ingin Anda perbarui.
                  </p>
                </div>

                {/* Ringkasan Avatar */}
                <div className="p-6 pb-4">
                  <div className="flex items-center gap-4 p-4 rounded-xl bg-[#eff4ff]/70">
                    <div className="w-12 h-12 rounded-full bg-[#ffdbca] text-[#783200] font-bold text-base flex items-center justify-center ring-2 ring-[#f97316]/40 shrink-0">
                      {getInitials(currentUser.name)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0b1c30] truncate">
                        {currentUser.name || 'Owner Sun Orange Caravan'}
                      </p>
                      <p className="text-xs text-[#584237] truncate">
                        {currentUser.email || currentUser.username}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Daftar Baris Pengaturan (Nama, Email, Kata Sandi) */}
                <div className="divide-y divide-[#e5eeff] px-6 pb-4">
                  {/* BARIS 1: NAMA LENGKAP */}
                  <div className="py-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#584237]">
                          Nama Lengkap
                        </p>
                        <p className="text-sm font-semibold text-[#0b1c30] truncate mt-0.5">
                          {currentUser.name || '-'}
                        </p>
                      </div>
                      {activeProfileEdit !== 'name' && (
                        <button
                          type="button"
                          onClick={() => openProfileSection('name')}
                          className="px-3 py-1.5 rounded-lg border border-[#e0c0b1]/70 text-xs font-semibold text-[#0b1c30] hover:bg-[#eff4ff] transition-colors shrink-0"
                        >
                          Ubah
                        </button>
                      )}
                    </div>

                    {activeProfileEdit === 'name' && (
                      <form
                        onSubmit={handleSaveProfileSection}
                        className="mt-3 p-3.5 rounded-xl bg-[#f8f9ff] border border-[#e0c0b1]/60 space-y-3"
                      >
                        {profileError && (
                          <p className="text-xs font-semibold text-[#ba1a1a]">
                            {profileError}
                          </p>
                        )}
                        <input
                          type="text"
                          required
                          value={profileForm.name}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              name: e.target.value,
                            })
                          }
                          placeholder="Masukkan nama lengkap baru"
                          className="w-full h-10 px-3 rounded-lg bg-white border border-[#e0c0b1] text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316]"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveProfileEdit(null)}
                            className="px-3 py-1.5 rounded-lg border border-[#e0c0b1] text-xs font-semibold text-[#0b1c30] hover:bg-white"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingProfile}
                            className="px-3.5 py-1.5 rounded-lg bg-[#f97316] text-white text-xs font-semibold hover:bg-[#9d4300] disabled:opacity-70"
                          >
                            {isSavingProfile ? 'Menyimpan...' : 'Simpan'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* BARIS 2: EMAIL TERDAFTAR */}
                  <div className="py-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#584237]">
                          Email Terdaftar
                        </p>
                        <p className="text-sm font-semibold text-[#0b1c30] truncate mt-0.5">
                          {currentUser.email || '-'}
                        </p>
                      </div>
                      {activeProfileEdit !== 'email' && (
                        <button
                          type="button"
                          onClick={() => openProfileSection('email')}
                          className="px-3 py-1.5 rounded-lg border border-[#e0c0b1]/70 text-xs font-semibold text-[#0b1c30] hover:bg-[#eff4ff] transition-colors shrink-0"
                        >
                          Ubah
                        </button>
                      )}
                    </div>

                    {activeProfileEdit === 'email' && (
                      <form
                        onSubmit={handleSaveProfileSection}
                        className="mt-3 p-3.5 rounded-xl bg-[#f8f9ff] border border-[#e0c0b1]/60 space-y-3"
                      >
                        {profileError && (
                          <p className="text-xs font-semibold text-[#ba1a1a]">
                            {profileError}
                          </p>
                        )}
                        <div>
                          <label className="block text-xs font-semibold text-[#0b1c30] mb-1">
                            Email Baru
                          </label>
                          <input
                            type="email"
                            required
                            value={profileForm.email}
                            onChange={(e) =>
                              setProfileForm({
                                ...profileForm,
                                email: e.target.value,
                              })
                            }
                            placeholder="nama@email.com"
                            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e0c0b1] text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#0b1c30] mb-1">
                            Verifikasi Kata Sandi Saat Ini
                          </label>
                          <input
                            type="password"
                            required
                            value={profileForm.currentPassword}
                            onChange={(e) =>
                              setProfileForm({
                                ...profileForm,
                                currentPassword: e.target.value,
                              })
                            }
                            placeholder="Masukkan kata sandi saat ini"
                            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e0c0b1] text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316]"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveProfileEdit(null)}
                            className="px-3 py-1.5 rounded-lg border border-[#e0c0b1] text-xs font-semibold text-[#0b1c30] hover:bg-white"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingProfile}
                            className="px-3.5 py-1.5 rounded-lg bg-[#f97316] text-white text-xs font-semibold hover:bg-[#9d4300] disabled:opacity-70"
                          >
                            {isSavingProfile ? 'Menyimpan...' : 'Simpan Email'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {/* BARIS 3: KATA SANDI */}
                  <div className="py-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#584237]">
                          Kata Sandi
                        </p>
                        <p className="font-mono-num text-sm font-semibold text-[#0b1c30] tracking-widest mt-0.5">
                          ••••••••••••
                        </p>
                      </div>
                      {activeProfileEdit !== 'password' && (
                        <button
                          type="button"
                          onClick={() => openProfileSection('password')}
                          className="px-3 py-1.5 rounded-lg border border-[#e0c0b1]/70 text-xs font-semibold text-[#0b1c30] hover:bg-[#eff4ff] transition-colors shrink-0"
                        >
                          Ganti
                        </button>
                      )}
                    </div>

                    {activeProfileEdit === 'password' && (
                      <form
                        onSubmit={handleSaveProfileSection}
                        className="mt-3 p-3.5 rounded-xl bg-[#f8f9ff] border border-[#e0c0b1]/60 space-y-3"
                      >
                        {profileError && (
                          <p className="text-xs font-semibold text-[#ba1a1a]">
                            {profileError}
                          </p>
                        )}
                        <div>
                          <label className="block text-xs font-semibold text-[#0b1c30] mb-1">
                            Kata Sandi Saat Ini
                          </label>
                          <input
                            type="password"
                            required
                            value={profileForm.currentPassword}
                            onChange={(e) =>
                              setProfileForm({
                                ...profileForm,
                                currentPassword: e.target.value,
                              })
                            }
                            placeholder="Masukkan kata sandi lama"
                            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e0c0b1] text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#0b1c30] mb-1">
                            Kata Sandi Baru
                          </label>
                          <input
                            type="password"
                            required
                            value={profileForm.newPassword}
                            onChange={(e) =>
                              setProfileForm({
                                ...profileForm,
                                newPassword: e.target.value,
                              })
                            }
                            placeholder="Min. 8 karakter (huruf & angka)"
                            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e0c0b1] text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-[#0b1c30] mb-1">
                            Konfirmasi Kata Sandi Baru
                          </label>
                          <input
                            type="password"
                            required
                            value={profileForm.confirmPassword}
                            onChange={(e) =>
                              setProfileForm({
                                ...profileForm,
                                confirmPassword: e.target.value,
                              })
                            }
                            placeholder="Ulangi kata sandi baru"
                            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e0c0b1] text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316]"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveProfileEdit(null)}
                            className="px-3 py-1.5 rounded-lg border border-[#e0c0b1] text-xs font-semibold text-[#0b1c30] hover:bg-white"
                          >
                            Batal
                          </button>
                          <button
                            type="submit"
                            disabled={isSavingProfile}
                            className="px-3.5 py-1.5 rounded-lg bg-[#f97316] text-white text-xs font-semibold hover:bg-[#9d4300] disabled:opacity-70"
                          >
                            {isSavingProfile
                              ? 'Menyimpan...'
                              : 'Simpan Kata Sandi'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>

      {/* MODAL TAMBAH AKUN staf BARU */}
      {isAddModalOpen && (
        <div
          onClick={() => setIsAddModalOpen(false)}
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1c30]/40 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-xl shadow-lg border border-[#e0c0b1]/40 p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-[#0b1c30]">
                  Tambah Akun Staf Baru
                </h3>
                <p className="text-xs text-[#584237] mt-0.5">
                  Buat kredensial login baru untuk staf.
                </p>
              </div>
              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-[#584237] hover:bg-[#eff4ff] hover:text-[#0b1c30] transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">
                  close
                </span>
              </button>
            </div>

            {addError && (
              <div className="mb-4 p-3 rounded-lg bg-[#ffdad6] text-[#93000a] text-xs font-semibold">
                {addError}
              </div>
            )}

            <form
              onSubmit={handleAddEmployeeSubmit}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <div>
                <label className="block text-xs font-semibold text-[#0b1c30] mb-1.5">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={newEmployee.name}
                  onChange={(e) =>
                    setNewEmployee({ ...newEmployee, name: e.target.value })
                  }
                  placeholder="Rizki Adi"
                  className="w-full h-10 px-3.5 rounded-lg bg-white border border-[#e0c0b1]/60 text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#0b1c30] mb-1.5">
                    Email
                </label>
                <input
                  type="email"
                  required
                  value={newEmployee.username}
                  onChange={(e) =>
                    setNewEmployee({
                      ...newEmployee,
                      username: e.target.value,
                    })
                  }
                  placeholder="rizki@gmail.com"
                  className="w-full h-10 px-3.5 rounded-lg bg-white border border-[#e0c0b1]/60 text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#0b1c30] mb-1.5">
                  Pilihan Peran
                </label>
                <select
                  value={newEmployee.role}
                  onChange={(e) =>
                    setNewEmployee({ ...newEmployee, role: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg bg-white border border-[#e0c0b1]/60 text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20"
                >
                  <option value="Staf">Staf</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-[#0b1c30] mb-1.5">
                  Kata Sandi Awal
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newEmployee.password}
                  onChange={(e) =>
                    setNewEmployee({
                      ...newEmployee,
                      password: e.target.value,
                    })
                  }
                  placeholder="Minimal 8 karakter kombinasi huruf & angka"
                  className="w-full h-10 px-3.5 rounded-lg bg-white border border-[#e0c0b1]/60 text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20"
                />
              </div>

              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-[#e0c0b1]/60 text-sm font-medium text-[#0b1c30] hover:bg-[#eff4ff] transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingAdd}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#f97316] text-white font-semibold text-sm hover:bg-[#9d4300] transition-all duration-150 active:scale-[0.98] shadow-sm disabled:opacity-70"
                >
                  <span className="material-symbols-outlined text-[20px]">
                    save
                  </span>
                  <span>
                    {isSubmittingAdd ? 'Menyimpan...' : 'Simpan Akun Staf'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT AKUN staf (KHUSUS OWNER) */}
{editTarget && (
  <div
    onClick={() => setEditTarget(null)}
    role="dialog"
    aria-modal="true"
    className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1c30]/40 backdrop-blur-xs p-4"
  >
    <div
      onClick={(e) => e.stopPropagation()}
      className="w-full max-w-lg bg-white rounded-xl shadow-lg border border-[#e0c0b1]/40 p-6"
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-bold text-[#0b1c30]">
            Edit Akun Staf
          </h3>
          <p className="text-xs text-[#584237] mt-0.5">
            Perbarui informasi profil, peran, atau status aktif staf.
          </p>
        </div>
        <button
          type="button"
          aria-label="Tutup"
          onClick={() => setEditTarget(null)}
          className="p-1.5 rounded-lg text-[#584237] hover:bg-[#eff4ff] hover:text-[#0b1c30] transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]">
            close
          </span>
        </button>
      </div>

      {editError && (
        <div className="mb-4 p-3 rounded-lg bg-[#ffdad6] text-[#93000a] text-xs font-semibold">
          {editError}
        </div>
      )}

      <form
        onSubmit={handleEditEmployeeSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 gap-4"
      >
        <div>
          <label className="block text-xs font-semibold text-[#0b1c30] mb-1.5">
            Nama Lengkap
          </label>
          <input
            type="text"
            required
            value={editForm.name}
            onChange={(e) =>
              setEditForm({ ...editForm, name: e.target.value })
            }
            className="w-full h-10 px-3.5 rounded-lg bg-white border border-[#e0c0b1]/60 text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0b1c30] mb-1.5">
            Email
          </label>
          <input
            type="email"
            required
            value={editForm.username}
            onChange={(e) =>
              setEditForm({ ...editForm, username: e.target.value })
            }
            className="w-full h-10 px-3.5 rounded-lg bg-white border border-[#e0c0b1]/60 text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0b1c30] mb-1.5">
            Peran
          </label>
          <select
            value={editForm.role}
            onChange={(e) =>
              setEditForm({ ...editForm, role: e.target.value })
            }
            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e0c0b1]/60 text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20"
          >
            <option value="Staf">Staf</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0b1c30] mb-1.5">
            Status Akun
          </label>
          <select
            value={editForm.active ? 'true' : 'false'}
            onChange={(e) =>
              setEditForm({
                ...editForm,
                active: e.target.value === 'true',
              })
            }
            className="w-full h-10 px-3 rounded-lg bg-white border border-[#e0c0b1]/60 text-sm text-[#0b1c30] focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20"
          >
            <option value="true">Aktif</option>
            <option value="false">Nonaktif</option>
          </select>
        </div>

        <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setEditTarget(null)}
            className="px-4 py-2.5 rounded-lg border border-[#e0c0b1]/60 text-sm font-medium text-[#0b1c30] hover:bg-[#eff4ff] transition-colors"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSubmittingEdit}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#f97316] text-white font-semibold text-sm hover:bg-[#9d4300] transition-all duration-150 active:scale-[0.98] shadow-sm disabled:opacity-70"
          >
            <span className="material-symbols-outlined text-[20px]">
              save
            </span>
            <span>
              {isSubmittingEdit ? 'Menyimpan...' : 'Simpan Perubahan'}
            </span>
          </button>
        </div>
      </form>
    </div>
  </div>
)}

      {/* MODAL GANTI KATA SANDI */}
      {passwordTarget && (
        <div
          onClick={() => setPasswordTarget(null)}
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1c30]/45 backdrop-blur-xs p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-white rounded-xl border border-[#e0c0b1]/70 shadow-xl p-6 sm:p-8 my-auto"
          >
            <div className="flex items-start justify-between gap-4 pb-5 mb-5 border-b border-[#e0c0b1]/50">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#ffdbca]/60 text-[#9d4300] flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[26px]">
                    lock_reset
                  </span>
                </div>
                <div>
                  <h3 className="text-xl sm:text-2xl font-bold text-[#0b1c30] tracking-tight">
                    Ganti Kata Sandi
                  </h3>
                  <p className="text-xs sm:text-sm text-[#584237] mt-1">
                    Perbarui email terdaftar dan kata sandi untuk akun{' '}
                    <span className="font-semibold text-[#0b1c30]">
                      {passwordTarget.name}
                    </span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Tutup"
                onClick={() => setPasswordTarget(null)}
                className="p-1.5 rounded-lg text-[#584237] hover:bg-[#eff4ff] hover:text-[#0b1c30] transition-colors shrink-0"
              >
                <span className="material-symbols-outlined text-[22px]">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {passwordError && (
                <div className="p-3 rounded-lg bg-[#ffdad6] text-[#93000a] text-xs font-semibold flex items-center gap-2">
                  <span className="material-symbols-outlined text-[18px]">
                    error
                  </span>
                  <span>{passwordError}</span>
                </div>
              )}

              <div>
                <label className="block text-sm font-semibold text-[#0b1c30] mb-1.5">
                  Email Baru / Terdaftar
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#584237] text-[20px]">
                    mail
                  </span>
                  <input
                    type="email"
                    required
                    value={passwordForm.email}
                    onChange={(e) =>
                      setPasswordForm({
                        ...passwordForm,
                        email: e.target.value,
                      })
                    }
                    placeholder="Masukkan email baru untuk verifikasi"
                    className="w-full h-11 pl-10 pr-4 rounded-lg bg-white border border-[#e0c0b1] text-[#0b1c30] text-sm placeholder:text-[#584237]/60 focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20 transition-all"
                  />
                </div>
              </div>

              {/* Kata Sandi Saat Ini hanya wajib jika mengganti akun milik sendiri */}
              {isEditingSelf && (
                <div>
                  <label className="block text-sm font-semibold text-[#0b1c30] mb-1.5">
                    Kata Sandi Saat Ini
                  </label>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#584237] text-[20px]">
                      lock
                    </span>
                    <input
                      type={showPwd.current ? 'text' : 'password'}
                      required
                      value={passwordForm.currentPassword}
                      onChange={(e) =>
                        setPasswordForm({
                          ...passwordForm,
                          currentPassword: e.target.value,
                        })
                      }
                      placeholder="Masukkan kata sandi saat ini"
                      className="w-full h-11 pl-10 pr-11 rounded-lg bg-white border border-[#e0c0b1] text-[#0b1c30] text-sm placeholder:text-[#584237]/60 focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowPwd((prev) => ({
                          ...prev,
                          current: !prev.current,
                        }))
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#584237] hover:text-[#0b1c30] p-1 rounded-md"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        {showPwd.current ? 'visibility_off' : 'visibility'}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-sm font-semibold text-[#0b1c30]">
                    Kata Sandi Baru
                  </label>
                  {passwordForm.newPassword && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider ${strength.badgeClass}`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${strength.dotClass}`}
                      ></span>
                      <span>{strength.label}</span>
                    </span>
                  )}
                </div>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#584237] text-[20px]">
                    key
                  </span>
                  <input
                    type={showPwd.new ? 'text' : 'password'}
                    required
                    value={passwordForm.newPassword}
                    onChange={(e) => {
                      setPasswordForm({
                        ...passwordForm,
                        newPassword: e.target.value,
                      });
                      setPasswordError('');
                    }}
                    placeholder="Masukkan kata sandi baru"
                    className="w-full h-11 pl-10 pr-11 rounded-lg bg-white border border-[#e0c0b1] text-[#0b1c30] text-sm placeholder:text-[#584237]/60 focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowPwd((prev) => ({ ...prev, new: !prev.new }))
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#584237] hover:text-[#0b1c30] p-1 rounded-md"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPwd.new ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5 mt-2">
                  {[1, 2, 3, 4].map((step) => (
                    <div
                      key={step}
                      className={`h-1.5 rounded-full transition-colors ${
                        step <= strength.score
                          ? strength.color
                          : 'bg-[#e5eeff]'
                      }`}
                    ></div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#0b1c30] mb-1.5">
                  Konfirmasi Kata Sandi Baru
                </label>
                <div className="relative">
                  <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[#584237] text-[20px]">
                    verified_user
                  </span>
                  <input
                    type={showPwd.confirm ? 'text' : 'password'}
                    required
                    value={passwordForm.confirmPassword}
                    onChange={(e) => {
                      setPasswordForm({
                        ...passwordForm,
                        confirmPassword: e.target.value,
                      });
                      setPasswordError('');
                    }}
                    placeholder="Ulangi kata sandi baru"
                    className="w-full h-11 pl-10 pr-11 rounded-lg bg-white border border-[#e0c0b1] text-[#0b1c30] text-sm placeholder:text-[#584237]/60 focus:outline-none focus:border-[#f97316] focus:ring-2 focus:ring-[#f97316]/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowPwd((prev) => ({
                        ...prev,
                        confirm: !prev.confirm,
                      }))
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#584237] hover:text-[#0b1c30] p-1 rounded-md"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {showPwd.confirm ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#eff4ff] border border-[#e0c0b1]/60">
                <div className="flex items-start gap-3">
                  <span className="material-symbols-outlined text-[#006591] text-[20px] mt-0.5 shrink-0">
                    info
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-[#0b1c30] mb-1">
                      Syarat Kata Sandi
                    </p>
                    <p className="text-xs text-[#584237] leading-relaxed">
                      Minimal 8 karakter kombinasi huruf & angka untuk melindungi akses data transaksi Anda.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3 pt-4 border-t border-[#e0c0b1]/50">
                <button
                  type="button"
                  onClick={() => setPasswordTarget(null)}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-lg border border-[#e0c0b1] bg-transparent text-[#0b1c30] hover:bg-[#eff4ff] text-sm font-semibold transition-all duration-150 active:scale-[0.98]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPwd}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#f97316] text-white hover:bg-[#9d4300] text-sm font-semibold shadow-sm transition-all duration-150 active:scale-[0.98] disabled:opacity-70"
                >
                  <span className="material-symbols-outlined text-[18px]">
                    check_circle
                  </span>
                  <span>
                    {isSubmittingPwd
                      ? 'Menyimpan...'
                      : 'Simpan Kata Sandi Baru'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS AKUN */}
      {deleteTarget && (
        <div
          onClick={() => !isDeleting && setDeleteTarget(null)}
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b1c30]/40 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-xl shadow-lg border border-[#e0c0b1]/40 p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5 text-[#ba1a1a]">
              <span className="material-symbols-outlined text-[24px]">
                warning
              </span>
              <h3 className="text-base font-bold text-[#0b1c30]">
                Hapus Akun Staf?
              </h3>
            </div>
            <p className="text-xs text-[#584237] leading-relaxed">
              Apakah Anda yakin ingin menghapus akun{' '}
              <strong className="text-[#0b1c30]">{deleteTarget.name}</strong> (
              {deleteTarget.username})? 
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#e0c0b1]/60 text-xs font-medium text-[#0b1c30] hover:bg-[#eff4ff]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteEmployee}
                className="px-4 py-2 rounded-lg bg-[#ba1a1a] text-white text-xs font-semibold hover:opacity-90 disabled:opacity-70"
              >
                {isDeleting ? 'Menghapus...' : 'Ya, Hapus Akun'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-[#213145] text-[#eaf1ff] shadow-lg transition-all"
        >
          <span
            className={`material-symbols-outlined text-[20px] ${
              toast.type === 'error' ? 'text-[#ffb4ab]' : 'text-[#4edea3]'
            }`}
          >
            {toast.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <span className="text-sm font-medium">{toast.message}</span>
        </div>
      )}
    </div>
  );
}