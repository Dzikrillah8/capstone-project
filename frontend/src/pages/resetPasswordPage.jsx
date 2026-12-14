import { useState } from "react";
import { useSearchParams, useNavigate, Link } from "react-router-dom";
import api from "../services/api";

export default function ResetPasswordPage() {
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();
    const token = searchParams.get("token") || "";

    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [feedback, setFeedback] = useState({ type: "", text: "" });

    const handleSubmit = async (e) => {
        const isStrongPassword = /^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(newPassword);
        e.preventDefault();
        setFeedback({ type: "", text: "" });

        if (!token) {
        setFeedback({
            type: "error",
            text: "Token reset kata sandi tidak ditemukan. Gunakan tautan dari email Anda.",
        });
        return;
        }

        if (!isStrongPassword) {
            setFeedback({
                type: "error",
                text: "Kata sandi baru minimal 8 karakter dan wajib mengandung kombinasi huruf dan angka.",
            });
            return;
            }

        if (newPassword !== confirmPassword) {
        setFeedback({
            type: "error",
            text: "Konfirmasi kata sandi tidak cocok.",
        });
        return;
        }

        setIsSubmitting(true);
        try {
        const res = await api.post("/auth/reset-password", {
            token,
            newPassword,
        });

        setFeedback({
            type: "success",
            text:
            res.data?.message ||
            "Kata sandi berhasil diperbarui. Mengalihkan ke halaman masuk...",
        });

        setTimeout(() => {
            navigate("/login");
        }, 2000);
        } catch (err) {
        setFeedback({
            type: "error",
            text:
            err.response?.data?.message ||
            "Tautan tidak valid atau sudah kedaluwarsa. Silakan minta ulang tautan reset.",
        });
        } finally {
        setIsSubmitting(false);
        }
    };

    return (
        <div className="bg-[#f8f9ff] text-[#0b1c30] min-h-screen flex items-center justify-center px-4 py-6">
        <div className="w-full max-w-[420px] rounded-2xl shadow-xl overflow-hidden bg-white border border-slate-200/60 p-6 sm:p-7">
            {/* Brand Header */}
            <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-[#ffdbca]/60 border border-orange-200 flex items-center justify-center text-[#f97316] shrink-0">
                <span className="material-symbols-outlined text-[22px]">
                lock_reset
                </span>
            </div>
            <div>
                <h2 className="text-base font-extrabold text-[#0b1c30] leading-tight">
                Sun Orange Caravan
                </h2>
                <p className="text-[10px] font-bold tracking-wider uppercase text-[#9d4300]">
                Pemulihan Akun Owner
                </p>
            </div>
            </div>

            <h1 className="text-xl font-extrabold text-[#0b1c30] tracking-tight mb-1">
            Buat Kata Sandi Baru
            </h1>
            <p className="text-xs text-[#584237] mb-5">
            Masukkan kata sandi baru minimal 8 karakter (kombinasi huruf &amp; angka) untuk akun Anda.
            </p>

            {feedback.text && (
            <div
                className={`mb-4 p-3 rounded-xl text-xs font-medium border ${
                feedback.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-[#006c49]"
                    : "bg-[#ffdad6]/70 border-rose-200 text-[#93000a]"
                }`}
            >
                {feedback.text}
            </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
            <div>
                <label className="block text-xs font-bold text-[#0b1c30] mb-1.5">
                Kata Sandi Baru
                </label>
                <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#584237]">
                    lock
                </span>
                <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 8 karakter (huruf & angka)"
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-[#eff4ff] border border-transparent focus:border-[#f97316] focus:bg-white text-xs text-[#0b1c30] focus:outline-none"
                />
                <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#584237]"
                >
                    <span className="material-symbols-outlined text-[18px]">
                    {showPassword ? "visibility_off" : "visibility"}
                    </span>
                </button>
                </div>
            </div>

            <div>
                <label className="block text-xs font-bold text-[#0b1c30] mb-1.5">
                Konfirmasi Kata Sandi Baru
                </label>
                <div className="relative">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#584237]">
                    check_circle
                </span>
                <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi baru"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#eff4ff] border border-transparent focus:border-[#f97316] focus:bg-white text-xs text-[#0b1c30] focus:outline-none"
                />
                </div>
            </div>

            <button
                type="submit"
                disabled={isSubmitting || !token}
                className="w-full py-2.5 rounded-xl bg-[#f97316] hover:opacity-95 text-white text-xs font-bold shadow-md shadow-orange-500/20 transition-all disabled:opacity-60"
            >
                {isSubmitting ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
            </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-100 text-center">
            <Link
                to="/login"
                className="text-xs font-bold text-[#9d4300] hover:underline"
            >
                &larr; Kembali ke Halaman Masuk
            </Link>
            </div>
        </div>
        </div>
    );
}