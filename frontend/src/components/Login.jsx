import { useState } from 'react';
import {
  ShieldCheck,
  GraduationCap,
  Users,
  Building2,
  LogIn,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Lock,
  Sparkles,
  KeyRound,
  ChevronDown,
  ChevronUp,
  UserPlus,
  Mail,
  User,
  Eye,
  EyeOff,
} from 'lucide-react';
import { apiFetch, setToken } from '../api';
import {
  getPostLoginRoute,
  isFirebaseWebConfigured,
  normalizeRoleFromFirestore,
  signInWithGoogleAndResolveRole,
} from '../firebase';
import {
  PUBLIC_REGISTER_CATEGORIES,
  PUBLIC_SELF_REGISTER_ROLE,
} from '../constants';
import { evaluatePasswordStrength, getPasswordWeakMessage } from '../utils/passwordStrength';
import {
  classifyLoginCredential,
  isAdminCredential,
  validateEmailRealtime,
} from '../utils/emailValidation';
import PasswordStrengthMeter from './PasswordStrengthMeter';
import ForgotPasswordModal from './ForgotPasswordModal';
import logoMonsa from '../assets/logo-monsa.png';

const ROLE_CARDS = [
  {
    id: 'orang_tua_siswa',
    title: 'Siswa / Orang Tua',
    routeLabel: 'Portal Pelapor',
    icon: Users,
    badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    desc: 'Kirim aduan/aspirasi aman (termasuk jalur Anonim UU PDP & Prioritas Rentan) dan pantau balasan sekolah.',
  },
  {
    id: 'guru',
    title: 'Guru / Tim TPPK',
    routeLabel: 'Dashboard Guru',
    icon: GraduationCap,
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    desc: 'Lihat daftar pengaduan masuk, verifikasi laporan piket/TPPK, perbarui status, dan kirim balasan tindak lanjut.',
  },
  {
    id: 'kepala_sekolah',
    title: 'Kepala Sekolah',
    routeLabel: 'Dashboard Kepsek',
    icon: Building2,
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200',
    desc: 'Pantau seluruh pengaduan sekolah real-time, awasi kasus darurat anak/SLA, dan berikan arahan/balasan resmi.',
  },
];

