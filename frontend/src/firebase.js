import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  initializeFirestore,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  waitForPendingWrites,
} from 'firebase/firestore';
import { broadcastStatusUpdateNotification } from './utils/fcmMessaging';

export const PRIMARY_ADMIN_EMAIL = 'amhyer21091993@gmail.com';
export const DEFAULT_FIRESTORE_DATABASE_ID =
  'ai-studio-android-sipakain-41c1e805-5438-42c1-b845-fd33812e9422';

export const COMPLAINT_STATUSES = [
  'Diterima',
  'Diverifikasi Piket/TPPK',
  'Ditangani TPPK/Kepsek',
  'Selesai',
];

export const SCHOOL_ROLES = {
  admin_sekolah: {
    id: 'admin_sekolah',
    firestoreCode: 'admin',
    label: 'Admin Sekolah',
    shortLabel: 'Admin',
    isStaff: true,
    canManageStaff: true,
    route: '/dashboard-admin',
    hash: '#/dashboard-admin',
    tab: 'dashboard-staf',
    dashboardTitle: 'Dashboard Admin Sekolah & Pengaduan',
  },
  kepala_sekolah: {
    id: 'kepala_sekolah',
    firestoreCode: 'kepala_sekolah',
    label: 'Kepala Sekolah',
    shortLabel: 'Kepala Sekolah',
    isStaff: true,
    canManageStaff: false,
    route: '/dashboard-kepsek',
    hash: '#/dashboard-kepsek',
    tab: 'dashboard-staf',
    dashboardTitle: 'Dashboard Eksekutif Kepala Sekolah',
  },
  guru: {
    id: 'guru',
    firestoreCode: 'guru',
    label: 'Guru / Tim TPPK',
    shortLabel: 'Guru / TPPK',
    isStaff: true,
    canManageStaff: false,
    route: '/dashboard-guru',
    hash: '#/dashboard-guru',
    tab: 'dashboard-staf',
    dashboardTitle: 'Dashboard Tindak Lanjut Guru & Tim TPPK',
  },
  orang_tua_siswa: {
    id: 'orang_tua_siswa',
    firestoreCode: 'user',
    label: 'Siswa / Orang Tua',
    shortLabel: 'Pelapor',
    isStaff: false,
    canManageStaff: false,
    route: '/beranda-pelapor',
    hash: '#/beranda-pelapor',
    tab: 'beranda',
    dashboardTitle: 'Portal Pengaduan Siswa & Orang Tua',
  },
  masyarakat_umum: {
    id: 'masyarakat_umum',
    firestoreCode: 'user',
    label: 'Masyarakat Umum (Non-Orang Tua)',
    shortLabel: 'Masyarakat Umum',
    isStaff: false,
    canManageStaff: false,
    route: '/beranda-pelapor',
    hash: '#/beranda-pelapor',
    tab: 'beranda',
    dashboardTitle: 'Portal Pengaduan Masyarakat Umum',
  },
};

export function normalizeRoleFromFirestore(rawRole, email = '') {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (normalizedEmail === PRIMARY_ADMIN_EMAIL) {
    return 'admin_sekolah';
  }
  const code = String(rawRole || '').trim().toLowerCase();
  if (code === 'admin' || code === 'admin_sekolah') return 'admin_sekolah';
  if (!code && normalizedEmail === 'admin') return 'admin_sekolah';
  if (code === 'kepala_sekolah' || code === 'kepsek' || code === 'principal') {
    return 'kepala_sekolah';
  }
  if (code === 'guru' || code === 'tppk_piket' || code === 'guru_tppk' || code === 'teacher') {
    return 'guru';
  }
  if (code === 'masyarakat_umum' || code === 'publik' || code === 'public') {
    return 'masyarakat_umum';
  }
  return 'orang_tua_siswa';
}

export function getRoleMetadata(role) {
  const normalized = normalizeRoleFromFirestore(role);
  return SCHOOL_ROLES[normalized] || SCHOOL_ROLES.orang_tua_siswa;
}

export function getPostLoginRoute(role) {
  const meta = getRoleMetadata(role);
  return {
    role: meta.id,
    label: meta.label,
    isStaff: meta.isStaff,
    path: meta.route,
    hash: meta.hash,
    tab: meta.tab,
    dashboardTitle: meta.dashboardTitle,
  };
}

export function isStaffRole(role) {
  return getRoleMetadata(role).isStaff;
}

