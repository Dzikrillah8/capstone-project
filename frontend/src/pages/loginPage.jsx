import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';

export default function LoginPage() {
  const navigate = useNavigate();

  const [role, setRole] = useState('staf'); // 'staf' | 'owner'
  const [identifier, setIdentifier] = useState('');
  const [secret, setSecret] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // state pesan & highlight error
  const [errorMsg, setErrorMsg] = useState('');
  const [errorField, setErrorField] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  // state untuk Modal Lupa Kata Sandi (Owner)
  const [isForgotModalOpen, setIsForgotModalOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [isSendingForgot, setIsSendingForgot] = useState(false);
  const [forgotFeedback, setForgotFeedback] = useState({ type: '', text: '' });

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

  const handleForgotPasswordClick = () => {
    if (role === 'staf') {
      triggerToast('Hubungi Owner untuk reset Kata Sandi.');
      return;
    }
    setForgotEmail(identifier.trim());
    setForgotFeedback({ type: '', text: '' });
    setIsForgotModalOpen(true);
  };

  const handleSendResetLink = async (e) => {
    e.preventDefault();
    setForgotFeedback({ type: '', text: '' });
    setIsSendingForgot(true);

    try {
      const res = await api.post('/auth/forgot-password', {
        email: forgotEmail.trim(),
      });
      setForgotFeedback({
        type: 'success',
        text:
          res.data?.message ||
          'Tautan reset kata sandi telah dikirim ke email Owner Anda.',
      });
    } catch (err) {
      setForgotFeedback({
        type: 'error',
        text:
          err.response?.data?.message ||
          'Gagal mengirim email reset kata sandi. Coba lagi beberapa saat.',
      });
    } finally {
      setIsSendingForgot(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] flex flex-col justify-between selection:bg-[#f97316] selection:text-white relative overflow-x-hidden">
      {/* bg blur */}
      <div className="fixed inset-0 pointer-events-none -z-10">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-[#f97316]/10 blur-3xl"></div>
        <div className="absolute top-1/2 -right-40 w-[30rem] h-[30rem] rounded-full bg-[#ffdbca]/30 blur-3xl"></div>
        <div className="absolute -bottom-24 left-1/3 w-80 h-80 rounded-full bg-[#6cf8bb]/20 blur-3xl"></div>
      </div>

      {/* centered card */}
      <main className="flex-1 min-h-screen flex items-center justify-center w-full px-4 py-6 relative">
        <div className="w-full max-w-xl mx-auto flex flex-col items-center justify-center">
          <div className="w-full rounded-2xl shadow-xl overflow-hidden bg-white border border-slate-200/60">
            <div className="p-6 md:p-8 flex flex-col justify-between bg-white">
              <div>
                {/* header */}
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

                {/* title */}
                <div className="mt-6">
                  <h2 className="text-2xl md:text-[28px] text-[#0b1c30] font-bold tracking-tight">
                    Selamat Datang Kembali
                  </h2>
                </div>

                {/* Role Switcher Tabs */}
                {/* switcher tabs */}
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

                {/* banner pesan error validasi */}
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

                {/* login form */}
                <form onSubmit={handleLoginSubmit} noValidate className="mt-6 space-y-4">
                  {/* identifier Field */}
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

                  {/* password Field */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="user-pin"
                        className="text-sm font-semibold text-[#0b1c30]"
                      >
                        {role === 'staf'
                          ? 'Password'
                          : 'Password'}
                      </label>
                      <button
                        type="button"
                        onClick={handleForgotPasswordClick}
                        className="text-xs text-[#9d4300] hover:underline font-semibold"
                      >
                        Lupa Password?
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

                  {/* button submit */}
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full mt-4 py-3 px-6 rounded-lg bg-[#f97316] hover:bg-[#9d4300] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-[0.99] disabled:opacity-70"
                  >
                    <span>{isLoading ? 'Memverifikasi...' : 'Masuk'}</span>
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* footer */}
      <footer className="w-full max-w-7xl mx-auto px-4 md:px-8 py-4 flex items-center justify-center text-[#584237]">
        <p className="text-xs">
          © 2026 Sun Orange Caravan - Juice &amp; Smoothies Bar
        </p>
      </footer>

      {/* toast notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#213145] text-[#eaf1ff] px-4 py-3 rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-medium border-l-4 border-[#f97316]">
          <span className="material-symbols-outlined text-[#f97316] text-[18px]">
            info
          </span>
          <span>{toastMessage}</span>
        </div>
      )}

  {/* modal Lupa Password Owner (kirim tautan reset via email) */}
      {isForgotModalOpen && (
        <div
          onClick={() => setIsForgotModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#213145]/60 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-[400px] rounded-2xl shadow-xl overflow-hidden border border-slate-200/80"
          >
            <div className="p-5 border-b border-[#eff4ff] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-lg bg-[#ffdbca] text-[#9d4300] flex items-center justify-center">
                  <span className="material-symbols-outlined text-[18px]">
                    mail_lock
                  </span>
                </span>
                <h3 className="text-sm font-bold text-[#0b1c30]">
                  Reset Kata Sandi Owner
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsForgotModalOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#eff4ff] flex items-center justify-center text-[#584237] hover:text-[#0b1c30]"
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleSendResetLink} className="p-5 space-y-4">
              <p className="text-xs text-[#584237] leading-relaxed">
                Masukkan alamat email <strong>Owner</strong> yang terdaftar.
                Kami akan mengirimkan tautan untuk mengatur ulang kata sandi
                (berlaku selama 15 menit).
              </p>

              {forgotFeedback.text && (
                <div
                  className={`p-3 rounded-xl text-xs font-medium border ${
                    forgotFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-[#006c49]'
                      : 'bg-[#ffdad6]/70 border-rose-200 text-[#93000a]'
                  }`}
                >
                  {forgotFeedback.text}
                </div>
              )}

              <div>
                <label
                  htmlFor="forgot-owner-email"
                  className="block text-xs font-bold text-[#0b1c30] mb-1.5"
                >
                  Email Owner Terdaftar
                </label>
                <input
                  id="forgot-owner-email"
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="Contoh: owner@sunorange.id"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#eff4ff] focus:bg-white focus:ring-2 focus:ring-[#f97316]/30 text-sm text-[#0b1c30] outline-none transition-all"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsForgotModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-[#eff4ff] hover:bg-[#dbe8ff] text-[#0b1c30] text-xs font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSendingForgot}
                  className="px-4 py-2 rounded-lg bg-[#f97316] hover:bg-[#9d4300] text-white text-xs font-semibold disabled:opacity-60"
                >
                  {isSendingForgot ? 'Mengirim...' : 'Kirim Tautan Reset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}