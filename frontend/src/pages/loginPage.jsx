import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

export default function LoginPage() {
  const navigate = useNavigate();

  const [role, setRole] = useState('staf'); // 'staf' | 'owner'
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [rememberSession, setRememberSession] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  // state pesan & highlight error
  const [errorMsg, setErrorMsg] = useState('');
  const [errorField, setErrorField] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const triggerToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage('');
    }, 3500);
  };

  const clearError = () => {
    if (errorMsg) setErrorMsg('');
    if (errorField) setErrorField('');
  };

  const handleRoleChange = (selectedRole) => {
    setRole(selectedRole);
    setIdentifier('');
    setSecret('');
    setShowSecret(false);
    clearError();
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    clearError();

    // validasi input kosong
    if (!identifier.trim()) {
      setErrorField('identifier');
      setErrorMsg('Email wajib diisi.');
      return;
    }

    if (!secret) {
      setErrorField('password');
      setErrorMsg('Kata sandi wajib diisi.');
      return;
    }

    setIsLoading(true);

    try {
      const mappedRole = role === 'owner' ? 'owner' : 'staf';
      const response = await api.post('/auth/login', {
        identifier: identifier.trim(),
        password: secret,
        role: mappedRole,
      });

      const { accessToken, user } = response.data.data;

      localStorage.setItem('accessToken', accessToken);
      localStorage.setItem('user', JSON.stringify(user));

      navigate('/dashboard');
    } catch (err) {
      const data = err.response?.data;
      const serverMessage =
        data?.message ||
        'Gagal terhubung ke server. Pastikan backend berjalan.';

      setErrorMsg(serverMessage);

      // tandai input sesuai jenis error
      if (data?.errorCode === 'USER_NOT_FOUND') {
        setErrorField('identifier');
      } else if (data?.errorCode === 'WRONG_PASSWORD') {
        setErrorField('password');
        setSecret(''); 
      } else if (data?.errorCode === 'ROLE_MISMATCH') {
        setErrorField('role');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] flex flex-col justify-between selection:bg-[#f97316] selection:text-white relative overflow-x-hidden">
      {/* Ambient Background Blurs */}
      <div className="fixed inset-0 pointer-events-none -z-10">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#f97316]/10 blur-3xl"></div>
        <div className="absolute top-1/2 -right-40 w-[30rem] h-[30rem] rounded-full bg-[#ffdbca]/30 blur-3xl"></div>
        <div className="absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-[#6cf8bb]/20 blur-3xl"></div>
      </div>

      {/* Main Centered Card */}
      <main className="flex-1 min-h-screen flex items-center justify-center w-full px-4 md:px-8 py-6 relative">
        <div className="w-full max-w-xl mx-auto flex flex-col items-center justify-center">
          <div className="w-full rounded-2xl shadow-xl overflow-hidden bg-white border border-slate-200/60">
            <div className="p-6 md:p-8 flex flex-col justify-between bg-white">
              <div>
                {/* Brand Header */}
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-center text-[#f97316] shadow-xs">
                    <span className="material-symbols-outlined icon-filled text-[22px]">
                      nutrition
                    </span>
                  </div>
                  <div>
                    <p className="text-lg text-[#0b1c30] leading-tight font-bold">
                      Sun Orange Caravan
                    </p>
                    <span className="text-[11px] tracking-wider uppercase text-[#9d4300] font-bold block">
                      JUICE &amp; SMOOTHIES BAR
                    </span>
                  </div>
                </div>

                {/* Title */}
                <div className="mt-6">
                  <h2 className="text-2xl md:text-[28px] text-[#0b1c30] font-bold tracking-tight">
                    Selamat Datang Kembali
                  </h2>
                </div>

                {/* Role Switcher Tabs */}
                <div className="mt-6 p-1 rounded-xl bg-[#e5eeff] flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleRoleChange('staf')}
                    className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      role === 'staf'
                        ? 'shadow-sm bg-white text-[#0b1c30]'
                        : 'text-[#584237] hover:text-[#0b1c30]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      point_of_sale
                    </span>
                    <span>Staf</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRoleChange('owner')}
                    className={`flex-1 py-2 px-3 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
                      role === 'owner'
                        ? 'shadow-sm bg-white text-[#0b1c30]'
                        : 'text-[#584237] hover:text-[#0b1c30]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      shield_person
                    </span>
                    <span>Owner</span>
                  </button>
                </div>

                {/* Banner Pesan Error Validasi */}
                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-4 p-3.5 rounded-xl bg-[#ffdad6] border border-[#ba1a1a]/30 text-[#93000a] text-xs font-semibold flex items-start gap-2.5"
                  >
                    <span className="material-symbols-outlined text-[18px] shrink-0 mt-0.5">
                      error
                    </span>
                    <span className="leading-relaxed">{errorMsg}</span>
                  </div>
                )}

                {/* Login Form */}
                <form onSubmit={handleLoginSubmit} noValidate className="mt-6 space-y-4">
                  {/* Identifier Field */}
                  <div>
                    <label
                      htmlFor="user-id"
                      className="block text-sm font-semibold text-[#0b1c30] mb-1.5"
                    >
                      {role === 'staf'
                        ? 'Email Staf'
                        : 'Email Owner'}
                    </label>
                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#584237]">
                        <span className="material-symbols-outlined text-[20px]">
                          {role === 'staf' ? 'badge' : 'admin_panel_settings'}
                        </span>
                      </span>
                      <input
                        id="user-id"
                        type={role === 'owner' ? 'email' : 'text'}
                        required
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder={
                          role === 'staf'
                            ? 'Contoh: staf@gmail.com'
                            : 'Contoh: owner@sunorange.id'
                        }
                        className={`w-full pl-10 pr-4 py-2.5 rounded-lg text-[#0b1c30] placeholder:text-[#584237]/50 text-sm outline-none transition-all ${
                          errorField === 'identifier'
                            ? 'bg-[#ffdad6]/30 ring-2 ring-[#ba1a1a]'
                            : 'bg-[#eff4ff] focus:bg-white focus:ring-2 focus:ring-[#f97316]/30 focus:shadow-sm'
                        }`}
                        />
                    </div>
                  </div>

                  {/* Password Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="user-pin"
                        className="text-sm font-semibold text-[#0b1c30]"
                      >
                        {role === 'staf'
                          ? 'Password'
                          : 'Kata Sandi Akun'}
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          triggerToast(
                            'Hubungi Owner untuk reset Kata Sandi.'
                          )
                        }
                        className="text-xs text-[#9d4300] hover:underline font-semibold"
                      >
                        Lupa PIN / Sandi?
                      </button>
                    </div>

                    <div className="relative">
                      <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#584237]">
                        <span className="material-symbols-outlined text-[20px]">
                          lock
                        </span>
                      </span>
                      <input
                        id="user-pin"
                        type={showSecret ? 'text' : 'password'}
                        maxLength={64}
                        required
                        value={secret}
                        onChange={(e) => setSecret(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className={`w-full pl-10 pr-11 py-2.5 rounded-lg text-[#0b1c30] placeholder:text-[#584237]/50 text-sm outline-none transition-all [&::-ms-reveal]:hidden [&::-ms-clear]:hidden ${
                          errorField === 'password'
                            ? 'bg-[#ffdad6]/30 ring-2 ring-[#ba1a1a]'
                            : 'bg-[#eff4ff] focus:bg-white focus:ring-2 focus:ring-[#f97316]/30 focus:shadow-sm'
                        }`}
                      />
                      <button
                        type="button"
                        aria-label="Lihat atau sembunyikan PIN"
                        onClick={() => setShowSecret((prev) => !prev)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#584237] hover:text-[#0b1c30] focus:outline-none"
                      >
                        <span className="material-symbols-outlined text-[20px]">
                          {showSecret ? 'visibility_off' : 'visibility'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full mt-4 py-3 px-6 rounded-lg bg-[#f97316] hover:bg-[#9d4300] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-[0.99] disabled:opacity-70"
                  >
                    <span>{isLoading ? 'Memverifikasi...' : 'Masuk'}</span>
                  </button>
                </form>

                {/* Operational Admin Support Button */}
                <div className="mt-6 pt-4 flex flex-col sm:flex-row items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      triggerToast(
                        'Pusat bantuan: WhatsApp Support +62-811-9988-SUN'
                      )
                    }
                    className="w-full py-2.5 px-3 rounded-lg bg-[#eff4ff] hover:bg-[#e5eeff] text-[#584237] hover:text-[#0b1c30] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px] text-[#006c49]">
                      contact_support
                    </span>
                    <span>Bantuan Admin Operasional</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-7xl mx-auto px-4 md:px-8 py-4 flex items-center justify-center text-[#584237]">
        <p className="text-xs">
          © 2026 Sun Orange Caravan - Juice &amp; Smoothies Bar
        </p>
      </footer>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#213145] text-[#eaf1ff] px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium border-l-4 border-[#f97316]">
          <span className="material-symbols-outlined text-[#f97316] text-[18px]">
            info
          </span>
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}