function getRuntimeFirebaseConfig() {
  const runtimeOverride =
    typeof window !== 'undefined' && window.__MONSA_FIREBASE_CONFIG__
      ? window.__MONSA_FIREBASE_CONFIG__
      : {};
  const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : {};

  return {
    apiKey: String(runtimeOverride.apiKey || env.VITE_FIREBASE_API_KEY || '').trim(),
    authDomain: String(
      runtimeOverride.authDomain ||
        env.VITE_FIREBASE_AUTH_DOMAIN ||
        'gen-lang-client-0533646007.firebaseapp.com'
    ).trim(),
    projectId: String(
      runtimeOverride.projectId || env.VITE_FIREBASE_PROJECT_ID || 'gen-lang-client-0533646007'
    ).trim(),
    storageBucket: String(
      runtimeOverride.storageBucket ||
        env.VITE_FIREBASE_STORAGE_BUCKET ||
        'gen-lang-client-0533646007.firebasestorage.app'
    ).trim(),
    messagingSenderId: String(
      runtimeOverride.messagingSenderId ||
        env.VITE_FIREBASE_MESSAGING_SENDER_ID ||
        '525062613993'
    ).trim(),
    appId: String(runtimeOverride.appId || env.VITE_FIREBASE_APP_ID || '').trim(),
    databaseId: String(
      runtimeOverride.databaseId ||
        env.VITE_FIREBASE_DATABASE_ID ||
        DEFAULT_FIRESTORE_DATABASE_ID
    ).trim(),
    recaptchaSiteKey: String(
      runtimeOverride.recaptchaSiteKey || env.VITE_RECAPTCHA_SITE_KEY || ''
    ).trim(),
    vapidKey: String(
      runtimeOverride.vapidKey || env.VITE_FIREBASE_VAPID_KEY || ''
    ).trim(),
  };
}

export function isFirebaseWebConfigured() {
  const cfg = getRuntimeFirebaseConfig();
  return Boolean(cfg.apiKey && cfg.projectId);
}

let cachedInstances = null;

export function getFirebaseServices() {
  if (cachedInstances) return cachedInstances;
  const cfg = getRuntimeFirebaseConfig();
  if (!cfg.apiKey || !cfg.projectId) {
    return null;
  }

  const app = getApps().length ? getApp() : initializeApp(cfg);
  const auth = getAuth(app);
  let db;
  try {
    db = initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      cfg.databaseId
    );
  } catch {
    try {
      db = initializeFirestore(
        app,
        { localCache: persistentLocalCache() },
        cfg.databaseId
      );
    } catch {
      db = getFirestore(app, cfg.databaseId);
    }
  }

  let appCheck = null;
  if (typeof window !== 'undefined' && cfg.recaptchaSiteKey) {
    try {
      appCheck = initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(cfg.recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      // Avoid duplicate App Check initialization across hot reloads
    }
  }

  cachedInstances = { app, auth, db, appCheck, config: cfg };
  return cachedInstances;
}

/**
 * Eagerly initializes Firebase Firestore with IndexedDB-backed offline persistence
 * at the web application entry point so complaints and staff updates cache locally
 * and sync automatically once connectivity returns.
 */
export function initializeFirestoreOfflinePersistence() {
  const services = getFirebaseServices();
  if (!services) {
    return { enabled: false, persistenceMode: 'unconfigured' };
  }
  return { enabled: true, persistenceMode: 'persistent_indexeddb' };
}

export async function ensureFirestoreUserProfile(firebaseUser, options = {}) {
  const services = getFirebaseServices();
  if (!services || !firebaseUser?.uid) return;

  const { db } = services;
  const userRef = doc(db, 'users', firebaseUser.uid);
  const preferredName = String(options?.preferredDisplayName || '').trim();
  const preferredRoleLabel = String(options?.preferredRoleLabel || '').trim();
  const safeName = (preferredName || firebaseUser.displayName || 'Pengguna MONSA').trim().slice(0, 100);
  const safeEmail = (firebaseUser.email || '').trim().slice(0, 150) || null;
  const safeRoleLabel = preferredRoleLabel ? preferredRoleLabel.slice(0, 60) : null;

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const payload = {
        userId: firebaseUser.uid,
        displayName: safeName,
        roleLabel: safeRoleLabel || 'Orang Tua / Wali',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (safeEmail) payload.email = safeEmail;
      await setDoc(userRef, payload);
    } else {
      const updatePayload = {
        displayName: safeName,
        updatedAt: serverTimestamp(),
      };
      if (safeEmail) updatePayload.email = safeEmail;
      if (safeRoleLabel) updatePayload.roleLabel = safeRoleLabel;
      await updateDoc(userRef, updatePayload);
    }
  } catch {
    // Non-fatal if offline or profile update temporarily blocked
  }
}

