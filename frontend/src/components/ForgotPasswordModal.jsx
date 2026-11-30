import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  Mail,
  X,
} from 'lucide-react';
import { sendPasswordResetEmailForAccount } from '../firebase';
import { validateEmailRealtime } from '../utils/emailValidation';

export default function ForgotPasswordModal({
  open,
  initialEmail = '',
  onClose,
  onToast,
}) {
  const [resetEmail, setResetEmail] = useState('');
  const [resetSending, setResetSending] = useState(false);
  const [resetFeedback, setResetFeedback] = useState(null);
  const [resetCooldown, setResetCooldown] = useState(0);

  useEffect(() => {
    if (!open) return;
    const candidate = String(initialEmail || '').trim();
    setResetEmail(candidate.includes('@') ? candidate : '');
    setResetFeedback(null);
  }, [open, initialEmail]);

  useEffect(() => {
    if (resetCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResetCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resetCooldown]);

  const emailValidation = validateEmailRealtime(resetEmail);

  if (!open) return null;

  async function handleSendPasswordReset(e) {
    e.preventDefault();
    if (resetCooldown > 0 || resetSending || !emailValidation.isValid) return;
    setResetFeedback(null);
    setResetSending(true);
    try {
      const res = await sendPasswordResetEmailForAccount(resetEmail);
      setResetFeedback({ type: 'success', text: res.message });
      setResetCooldown(60);
      onToast && onToast('Permintaan pemulihan kata sandi telah diproses.');
    } catch (err) {
      setResetFeedback({
        type: 'error',
        text: err?.message || 'Gagal mengirim email pemulihan kata sandi.',
      });
    } finally {
      setResetSending(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pemulihan Kata Sandi"
      data-testid="forgot-password-modal"
      onClick={() => !resetSending && onClose && onClose()}
    >
      <div
        className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-cyan-50 text-[#0B2D52] flex items-center justify-center shrink-0">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#0B2D52]">Pemulihan Kata Sandi</h3>
              <p className="text-[11px] text-slate-500">
                Kirim tautan reset aman melalui Firebase Auth
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={resetSending}
            onClick={() => onClose && onClose()}
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
            aria-label="Tutup dialog pemulihan kata sandi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Masukkan alamat email akun terdaftar Anda. Firebase Auth akan mengirimkan tautan pemulihan kata sandi yang aman ke kotak masuk email Anda.
        </p>

        <form onSubmit={handleSendPasswordReset} className="space-y-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">
              Email Akun Terdaftar
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                autoComplete="email"
                aria-invalid={emailValidation.isInvalid}
                aria-describedby={emailValidation.isInvalid ? 'forgot-password-email-error' : undefined}
                value={resetEmail}
                onChange={(e) => {
                  setResetEmail(e.target.value);
                  if (resetFeedback?.type === 'error') setResetFeedback(null);
                }}
                disabled={resetSending}
                placeholder="contoh: nama@belajar.id atau @gmail.com"
                data-testid="forgot-password-email-input"
                className={`w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl border text-xs focus:outline-none focus:ring-2 ${
                  emailValidation.isInvalid
                    ? 'border-rose-400 focus:ring-rose-300'
                    : emailValidation.isValid
                      ? 'border-emerald-400 focus:ring-emerald-200'
                      : 'border-slate-300 focus:ring-[#0E7490]'
                }`}
              />
              {emailValidation.isInvalid && (
                <AlertCircle
                  aria-hidden="true"
                  className="w-4 h-4 text-rose-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
              )}
              {emailValidation.isValid && (
                <CheckCircle2
                  aria-hidden="true"
                  className="w-4 h-4 text-emerald-600 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
              )}
            </div>
            {emailValidation.isInvalid && (
              <p
                id="forgot-password-email-error"
                role="alert"
                data-testid="forgot-password-email-error"
                className="mt-1.5 text-[11px] font-semibold text-rose-700 flex items-center gap-1"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                <span>{emailValidation.message}</span>
              </p>
            )}
          </div>

          {resetFeedback && (
            <div
              role={resetFeedback.type === 'error' ? 'alert' : 'status'}
              data-testid="forgot-password-feedback"
              className={`rounded-2xl p-3 text-xs font-medium border flex items-start gap-2 ${
                resetFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {resetFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              )}
              <span>{resetFeedback.text}</span>
            </div>
          )}

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Catatan: Untuk akun yang masuk khusus dengan Google, pemulihan kata sandi juga dikelola langsung di Keamanan Akun Google.
          </p>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={resetSending}
              onClick={() => onClose && onClose()}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={resetSending || resetCooldown > 0 || !emailValidation.isValid}
              data-testid="forgot-password-submit-button"
              className="px-4 py-2.5 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {resetSending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Mengirim…</span>
                </>
              ) : resetCooldown > 0 ? (
                <span>Kirim Ulang ({resetCooldown}d)</span>
              ) : (
                <span>Kirim Email Pemulihan</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