export default function Login({
  school,
  sessionTimeoutMessage = '',
  onDismissSessionTimeout,
  onLoginSuccess,
  onCancel,
  onToast,
}) {
  const [authTab, setAuthTab] = useState('login'); // 'login' | 'register'
  const [registeredEmail, setRegisteredEmail] = useState('');
  const [registerFullName, setRegisterFullName] = useState('');
  const [registerCategory, setRegisterCategory] = useState(PUBLIC_REGISTER_CATEGORIES[0].id);
  const [noEnrolledChildConfirmed, setNoEnrolledChildConfirmed] = useState(false);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [localLoading, setLocalLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [showLocalForm, setShowLocalForm] = useState(true);
  const [showLocalRegisterForm, setShowLocalRegisterForm] = useState(true);
  const [phoneOrEmail, setPhoneOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [regPhoneOrEmail, setRegPhoneOrEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);

  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetPrefillEmail, setResetPrefillEmail] = useState('');

  const firebaseReady = isFirebaseWebConfigured();
  const loginCredential = classifyLoginCredential(phoneOrEmail);
  const isAdminLoginMode = loginCredential.credentialType === 'admin';
  const googleEmailValidation = validateEmailRealtime(registeredEmail);

  function openForgotPasswordModal(prefillEmail = '') {
    const rawCandidate = String(prefillEmail || registeredEmail || phoneOrEmail || '').trim();
    const candidate = isAdminCredential(rawCandidate) ? '' : rawCandidate;
    setResetPrefillEmail(candidate);
    setResetModalOpen(true);
  }

  async function handleRegisteredGoogleLogin(e) {
    if (e) e.preventDefault();
    setErrorMsg('');
    setStatusNotice('');
    const trimmedEmail = registeredEmail.trim();
    if (isAdminCredential(trimmedEmail)) {
      setErrorMsg(
        'Akun Admin Sekolah tidak menggunakan Google Sign-In. Masukkan username "admin" dan kata sandi pada formulir Masuk Akun di atas.'
      );
      return;
    }
    if (trimmedEmail && googleEmailValidation.isInvalid) {
      setErrorMsg(googleEmailValidation.message);
      return;
    }

    setGoogleLoading(true);
    try {
      const session = await signInWithGoogleAndResolveRole({
        expectedEmail: trimmedEmail || undefined,
      });
      if (!session) {
        setStatusNotice('Mengalihkan ke halaman otentikasi Google…');
        return;
      }
      const { user, role, route } = session;
      setStatusNotice(`Berhasil masuk sebagai ${user.role_label}. Mengarahkan ke ${route.dashboardTitle}…`);
      onToast && onToast(`Selamat datang, ${user.full_name} (${user.role_label})!`);
      onLoginSuccess && onLoginSuccess({ user, role, route });
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Jendela login Google ditutup sebelum selesai. Silakan coba lagi.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg('Domain web ini belum terdaftar di Firebase Authentication (Authorized Domains).');
      } else {
        setErrorMsg(err?.message || 'Gagal masuk dengan akun Google. Periksa koneksi internet Anda.');
      }
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleGoogleRegistration(e) {
    if (e) e.preventDefault();
    setErrorMsg('');
    setStatusNotice('');
    if (!noEnrolledChildConfirmed) {
      setErrorMsg(
        'Centang pernyataan terlebih dahulu: pendaftaran baru hanya berlaku bagi pengguna yang tidak memiliki anak bersekolah di sekolah ini.'
      );
      return;
    }
    setGoogleLoading(true);
    try {
      const session = await signInWithGoogleAndResolveRole({
        preferredDisplayName: registerFullName.trim() || undefined,
        preferredRoleLabel: `${registerCategory} (Non-Orang Tua Siswa)`,
      });
      if (!session) {
        setStatusNotice('Mengalihkan ke halaman pendaftaran Google…');
        return;
      }
      const { user, role, route } = session;
      setStatusNotice(`Akun berhasil terdaftar sebagai ${user.role_label}. Mengarahkan ke ${route.dashboardTitle}…`);
      onToast && onToast(`Pendaftaran berhasil! Selamat datang, ${user.full_name}.`);
      onLoginSuccess && onLoginSuccess({ user, role, route });
    } catch (err) {
      const code = err?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setErrorMsg('Jendela pendaftaran Google ditutup sebelum selesai. Silakan coba lagi.');
      } else if (code === 'auth/unauthorized-domain') {
        setErrorMsg('Domain web ini belum terdaftar di Firebase Authentication (Authorized Domains).');
      } else {
        setErrorMsg(err?.message || 'Gagal mendaftar dengan akun Google. Periksa koneksi internet Anda.');
      }
    } finally {
      setGoogleLoading(false);
    }
  }

  async function handleLegacySchoolLogin(e) {
    e.preventDefault();
    setErrorMsg('');
    setStatusNotice('');
    const credential = classifyLoginCredential(phoneOrEmail);
    if (credential.credentialType === 'empty') {
      setErrorMsg('Masukkan "admin" atau alamat email akun terdaftar Anda terlebih dahulu.');
      return;
    }
    if (credential.isInvalid) {
      setErrorMsg(credential.message);
      return;
    }
    if (!password) {
      setErrorMsg('Masukkan kata sandi akun Anda terlebih dahulu.');
      return;
    }

    const authMode = credential.credentialType === 'admin' ? 'admin_username' : 'email';
    setLocalLoading(true);
    try {
      const res = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          phone_or_email: credential.normalized,
          password,
          auth_mode: authMode,
        }),
      });
      setToken(res.token);
      setPassword('');
      setShowLoginPassword(false);

      const resolvedIdentifier =
        res.user?.email || res.user?.phone_or_email || credential.normalized;
      const normalizedRole =
        credential.credentialType === 'admin'
          ? 'admin_sekolah'
          : normalizeRoleFromFirestore(res.user?.role, resolvedIdentifier);
      const route = getPostLoginRoute(normalizedRole);
      const enrichedUser = {
        ...res.user,
        role: normalizedRole,
        normalized_role: normalizedRole,
        role_label: route.label,
        email: res.user?.email || (credential.credentialType === 'email' ? credential.normalized : ''),
        verification_status: res.user?.verification_status || 'verified',
        auth_provider: credential.credentialType === 'admin' ? 'school_admin' : 'school_email',
      };
      setStatusNotice(`Berhasil masuk sebagai ${route.label}. Membuka ${route.dashboardTitle}…`);
      onToast && onToast(`Berhasil masuk sebagai ${enrichedUser.full_name} (${route.label}).`);
      onLoginSuccess && onLoginSuccess({ user: enrichedUser, role: normalizedRole, route });
    } catch (err) {
      setErrorMsg(
        err?.message ||
          (credential.credentialType === 'admin'
            ? 'Kata sandi akun Admin tidak sesuai.'
            : 'Email terdaftar atau kata sandi akun sekolah tidak sesuai.')
      );
    } finally {
      setLocalLoading(false);
    }
  }

  const regPasswordStrength = evaluatePasswordStrength(regPassword);

  async function handleLegacySchoolRegister(e) {
    e.preventDefault();
    setErrorMsg('');
    setStatusNotice('');
    if (!noEnrolledChildConfirmed) {
      setErrorMsg(
        'Centang pernyataan terlebih dahulu: pendaftaran baru hanya berlaku bagi pengguna yang tidak memiliki anak bersekolah di sekolah ini.'
      );
      return;
    }
    if (!regPasswordStrength.isValid) {
      setErrorMsg(getPasswordWeakMessage(regPasswordStrength));
      return;
    }
    setLocalLoading(true);
    try {
      const res = await apiFetch('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: registerFullName.trim(),
          phone_or_email: regPhoneOrEmail.trim(),
          password: regPassword,
          role: PUBLIC_SELF_REGISTER_ROLE.id,
          no_enrolled_child_confirmed: true,
          bio_note: `${registerCategory} (Tidak memiliki anak bersekolah)`,
        }),
      });
      setToken(res.token);
      setRegPassword('');
      setNoEnrolledChildConfirmed(false);
      const normalizedRole = normalizeRoleFromFirestore(res.user?.role, res.user?.phone_or_email);
      const route = getPostLoginRoute(normalizedRole);
      const enrichedUser = {
        ...res.user,
        normalized_role: normalizedRole,
        role_label: route.label,
        auth_provider: 'school_api',
      };
      onToast && onToast(`Pendaftaran Masyarakat Umum berhasil! Selamat datang, ${enrichedUser.full_name}.`);
      onLoginSuccess && onLoginSuccess({ user: enrichedUser, role: normalizedRole, route });
    } catch (err) {
      setErrorMsg(err?.message || 'Gagal mendaftarkan akun Masyarakat Umum. Periksa data Anda.');
    } finally {
      setLocalLoading(false);
    }
  }

  return (
    <div className="space-y-4" data-testid="monsa-login-screen">
      {/* Official Hero Card */}
      <div className="bg-gradient-to-br from-[#0B2D52] via-[#0F4C75] to-[#0E7490] rounded-3xl p-5 text-white shadow-lg space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-white p-1 shrink-0 shadow">
            <img
              src={logoMonsa}
              alt="Logo UPTD SPF SDN Unggulan Mongisidi 1"
              className="w-full h-full object-contain rounded-xl"
            />
          </div>
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/15 text-cyan-100">
              <ShieldCheck className="w-3 h-3" /> Satu Pintu Masuk · RBAC Firestore
            </span>
            <h2 className="text-base font-extrabold leading-tight mt-1">
              Masuk &amp; Daftar SI-PAKAINGE MONSA
            </h2>
            <p className="text-[11px] text-cyan-100 truncate">
              {school?.name || 'UPTD SPF SD Negeri Unggulan Mongisidi 1 Makassar'}
            </p>
          </div>
        </div>

        {/* 2-Tab Auth Switcher: Masuk Akun | Daftar Non-Wali */}
        <div className="grid grid-cols-2 gap-1.5 bg-white/15 p-1 rounded-2xl">
          <button
            type="button"
            onClick={() => {
              setAuthTab('login');
              setShowLoginPassword(false);
              setErrorMsg('');
            }}
            data-testid="login-tab-registered"
            className={`min-h-[42px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              authTab === 'login'
                ? 'bg-white text-[#0B2D52] shadow'
                : 'text-cyan-100 hover:bg-white/10'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Masuk Akun</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab('register');
              setShowLoginPassword(false);
              setErrorMsg('');
            }}
            data-testid="login-tab-register-google"
            className={`min-h-[42px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              authTab === 'register'
                ? 'bg-white text-[#0B2D52] shadow'
                : 'text-cyan-100 hover:bg-white/10'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Daftar Non-Wali</span>
          </button>
        </div>

        {sessionTimeoutMessage && (
          <div
            role="alert"
            data-testid="admin-session-timeout-banner"
            className="bg-amber-400/25 border border-amber-300/70 rounded-2xl p-3 text-xs text-amber-50 flex items-start gap-2"
          >
            <Lock className="w-4 h-4 text-amber-200 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="font-semibold leading-relaxed flex-1">{sessionTimeoutMessage}</p>
          </div>
        )}

        {authTab === 'login' ? (
          <form onSubmit={handleLegacySchoolLogin} className="space-y-3" data-testid="primary-password-login-form">
            <div className="bg-white/10 border border-white/20 rounded-2xl p-3 text-[11px] text-cyan-50 leading-relaxed">
              <strong>Pembedaan Login Akun:</strong> Khusus <strong>Admin Sekolah</strong> cukup masukkan username <code className="font-bold text-white">admin</code>. Untuk <strong>Kepala Sekolah, Guru/TPPK, Orang Tua/Wali, dan Siswa</strong>, masukkan <strong>email terdaftar</strong> beserta kata sandi Anda.
            </div>
            <div>
              <label className="block text-[11px] font-bold text-cyan-100 mb-1">
                Username Admin atau Email Terdaftar
              </label>
              <div className="relative">
                {isAdminLoginMode ? (
                  <ShieldCheck className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                ) : (
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                )}
                <input
                  type="text"
                  value={phoneOrEmail}
                  onChange={(e) => {
                    setPhoneOrEmail(e.target.value);
                    setErrorMsg('');
                    if (sessionTimeoutMessage && onDismissSessionTimeout) {
                      onDismissSessionTimeout();
                    }
                  }}
                  required
                  autoComplete="username"
                  aria-invalid={loginCredential.isInvalid}
                  aria-describedby={loginCredential.isInvalid ? 'school-login-contact-error' : undefined}
                  placeholder="admin (Admin) atau email terdaftar (nama@monsa.sch.id)"
                  data-testid="school-login-contact-input"
                  className={`w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-xs font-medium focus:outline-none focus:ring-2 ${
                    loginCredential.isInvalid
                      ? 'ring-2 ring-rose-400 focus:ring-rose-400'
                      : loginCredential.isValid
                        ? 'ring-1 ring-emerald-400 focus:ring-cyan-300'
                        : 'focus:ring-cyan-300'
                  }`}
                />
                {loginCredential.isInvalid && (
                  <AlertCircle
                    aria-hidden="true"
                    className="w-4 h-4 text-rose-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                )}
                {loginCredential.isValid && (
                  <CheckCircle2
                    aria-hidden="true"
                    className="w-4 h-4 text-emerald-600 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  />
                )}
              </div>
              {isAdminLoginMode && (
                <p
                  data-testid="school-login-admin-mode-badge"
                  className="mt-1.5 text-[11px] font-semibold text-emerald-100 bg-emerald-500/25 border border-emerald-300/45 rounded-lg px-2.5 py-1 flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-emerald-200" />
                  <span>Mode Login Admin Sekolah terdeteksi (langsung menuju Dashboard Admin).</span>
                </p>
              )}
              {loginCredential.isInvalid && (
                <p
                  id="school-login-contact-error"
                  role="alert"
                  data-testid="school-login-email-error"
                  className="mt-1.5 text-[11px] font-semibold text-rose-100 bg-rose-500/30 border border-rose-300/50 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-200" />
                  <span>{loginCredential.message}</span>
                </p>
              )}
            </div>
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[11px] font-bold text-cyan-100">
                  Kata Sandi
                </label>
                {!isAdminLoginMode && (
                  <button
                    type="button"
                    onClick={() => openForgotPasswordModal(phoneOrEmail)}
                    data-testid="forgot-password-trigger"
                    className="text-[11px] font-bold text-cyan-200 hover:text-white underline cursor-pointer"
                  >
                    Lupa Kata Sandi?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showLoginPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMsg('');
                  }}
                  required
                  autoComplete="current-password"
                  placeholder="Masukkan kata sandi akun Anda"
                  data-testid="school-login-password-input"
                  className="w-full min-h-[44px] pl-10 pr-12 py-2.5 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-cyan-300"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={showLoginPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  aria-pressed={showLoginPassword}
                  title={showLoginPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  data-testid="school-login-password-toggle"
                  className={`absolute right-1 top-1/2 -translate-y-1/2 min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg transition cursor-pointer ${
                    showLoginPassword
                      ? 'text-[#0E7490] bg-cyan-50 hover:bg-cyan-100'
                      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
                  }`}
                >
                  {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={localLoading}
              data-testid="school-login-submit-button"
              className="w-full min-h-[48px] bg-white hover:bg-cyan-50 disabled:opacity-70 text-[#0B2D52] font-extrabold text-sm py-3 px-4 rounded-2xl shadow-md flex items-center justify-center gap-2.5 transition cursor-pointer"
            >
              {localLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#0E7490]" />
                  <span>Memproses Login…</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4 text-[#0E7490]" />
                  <span>Masuk Akun Sekolah</span>
                  <ArrowRight className="w-4 h-4 text-[#0E7490]" />
                </>
              )}
            </button>
          </form>
        ) : (
          <form onSubmit={handleGoogleRegistration} className="space-y-3">
            <div className="bg-amber-400/20 border border-amber-300/45 rounded-2xl p-3 text-[11px] text-amber-50 leading-relaxed space-y-1">
              <p className="font-extrabold text-amber-200">
                Khusus Pendaftar yang Tidak Memiliki Anak Bersekolah
              </p>
              <p>
                Pendaftaran baru hanya berlaku bagi <strong>Masyarakat Umum</strong> yang <strong>tidak memiliki anak</strong> di UPTD SPF SDN Unggulan Mongisidi 1. Bagi <strong>Orang Tua/Wali Murid, Siswa, Guru, dan Kepala Sekolah</strong>, akun &amp; kata sandi dibuat oleh <strong>Admin Sekolah</strong> — silakan masuk melalui tab <strong>Masuk Akun</strong>.
              </p>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-cyan-100 mb-1">
                Nama Lengkap (Opsional)
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={registerFullName}
                  onChange={(e) => setRegisterFullName(e.target.value)}
                  placeholder="Kosongkan untuk memakai nama profil Google"
                  data-testid="register-fullname-input"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-cyan-300"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-cyan-100 mb-1.5">
                Kategori Pendaftar (Non-Orang Tua Siswa)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {PUBLIC_REGISTER_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setRegisterCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition cursor-pointer ${
                      registerCategory === cat.id
                        ? 'bg-emerald-400 text-[#0B2D52] border-emerald-300'
                        : 'bg-white/10 text-cyan-100 border-white/25 hover:bg-white/20'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-start gap-2.5 bg-white/10 border border-white/20 rounded-xl p-2.5 text-[11px] text-cyan-50 cursor-pointer">
              <input
                type="checkbox"
                checked={noEnrolledChildConfirmed}
                onChange={(e) => {
                  setNoEnrolledChildConfirmed(e.target.checked);
                  setErrorMsg('');
                }}
                data-testid="register-non-parent-checkbox"
                className="mt-0.5 h-4 w-4 rounded border-white/40 text-emerald-400 focus:ring-emerald-300 shrink-0"
              />
              <span>
                Saya menyatakan <strong>tidak memiliki anak yang bersekolah</strong> di UPTD SPF SDN Unggulan Mongisidi 1 Makassar.
              </span>
            </label>
            <button
              type="submit"
              disabled={googleLoading || !noEnrolledChildConfirmed}
              data-testid="google-register-button"
              className="w-full min-h-[48px] bg-emerald-400 hover:bg-emerald-300 disabled:opacity-55 text-[#0B2D52] font-extrabold text-sm py-3 px-4 rounded-2xl shadow-md flex items-center justify-center gap-2.5 transition cursor-pointer"
            >
              {googleLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#0B2D52]" />
                  <span>Mendaftarkan akun Masyarakat Umum…</span>
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" />
                  <span>Daftar Masyarakat Umum dengan Google</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        )}

        {!firebaseReady && (
          <div className="bg-amber-400/20 border border-amber-300/40 rounded-2xl p-3 text-[11px] text-amber-100 flex items-start gap-2">
            <Sparkles className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
            <span>
              Untuk mengaktifkan Google Sign-In di mode web/browser, isi{' '}
              <code className="font-bold text-white">VITE_FIREBASE_API_KEY</code> pada file{' '}
              <code className="font-bold text-white">frontend/.env</code>. Anda tetap dapat masuk lewat{' '}
              <strong>Akun Sekolah Terdaftar</strong> di bawah.
            </span>
          </div>
        )}
      </div>

      {/* Feedback Alerts */}
      {errorMsg && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl p-3.5 text-xs font-medium flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusNotice && (
        <div
          role="status"
          className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-3.5 text-xs font-semibold flex items-start gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Registered Google Account Login (Secondary SSO option) */}
      {authTab === 'login' && (
        <div
          className="bg-white rounded-3xl p-4 border border-cyan-200 shadow-xs space-y-3"
          data-testid="google-registered-login-card"
        >
          <button
            type="button"
            onClick={() => setShowLocalForm((prev) => !prev)}
            className="w-full flex items-center justify-between text-left cursor-pointer"
          >
            <span className="text-xs font-extrabold text-[#0B2D52] inline-flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#0E7490]" />
              Masuk dengan Akun Google Terdaftar (SSO Firestore)
            </span>
            {showLocalForm ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {showLocalForm && (
            <form onSubmit={handleRegisteredGoogleLogin} className="space-y-3 pt-1">
              <p className="text-[11px] text-slate-600 leading-relaxed bg-cyan-50/70 border border-cyan-100 rounded-xl p-2.5">
                Jika akun Anda terhubung dengan Google (<code>@belajar.id</code> / <code>@gmail.com</code>), Anda juga dapat masuk langsung dengan verifikasi Google Sign-In.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Email Akun Google Terdaftar (Opsional)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="email"
                    value={registeredEmail}
                    onChange={(e) => {
                      setRegisteredEmail(e.target.value);
                      setErrorMsg('');
                    }}
                    autoComplete="email"
                    aria-invalid={googleEmailValidation.isInvalid}
                    aria-describedby={googleEmailValidation.isInvalid ? 'google-registered-email-error' : undefined}
                    placeholder="contoh: nama@belajar.id atau @gmail.com"
                    data-testid="registered-email-input"
                    className={`w-full min-h-[44px] pl-10 pr-10 py-2.5 rounded-xl border text-xs focus:outline-none focus:ring-2 ${
                      googleEmailValidation.isInvalid
                        ? 'border-rose-400 focus:ring-rose-300'
                        : googleEmailValidation.isValid
                          ? 'border-emerald-400 focus:ring-emerald-300'
                          : 'border-slate-300 focus:ring-[#0E7490]'
                    }`}
                  />
                  {googleEmailValidation.isInvalid && (
                    <AlertCircle
                      aria-hidden="true"
                      className="w-4 h-4 text-rose-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                  )}
                  {googleEmailValidation.isValid && (
                    <CheckCircle2
                      aria-hidden="true"
                      className="w-4 h-4 text-emerald-600 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                  )}
                </div>
                {googleEmailValidation.isInvalid && (
                  <p
                    id="google-registered-email-error"
                    role="alert"
                    data-testid="registered-email-error"
                    className="mt-1.5 text-[11px] font-semibold text-rose-700 flex items-center gap-1"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-600" />
                    <span>{googleEmailValidation.message}</span>
                  </p>
                )}
              </div>
              <button
                type="submit"
                disabled={googleLoading}
                data-testid="google-login-button"
                className="w-full min-h-[46px] bg-[#0B2D52] hover:bg-[#0F4C75] disabled:opacity-60 text-white font-extrabold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {googleLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi akun terdaftar &amp; peran Firestore…</span>
                  </>
                ) : (
                  <>
                    <span className="w-5 h-5 rounded-full bg-white text-[#0B2D52] text-[11px] font-black flex items-center justify-center">
                      G
                    </span>
                    <span>Masuk dengan Google Terdaftar</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Non-Parent Public Self-Registration Form with Real-Time Password Strength Validation */}
      {authTab === 'register' && (
        <div
          className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs space-y-3"
          data-testid="school-register-card"
        >
          <button
            type="button"
            onClick={() => setShowLocalRegisterForm((prev) => !prev)}
            className="w-full flex items-center justify-between text-left cursor-pointer"
          >
            <span className="text-xs font-extrabold text-slate-800 inline-flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#0E7490]" />
              Daftar Akun Masyarakat Umum (Email/HP &amp; Kata Sandi)
            </span>
            {showLocalRegisterForm ? (
              <ChevronUp className="w-4 h-4 text-slate-500" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500" />
            )}
          </button>

          {showLocalRegisterForm && (
            <form onSubmit={handleLegacySchoolRegister} className="space-y-3 pt-1">
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-[11px] text-amber-950 leading-relaxed">
                <strong>Peran Terkunci:</strong> {PUBLIC_SELF_REGISTER_ROLE.label}. Pendaftaran mandiri hanya untuk pengguna yang <strong>tidak memiliki anak bersekolah</strong> di sini.
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={registerFullName}
                  onChange={(e) => setRegisterFullName(e.target.value)}
                  required
                  placeholder="Nama lengkap Anda"
                  data-testid="school-register-fullname-input"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Email atau Nomor HP
                </label>
                <input
                  type="text"
                  value={regPhoneOrEmail}
                  onChange={(e) => setRegPhoneOrEmail(e.target.value)}
                  required
                  placeholder="contoh: warga@gmail.com atau 0812..."
                  data-testid="school-register-contact-input"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-[#0E7490]"
                />
              </div>

              <div className="space-y-2">
                <label className="block text-[11px] font-bold text-slate-700">
                  Buat Kata Sandi
                </label>
                <div className="relative">
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    value={regPassword}
                    onChange={(e) => {
                      setRegPassword(e.target.value);
                      setErrorMsg('');
                    }}
                    required
                    placeholder="Minimal 8 karakter, angka & simbol (!@#$)"
                    data-testid="school-register-password-input"
                    className={`w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-xl border text-xs focus:outline-none focus:ring-2 ${
                      regPassword && !regPasswordStrength.isValid
                        ? 'border-rose-400 focus:ring-rose-300'
                        : 'border-slate-300 focus:ring-[#0E7490]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword((prev) => !prev)}
                    aria-label={showRegPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    data-testid="school-register-password-toggle"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showRegPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <PasswordStrengthMeter password={regPassword} testIdPrefix="login-register-pw" />
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={noEnrolledChildConfirmed}
                  onChange={(e) => {
                    setNoEnrolledChildConfirmed(e.target.checked);
                    setErrorMsg('');
                  }}
                  data-testid="school-register-non-parent-checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0B2D52] focus:ring-[#0E7490] shrink-0"
                />
                <span>
                  Saya menyatakan <strong>tidak memiliki anak yang bersekolah</strong> di UPTD SPF SDN Unggulan Mongisidi 1 Makassar (Pendaftar Masyarakat Umum).
                </span>
              </label>

              <button
                type="submit"
                disabled={localLoading || !regPasswordStrength.isValid || !noEnrolledChildConfirmed}
                data-testid="school-register-submit-button"
                className="w-full min-h-[46px] bg-[#0B2D52] hover:bg-[#0F4C75] disabled:opacity-50 text-white font-extrabold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {localLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{localLoading ? 'Mendaftarkan Akun…' : 'Daftar Sebagai Masyarakat Umum'}</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* Role Routing Overview (Read-only explanation of Firestore RBAC) */}
      <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-extrabold text-[#0B2D52]">
              Pembedaan Hak Akses Otomatis (Firestore RBAC)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Peran ditentukan otomatis dari data koleksi <code>schoolStaffRoles</code> &amp; <code>users</code> setelah login Google.
            </p>
          </div>
          <Lock className="w-4 h-4 text-cyan-700 shrink-0" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {ROLE_CARDS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className="rounded-2xl p-3 border border-slate-200 bg-slate-50/70 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${item.badgeClass}`}>
                    <Icon className="w-3 h-3" /> {item.title}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">{item.desc}</p>
                <p className="text-[10px] font-bold text-[#0B2D52]">
                  Arah otomatis → {item.routeLabel}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {onCancel && (
        <div className="text-center">
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-bold text-slate-500 hover:text-[#0B2D52] py-2 px-4 cursor-pointer"
          >
            ← Kembali ke Beranda Publik
          </button>
        </div>
      )}

      <div className="text-center pt-1">
        <a
          href="/privacy-policy.html"
          target="_blank"
          rel="noopener noreferrer"
          data-testid="login-privacy-policy-link"
          className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-500 hover:text-[#0B2D52] underline underline-offset-2 py-1.5 px-3"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-cyan-700" />
          <span>Kebijakan Privasi &amp; Perlindungan Data (UU PDP)</span>
        </a>
      </div>

      {/* Forgot Password Modal (Firebase Auth Recovery Email) */}
      <ForgotPasswordModal
        open={resetModalOpen}
        initialEmail={resetPrefillEmail}
        onClose={() => setResetModalOpen(false)}
        onToast={onToast}
      />
    </div>
  );
}