/**
 * Resolves the authenticated user's role strictly from Cloud Firestore:
 * 1. Primary admin email lock
 * 2. /schoolStaffRoles/{emailLower} (managed by Admin Sekolah)
 * 3. /users/{uid}.role fallback
 * 4. Default: orang_tua_siswa
 */
export async function resolveUserRoleFromFirestore(firebaseUser) {
  const emailLower = String(firebaseUser?.email || '').trim().toLowerCase();
  if (emailLower === PRIMARY_ADMIN_EMAIL) {
    return {
      role: 'admin_sekolah',
      unitLabel: 'Pengelola Utama Sekolah',
      source: 'primary_admin',
    };
  }

  const services = getFirebaseServices();
  if (!services || !firebaseUser?.uid) {
    return { role: 'orang_tua_siswa', unitLabel: '', source: 'default' };
  }

  const { db } = services;
  let staffRole = null;
  let unitLabel = '';
  let userDocRole = null;

  if (emailLower && emailLower.includes('@')) {
    try {
      const staffSnap = await getDoc(doc(db, 'schoolStaffRoles', emailLower));
      if (staffSnap.exists()) {
        const data = staffSnap.data();
        staffRole = normalizeRoleFromFirestore(data?.role, emailLower);
        unitLabel = String(data?.unitLabel || '').trim();
      }
    } catch {
      // Ignore permission errors when doc does not exist for regular users
    }
  }

  try {
    const userSnap = await getDoc(doc(db, 'users', firebaseUser.uid));
    if (userSnap.exists()) {
      const data = userSnap.data();
      if (data?.role) {
        userDocRole = normalizeRoleFromFirestore(data.role, emailLower);
      }
    }
  } catch {
    // Ignore read error
  }

  const resolvedRole =
    userDocRole === 'admin_sekolah' || staffRole === 'admin_sekolah'
      ? 'admin_sekolah'
      : staffRole || userDocRole || 'orang_tua_siswa';

  return {
    role: resolvedRole,
    unitLabel,
    source: staffRole ? 'schoolStaffRoles' : userDocRole ? 'users' : 'default',
  };
}

export function isGoogleAuthenticatedUser(user) {
  return Boolean(
    user &&
      (user.auth_provider === 'firebase_google' || user.auth_provider === 'android_google')
  );
}

export function isNativeAndroidPortal() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.__MONSA_NATIVE_USER__ ||
      window.MonsaAndroid ||
      (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform())
  );
}

export function buildAppUserFromNativeSession(nativeSession) {
  if (!nativeSession || (!nativeSession.uid && !nativeSession.email)) return null;
  const email = String(nativeSession.email || '').trim();
  const normalizedRole = normalizeRoleFromFirestore(nativeSession.roleCode || nativeSession.role, email);
  const meta = getRoleMetadata(normalizedRole);
  const authProvider =
    String(nativeSession.authProvider || '').trim() || 'android_google';
  const apiToken = String(nativeSession.apiToken || '').trim();
  return {
    id: nativeSession.uid || email,
    uid: nativeSession.uid || email,
    full_name: nativeSession.displayName || email || 'Pengguna MONSA',
    email,
    phone_or_email: email,
    photo_url: nativeSession.photoUrl || '',
    role: meta.id,
    role_label: nativeSession.roleLabel || meta.label,
    unit_label: '',
    verification_status: 'verified',
    auth_provider: authProvider,
    api_token: apiToken,
    role_source:
      authProvider === 'android_school_account'
        ? 'android_school_account'
        : 'android_native_firestore',
  };
}

export function buildAppUserFromFirebase(firebaseUser, roleInfo) {
  const meta = getRoleMetadata(roleInfo?.role);
  const email = firebaseUser.email || '';
  return {
    id: firebaseUser.uid,
    uid: firebaseUser.uid,
    full_name: firebaseUser.displayName || email || 'Pengguna MONSA',
    email,
    phone_or_email: email,
    photo_url: firebaseUser.photoURL || '',
    role: meta.id,
    role_label: meta.label,
    unit_label: roleInfo?.unitLabel || '',
    verification_status: 'verified',
    auth_provider: 'firebase_google',
    role_source: roleInfo?.source || 'firestore',
  };
}

export async function signInWithGoogleAndResolveRole(options = {}) {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error(
      'Konfigurasi Firebase Web (VITE_FIREBASE_API_KEY) belum diisi pada environment web. Gunakan Login Akun Sekolah di bawah atau lengkapi konfigurasi Firebase Web.'
    );
  }

  const expectedEmail = String(options?.expectedEmail || '').trim().toLowerCase();
  const { auth } = services;
  const provider = new GoogleAuthProvider();
  const customParams = { prompt: 'select_account' };
  if (expectedEmail) {
    customParams.login_hint = expectedEmail;
  }
  provider.setCustomParameters(customParams);

  let credential;
  try {
    credential = await signInWithPopup(auth, provider);
  } catch (err) {
    if (err?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }

  const firebaseUser = credential.user;
  const signedInEmail = String(firebaseUser?.email || '').trim().toLowerCase();
  if (expectedEmail && signedInEmail && signedInEmail !== expectedEmail) {
    await signOut(auth).catch(() => {});
    throw new Error(
      `Akun Google yang dipilih (${signedInEmail}) berbeda dengan email terdaftar (${expectedEmail}). Silakan pilih akun ${expectedEmail}.`
    );
  }

  await ensureFirestoreUserProfile(firebaseUser, {
    preferredDisplayName: options?.preferredDisplayName,
    preferredRoleLabel: options?.preferredRoleLabel,
  });
  const roleInfo = await resolveUserRoleFromFirestore(firebaseUser);
  const appUser = buildAppUserFromFirebase(firebaseUser, roleInfo);
  if (options?.preferredDisplayName && String(options.preferredDisplayName).trim()) {
    appUser.full_name = String(options.preferredDisplayName).trim().slice(0, 100);
  }
  const route = getPostLoginRoute(roleInfo.role);

  return { user: appUser, role: roleInfo.role, route };
}

export const GENERIC_PASSWORD_RESET_MESSAGE =
  'Jika email tersebut terdaftar di Firebase Auth, tautan pemulihan kata sandi yang aman telah dikirim. Periksa kotak masuk atau folder spam Anda.';

export function normalizeRecoveryEmail(rawEmail) {
  const normalized = String(rawEmail || '').trim().toLowerCase();
  if (normalized.length < 5 || normalized.length > 150) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ? normalized : null;
}

export async function sendPasswordResetEmailForAccount(rawEmail) {
  const validEmail = normalizeRecoveryEmail(rawEmail);
  if (!validEmail) {
    throw new Error(
      'Masukkan alamat email terdaftar yang valid (contoh: nama@belajar.id atau nama@gmail.com).'
    );
  }

  const services = getFirebaseServices();
  if (!services) {
    throw new Error(
      'Konfigurasi Firebase Web (VITE_FIREBASE_API_KEY) belum diisi pada environment web sehingga email pemulihan Firebase Auth belum dapat dikirim.'
    );
  }

  const { auth } = services;
  auth.languageCode = 'id';
  try {
    await sendPasswordResetEmail(auth, validEmail);
    return { ok: true, message: GENERIC_PASSWORD_RESET_MESSAGE };
  } catch (err) {
    const code = err?.code || '';
    if (code === 'auth/user-not-found') {
      // Anti-enumeration: return identical generic confirmation message
      return { ok: true, message: GENERIC_PASSWORD_RESET_MESSAGE };
    }
    if (code === 'auth/invalid-email') {
      throw new Error('Format alamat email tidak valid. Periksa kembali penulisan email Anda.', {
        cause: err,
      });
    }
    if (code === 'auth/too-many-requests') {
      throw new Error('Terlalu banyak permintaan pemulihan kata sandi. Tunggu beberapa menit lalu coba lagi.', {
        cause: err,
      });
    }
    if (code === 'auth/network-request-failed') {
      throw new Error('Koneksi internet tidak tersedia. Periksa jaringan Anda lalu coba lagi.', {
        cause: err,
      });
    }
    throw new Error('Tidak dapat mengirim email pemulihan saat ini. Silakan coba lagi beberapa saat.', {
      cause: err,
    });
  }
}

export function observeFirebaseSession(onSessionChange) {
  const services = getFirebaseServices();
  if (!services) return () => {};

  const { auth } = services;
  return onAuthStateChanged(auth, async (firebaseUser) => {
    if (!firebaseUser) {
      onSessionChange(null);
      return;
    }
    try {
      await ensureFirestoreUserProfile(firebaseUser);
      const roleInfo = await resolveUserRoleFromFirestore(firebaseUser);
      const appUser = buildAppUserFromFirebase(firebaseUser, roleInfo);
      const route = getPostLoginRoute(roleInfo.role);
      onSessionChange({ user: appUser, role: roleInfo.role, route });
    } catch {
      const appUser = buildAppUserFromFirebase(firebaseUser, { role: 'orang_tua_siswa' });
      onSessionChange({
        user: appUser,
        role: 'orang_tua_siswa',
        route: getPostLoginRoute('orang_tua_siswa'),
      });
    }
  });
}

export async function signOutFirebaseSession() {
  const services = getFirebaseServices();
  if (!services) return;
  await signOut(services.auth);
}

function timestampToIso(ts) {
  if (!ts) return null;
  if (typeof ts.toDate === 'function') {
    return ts.toDate().toISOString();
  }
  if (ts instanceof Date) return ts.toISOString();
  if (typeof ts === 'string') return ts;
  return null;
}

const ALLOWED_FIRESTORE_URGENCIES = ['Biasa', 'Penting', 'Darurat Anak'];

export function resolveFirestoreHandlingUnit({
  category = '',
  urgency = 'Biasa',
  priorityRentan = false,
} = {}) {
  const lower = String(category || '').toLowerCase();
  if (urgency === 'Darurat Anak' || lower.includes('perundungan') || lower.includes('tppk')) {
    return 'Tim TPPK & Kepala Sekolah';
  }
  if (priorityRentan || lower.includes('inklusi')) {
    return 'Tim Inklusi LAKSA+ & Guru Piket';
  }
  if (lower.includes('pungutan') || lower.includes('seragam')) {
    return 'Kepala Sekolah & Komite Sekolah';
  }
  if (lower.includes('fasilitas') || lower.includes('toilet') || lower.includes('kantin')) {
    return 'Tim Sarpras & K3 Sekolah';
  }
  return 'Tim Pengaduan & Tata Usaha';
}

/**
 * Builds a Firestore complaint document payload that strictly satisfies
 * /users/{userId}/complaints/{complaintId} create rules in firestore.rules.
 */
export function buildFirestoreComplaintPayload({
  userId,
  docId,
  payload = {},
  reporterDisplayName = '',
  timestampSentinel = serverTimestamp(),
}) {
  const cleanUserId = String(userId || '').trim();
  if (!cleanUserId) {
    throw new Error('Pengguna harus masuk dengan akun Google terlebih dahulu.');
  }

  const rawDocId = String(docId || '').trim() || Math.random().toString(36).slice(2, 10);
  const ticketSuffix = rawDocId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 5).toUpperCase() || 'MONSA';
  const ticketCode = `ADU-MONSA-${ticketSuffix}`.slice(0, 40);

  const cleanCategory =
    String(payload.category || 'Pengaduan Sekolah').trim().slice(0, 100) || 'Pengaduan Sekolah';

  const rawUrgency = String(payload.urgency || 'Biasa').trim();
  const cleanUrgency = ALLOWED_FIRESTORE_URGENCIES.includes(rawUrgency)
    ? rawUrgency
    : rawUrgency.toLowerCase().includes('darurat')
      ? 'Darurat Anak'
      : 'Biasa';

  let rawLocation = String(payload.location_detail || payload.locationDetail || '').trim();
  const facilityCode = String(payload.facility_code || '').trim();
  const facilityName = String(payload.facility_name || '').trim();
  if (!rawLocation && facilityName) {
    rawLocation = facilityName;
  }
  if (facilityCode && !rawLocation.toUpperCase().includes(facilityCode.toUpperCase())) {
    rawLocation = rawLocation
      ? `${rawLocation} [QR: ${facilityCode}]`
      : `Fasilitas Sekolah [QR: ${facilityCode}]`;
  }
  const cleanLocation = (rawLocation || 'Lingkungan Sekolah').trim().slice(0, 160);

  const cleanDescription = String(payload.description || '').trim().slice(0, 2000);
  if (cleanDescription.length < 5) {
    throw new Error('Uraian pengaduan minimal 5 karakter agar dapat disimpan ke antrean Firestore.');
  }

  const anonymousReport = Boolean(
    payload.is_anonymous !== undefined ? payload.is_anonymous : payload.anonymousReport
  );
  const priorityRentan = Boolean(
    payload.needs_priority_assistance ||
      payload.priorityRentan ||
      (payload.vulnerable_group && payload.vulnerable_group !== 'Umum (Bukan Kelompok Rentan)') ||
      payload.disability_type
  );

  const routedTo = resolveFirestoreHandlingUnit({
    category: cleanCategory,
    urgency: cleanUrgency,
    priorityRentan,
  }).slice(0, 100);

  const firestoreData = {
    userId: cleanUserId,
    ticketCode,
    category: cleanCategory,
    urgency: cleanUrgency,
    locationDetail: cleanLocation,
    description: cleanDescription,
    status: 'Diterima',
    anonymousReport,
    priorityRentan,
    routedTo,
    createdAt: timestampSentinel,
    updatedAt: timestampSentinel,
  };

  if (!anonymousReport) {
    const cleanReporterName = String(
      payload.reporter_name || payload.reporterName || reporterDisplayName || ''
    )
      .trim()
      .slice(0, 100);
    if (cleanReporterName) {
      firestoreData.reporterName = cleanReporterName;
    }
  }

  const cleanStudentInfo = String(payload.student_info || payload.studentInfo || '')
    .trim()
    .slice(0, 100);
  if (cleanStudentInfo) {
    firestoreData.studentInfo = cleanStudentInfo;
  }

  if (priorityRentan) {
    const cleanVulnerable = String(payload.vulnerable_group || payload.vulnerableGroup || '')
      .trim()
      .slice(0, 120);
    if (cleanVulnerable) {
      firestoreData.vulnerableGroup = cleanVulnerable;
    }
    const cleanDisability = String(payload.disability_type || payload.disabilityType || '')
      .trim()
      .slice(0, 80);
    if (cleanDisability) {
      firestoreData.disabilityType = cleanDisability;
    }
    const cleanSpecialNote = String(payload.special_need_note || payload.specialNeedNote || '')
      .trim()
      .slice(0, 300);
    if (cleanSpecialNote) {
      firestoreData.specialNeedNote = cleanSpecialNote;
    }
  }

  return {
    ticketCode,
    routedTo,
    firestoreData,
  };
}

/**
 * Submits a complaint directly into Cloud Firestore's persistent local cache.
 * When offline, Firestore persists the write locally in IndexedDB immediately
 * and queues automatic synchronization when connectivity is restored.
 */
export async function submitComplaintToFirestore({
  userId,
  payload,
  reporterDisplayName = '',
  ackTimeoutMs = 2500,
  servicesOverride = null,
}) {
  const services = servicesOverride || getFirebaseServices();
  if (!services?.db) {
    throw new Error('Layanan Cloud Firestore belum terkonfigurasi.');
  }

  const { db } = services;
  const colRef = collection(db, 'users', userId, 'complaints');
  const docRef = doc(colRef);
  const { ticketCode, routedTo, firestoreData } = buildFirestoreComplaintPayload({
    userId,
    docId: docRef.id,
    payload,
    reporterDisplayName,
  });

  const nowIso = new Date().toISOString();
  const buildLocalPreview = (hasPendingWrites) => ({
    id: docRef.id,
    userId,
    ticket_code: ticketCode,
    category: firestoreData.category,
    urgency: firestoreData.urgency,
    location_detail: firestoreData.locationDetail,
    student_info: firestoreData.studentInfo || '',
    description: firestoreData.description,
    status: 'Diterima',
    anonymous_report: firestoreData.anonymousReport,
    reporter_name: firestoreData.anonymousReport
      ? 'Anonim (Dilindungi UU PDP)'
      : firestoreData.reporterName || 'Orang Tua / Warga Sekolah',
    reporter_display_name: firestoreData.anonymousReport
      ? 'Anonim (Dilindungi UU PDP)'
      : firestoreData.reporterName || 'Orang Tua / Warga Sekolah',
    priority_rentan: firestoreData.priorityRentan,
    needs_priority_assistance: firestoreData.priorityRentan,
    vulnerable_group: firestoreData.vulnerableGroup || '',
    disability_type: firestoreData.disabilityType || '',
    special_need_note: firestoreData.specialNeedNote || '',
    routed_to: routedTo,
    staff_response: '',
    staff_note: '',
    created_at: nowIso,
    updated_at: nowIso,
    has_pending_writes: hasPendingWrites,
    from_cache: hasPendingWrites,
    source: 'firestore',
  });

  const writePromise = setDoc(docRef, firestoreData);
  const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

  if (isOfflineNow) {
    // Firestore SDK writes synchronously to local persistent cache before awaiting server ACK.
    // Attach a rejection handler so background sync errors never become unhandled rejections.
    writePromise.catch(() => {});
    return {
      item: buildLocalPreview(true),
      queuedOffline: true,
      persistenceEngine: 'firestore_persistent_cache',
    };
  }

  let timeoutId = null;
  try {
    const ackedByServer = await Promise.race([
      writePromise.then(() => true),
      new Promise((resolve) => {
        timeoutId = setTimeout(() => resolve(false), ackTimeoutMs);
      }),
    ]);

    if (!ackedByServer) {
      writePromise.catch(() => {});
    }

    return {
      item: buildLocalPreview(!ackedByServer),
      queuedOffline: !ackedByServer,
      persistenceEngine: 'firestore_persistent_cache',
    };
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function waitForFirestorePendingWrites(servicesOverride = null) {
  const services = servicesOverride || getFirebaseServices();
  if (!services?.db) return false;
  await waitForPendingWrites(services.db);
  return true;
}

function normalizeFirestoreComplaint(docSnap) {
  const data = docSnap.data() || {};
  const parentUserId = docSnap.ref?.parent?.parent?.id || data.userId || '';
  const reporterLabel = data.anonymousReport
    ? 'Anonim (Dilindungi UU PDP)'
    : data.reporterName || 'Orang Tua / Warga Sekolah';
  return {
    id: docSnap.id,
    userId: data.userId || parentUserId,
    ticket_code: data.ticketCode || `ADU-${docSnap.id.slice(0, 5).toUpperCase()}`,
    category: data.category || 'Pengaduan Sekolah',
    urgency: data.urgency || 'Biasa',
    location_detail: data.locationDetail || '-',
    student_info: data.studentInfo || '',
    description: data.description || '',
    status: data.status || 'Diterima',
    anonymous_report: Boolean(data.anonymousReport),
    reporter_name: reporterLabel,
    reporter_display_name: reporterLabel,
    priority_rentan: Boolean(data.priorityRentan),
    needs_priority_assistance: Boolean(data.priorityRentan),
    vulnerable_group: data.vulnerableGroup || '',
    disability_type: data.disabilityType || '',
    special_need_note: data.specialNeedNote || '',
    routed_to: data.routedTo || 'Tim Pengaduan Sekolah',
    staff_response: data.staffResponse || '',
    staff_note: data.staffResponse || '',
    responded_by_name: data.respondedByName || '',
    responded_by_role: data.respondedByRole || '',
    responded_at: timestampToIso(data.respondedAt),
    created_at: timestampToIso(data.createdAt) || new Date().toISOString(),
    updated_at: timestampToIso(data.updatedAt) || timestampToIso(data.createdAt) || new Date().toISOString(),
    has_pending_writes: Boolean(docSnap.metadata?.hasPendingWrites),
    from_cache: Boolean(docSnap.metadata?.fromCache),
    source: 'firestore',
  };
}

export function subscribeUserComplaintsFirestore(userId, onData, onError, servicesOverride = null) {
  const services = servicesOverride || getFirebaseServices();
  if (!services?.db || !userId) {
    return () => {};
  }

  const { db } = services;
  const q = collection(db, 'users', userId, 'complaints');
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items = snapshot.docs
        .map(normalizeFirestoreComplaint)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      onData(items, {
        fromCache: Boolean(snapshot.metadata?.fromCache),
        hasPendingWrites: Boolean(snapshot.metadata?.hasPendingWrites),
      });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeAllSchoolComplaintsFirestore(onData, onError, servicesOverride = null) {
  const services = servicesOverride || getFirebaseServices();
  if (!services?.db) {
    return () => {};
  }

  const { db } = services;
  const q = collectionGroup(db, 'complaints');
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items = snapshot.docs
        .map(normalizeFirestoreComplaint)
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      onData(items, {
        fromCache: Boolean(snapshot.metadata?.fromCache),
        hasPendingWrites: Boolean(snapshot.metadata?.hasPendingWrites),
      });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function submitStaffFollowUpFirestore({
  ownerUserId,
  complaintId,
  newStatus,
  staffResponse,
  responderName,
  responderRole,
  ticketCode,
  category,
  previousStatus,
}) {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Layanan Cloud Firestore belum terkonfigurasi.');
  }
  if (!ownerUserId || !complaintId) {
    throw new Error('Identitas dokumen pengaduan tidak lengkap.');
  }
  if (!COMPLAINT_STATUSES.includes(newStatus)) {
    throw new Error('Status penanganan tidak valid.');
  }

  const { db } = services;
  const cleanReply = String(staffResponse || '').trim().slice(0, 2000);
  const cleanResponderName = String(responderName || 'Petugas Sekolah').trim().slice(0, 100);
  const cleanResponderRole = String(responderRole || 'Guru / Tim TPPK').trim().slice(0, 60);

  const complaintRef = doc(db, 'users', ownerUserId, 'complaints', complaintId);
  const updatePayload = {
    status: newStatus,
    updatedAt: serverTimestamp(),
  };

  if (cleanReply) {
    updatePayload.staffResponse = cleanReply;
    updatePayload.respondedByName = cleanResponderName;
    updatePayload.respondedByRole = cleanResponderRole;
    updatePayload.respondedAt = serverTimestamp();
  }

  await updateDoc(complaintRef, updatePayload);

  // Push real-time status & reply notification to reporter's inbox
  try {
    const notifTitle = cleanReply
      ? `Balasan ${cleanResponderRole} · ${ticketCode || 'MONSA'}`.slice(0, 120)
      : `Status Diperbarui · ${ticketCode || 'MONSA'}`.slice(0, 120);
    const notifMsg = cleanReply
      ? `[${newStatus}] ${cleanReply}`.slice(0, 400)
      : `Status laporan ${ticketCode || ''} berubah dari ${previousStatus || 'Diterima'} menjadi ${newStatus}.`.slice(0, 400);

    await addDoc(collection(db, 'users', ownerUserId, 'notifications'), {
      userId: ownerUserId,
      complaintId,
      ticketCode: String(ticketCode || 'ADU-MONSA').slice(0, 40),
      category: String(category || 'Pengaduan Sekolah').slice(0, 100),
      previousStatus: String(previousStatus || 'Diterima').slice(0, 60),
      newStatus,
      title: notifTitle,
      message: notifMsg,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Complaint update already succeeded; notification delivery is best-effort
  }

  // Broadcast real-time FCM status payload for foreground/multi-tab web listeners
  broadcastStatusUpdateNotification({
    complaintId,
    ticketCode: String(ticketCode || 'ADU-MONSA'),
    category: String(category || 'Pengaduan Sekolah'),
    previousStatus: String(previousStatus || 'Diterima'),
    newStatus,
    responderRole: cleanResponderRole,
    staffResponse: cleanReply,
    targetUserId: ownerUserId,
  });
}

export async function saveUserFcmTokenFirestore({
  userId,
  fcmToken,
  deviceId,
  platform = 'web',
  deviceLabel = '',
  notificationsEnabled = true,
}) {
  const services = getFirebaseServices();
  if (!services || !userId || !fcmToken || !deviceId) return;

  const { db } = services;
  const cleanToken = String(fcmToken).trim().slice(0, 512);
  if (cleanToken.length < 20) return;

  const payload = {
    userId: String(userId).trim(),
    fcmToken: cleanToken,
    platform: platform === 'android' ? 'android' : 'web',
    notificationsEnabled: Boolean(notificationsEnabled),
    updatedAt: serverTimestamp(),
  };
  const cleanDeviceLabel = String(deviceLabel || '').trim().slice(0, 120);
  if (cleanDeviceLabel) {
    payload.deviceLabel = cleanDeviceLabel;
  }

  await setDoc(doc(db, 'users', userId, 'fcmTokens', deviceId), payload, { merge: true });
}

export async function deleteUserFcmTokenFirestore(userId, deviceId) {
  const services = getFirebaseServices();
  if (!services || !userId || !deviceId) return;
  try {
    await deleteDoc(doc(services.db, 'users', userId, 'fcmTokens', deviceId));
  } catch {
    // Best-effort token cleanup
  }
}

export function subscribeUserStatusNotificationsFirestore(userId, onData, onError) {
  const services = getFirebaseServices();
  if (!services || !userId) {
    return () => {};
  }

  const { db } = services;
  const notifQuery = query(
    collection(db, 'users', userId, 'notifications'),
    orderBy('createdAt', 'desc'),
    limit(25)
  );

  return onSnapshot(
    notifQuery,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) => {
        const data = docSnap.data() || {};
        return {
          id: docSnap.id,
          userId: data.userId || userId,
          complaintId: data.complaintId || '',
          ticketCode: data.ticketCode || '',
          category: data.category || 'Pengaduan Sekolah',
          previousStatus: data.previousStatus || '',
          newStatus: data.newStatus || '',
          title: data.title || `Status Diperbarui · ${data.ticketCode || 'MONSA'}`,
          message: data.message || '',
          read: Boolean(data.read),
          created_at: timestampToIso(data.createdAt) || new Date().toISOString(),
          read_at: timestampToIso(data.readAt),
          source: 'firestore',
        };
      });
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function markUserNotificationsReadFirestore(userId, notificationIds = []) {
  const services = getFirebaseServices();
  if (!services || !userId || !notificationIds.length) return;
  const { db } = services;
  await Promise.allSettled(
    notificationIds.map((notifId) =>
      updateDoc(doc(db, 'users', userId, 'notifications', notifId), {
        read: true,
        readAt: serverTimestamp(),
      })
    )
  );
}
