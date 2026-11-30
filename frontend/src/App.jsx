import { useEffect, useRef, useState } from 'react';
import {
  Home,
  FilePlus2,
  ClipboardList,
  UserCircle2,
  Bot,
  WifiOff,
  Phone,
  MapPin,
  Mail,
  ExternalLink,
  Accessibility,
  BarChart3,
  Star,
  Layers,
  ChevronDown,
  ChevronUp,
  UserCheck,
  Bell,
  Quote,
  Pencil,
  MessageCircle,
  X,
  Info,
  RefreshCw,
  Contrast,
  Languages,
  AlertTriangle,
  BookOpen,
  HelpCircle,
  LogIn,
  ShieldCheck,
  Database,
  FileDown,
  Printer,
  QrCode,
} from 'lucide-react';
import {
  apiFetch,
  getToken,
  isLocalDataMode,
  loadBootstrapCache,
  saveBootstrapCache,
  setToken,
} from './api';
import {
  buildAppUserFromNativeSession,
  deleteUserFcmTokenFirestore,
  getPostLoginRoute,
  getRoleMetadata,
  isGoogleAuthenticatedUser,
  isNativeAndroidPortal,
  isStaffRole,
  markUserNotificationsReadFirestore,
  normalizeRoleFromFirestore,
  observeFirebaseSession,
  saveUserFcmTokenFirestore,
  signOutFirebaseSession,
  subscribeAllSchoolComplaintsFirestore,
  subscribeUserComplaintsFirestore,
  subscribeUserStatusNotificationsFirestore,
  waitForFirestorePendingWrites,
} from './firebase';
import { CLIENT_APP_INFO, RENTAN_ETHICS_7, RENTAN_FACILITIES, SP4N_LAPOR_URL } from './constants';
import Login from './components/Login';
import DashboardGuru from './components/DashboardGuru';
import ComplaintFormTab from './components/ComplaintFormTab';
import ComplaintTrackTab from './components/ComplaintTrackTab';
import AccountSchoolTab from './components/AccountSchoolTab';
import StaffResultsTab from './components/StaffResultsTab';
import ServiceStandardsCard from './components/ServiceStandardsCard';
import PublicFkpBoard from './components/PublicFkpBoard';
import SchoolActivityGallery from './components/SchoolActivityGallery';
import SchoolLocationMapCard from './components/SchoolLocationMapCard';
import ComplaintStatsCharts from './components/ComplaintStatsCharts';
import { RealtimeStatusNotificationToast } from './components/FcmStatusCard';
import HelpGuidePage from './components/HelpGuidePage';
import AppSpecsModal from './components/AppSpecsModal';
import ChatbotDrawer from './components/ChatbotDrawer';
import FacilityQrScannerModal from './components/FacilityQrScannerModal';
import {
  HeaderConnectivityIndicator,
  PersistentOfflineHeaderBar,
} from './components/HeaderConnectivityIndicator';
import { ToastBanner } from './components/ConfirmModal';
import { deriveConnectivityStatus } from './utils/firestoreConnectivity';
import { parseFacilityQrPayload } from './utils/facilityQr';
import {
  buildStatusUpdateNotificationPayload,
  cleanupFcmOnSignOut,
  displayBrowserStatusNotification,
  getNotificationPermissionState,
  initializeFrontendFcm,
  parseIncomingFcmPayload,
  subscribeForegroundFcmMessages,
} from './utils/fcmMessaging';
import {
  downloadComplaintStatusSummaryPdf,
  printComplaintStatusSummaryPdf,
} from './utils/complaintStatusSummaryPdf';
import { tLabel } from './utils/i18n';
import {
  clearOfflineUserData,
  formatOfflineCacheTime,
  loadOfflineComplaints,
  loadOfflineNotifications,
  loadOfflineUserSession,
  saveOfflineComplaints,
  saveOfflineNotifications,
  saveOfflineUserSession,
} from './utils/offlineStorage';
import {
  ADMIN_SESSION_TIMEOUT_MS,
  ADMIN_SESSION_TIMEOUT_NOTICE,
  ADMIN_SESSION_WARNING_MS,
  computeSessionRemainingMs,
  formatRemainingCountdown,
  isAdminDashboardSession,
} from './utils/adminSessionTimeout';
import {
  deletePendingComplaint,
  listPendingComplaints,
  migrateLegacyLocalStorageQueue,
  syncPendingComplaintsFromIndexedDb,
} from './utils/indexedDbComplaints';
import logoMonsa from './assets/logo-monsa.png';

export default function App() {
  const [activeTab, setActiveTab] = useState(() => {
    const nativeUser =
      typeof window !== 'undefined'
        ? buildAppUserFromNativeSession(window.__MONSA_NATIVE_USER__)
        : null;
    if (nativeUser && isStaffRole(nativeUser.role)) {
      return getPostLoginRoute(nativeUser.role).tab;
    }
    return 'beranda';
  });
  const [school, setSchool] = useState(null);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [stats, setStats] = useState({ total: 0, processing: 0, done: 0, tenants_count: 1 });
  const [publicRecap, setPublicRecap] = useState(null);
  const [user, setUser] = useState(() => {
    const nativeUser =
      typeof window !== 'undefined'
        ? buildAppUserFromNativeSession(window.__MONSA_NATIVE_USER__)
        : null;
    if (nativeUser) {
      if (nativeUser.api_token) {
        setToken(nativeUser.api_token);
      }
      return nativeUser;
    }
    return loadOfflineUserSession()?.user || null;
  });
  const [complaints, setComplaints] = useState(() => {
    const nativeUser =
      typeof window !== 'undefined'
        ? buildAppUserFromNativeSession(window.__MONSA_NATIVE_USER__)
        : null;
    const cachedUser = nativeUser || loadOfflineUserSession()?.user;
    return cachedUser ? loadOfflineComplaints(cachedUser.id || cachedUser.email || 'user').items : [];
  });
  const [unreadNotifCount, setUnreadNotifCount] = useState(() => loadOfflineNotifications().unreadCount);
  const [offlineHistoryCachedAt, setOfflineHistoryCachedAt] = useState(() => {
    const nativeUser =
      typeof window !== 'undefined'
        ? buildAppUserFromNativeSession(window.__MONSA_NATIVE_USER__)
        : null;
    const cachedUser = nativeUser || loadOfflineUserSession()?.user;
    return cachedUser ? loadOfflineComplaints(cachedUser.id || cachedUser.email || 'user').cachedAt : '';
  });
  const [chatOpen, setChatOpen] = useState(false);
  const [showRentanDetail, setShowRentanDetail] = useState(false);
  const [trackPresetFilter, setTrackPresetFilter] = useState('Semua');
  const [trackSubTab, setTrackSubTab] = useState('');
  const [formPresetCategory, setFormPresetCategory] = useState('');
  const [formPresetRentan, setFormPresetRentan] = useState(false);
  const [formPresetFacility, setFormPresetFacility] = useState(null);
  const [homeQrScannerOpen, setHomeQrScannerOpen] = useState(false);
  const [zoomPrincipalPhoto, setZoomPrincipalPhoto] = useState(false);
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [pendingOfflineItems, setPendingOfflineItems] = useState([]);
  const [isSyncingOffline, setIsSyncingOffline] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');
  const offlineCount = pendingOfflineItems.length;
  const [toast, setToast] = useState(null);
  const [serverAppInfo, setServerAppInfo] = useState(null);
  const [specsOpen, setSpecsOpen] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState('');
  const [swWaiting, setSwWaiting] = useState(false);
  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);
  const [a11yLarge, setA11yLarge] = useState(() => {
    try {
      return localStorage.getItem('monsa_a11y_large') === '1';
    } catch {
      return false;
    }
  });
  const [highContrast, setHighContrast] = useState(() => {
    try {
      return localStorage.getItem('monsa_high_contrast') === '1';
    } catch {
      return false;
    }
  });
  const [a11yPanelOpen, setA11yPanelOpen] = useState(false);
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('monsa_lang') === 'mks' ? 'mks' : 'id';
    } catch {
      return 'id';
    }
  });
  const [presetGuestLink, setPresetGuestLink] = useState(null);
  const [firestoreComplaints, setFirestoreComplaints] = useState(
    () => loadOfflineComplaints('firestore_school').items
  );
  const [firestoreUserComplaints, setFirestoreUserComplaints] = useState([]);
  const [firestoreSyncMeta, setFirestoreSyncMeta] = useState({
    fromCache: false,
    loaded: false,
  });
  const [firestoreLoading, setFirestoreLoading] = useState(false);
  const [schoolComplaintsLoading, setSchoolComplaintsLoading] = useState(false);
  const prevFirestorePendingCountRef = useRef(0);
  const [showLegacyAccountSetup, setShowLegacyAccountSetup] = useState(false);
  const [sessionTimeoutNotice, setSessionTimeoutNotice] = useState('');
  const [adminWarningRemainingMs, setAdminWarningRemainingMs] = useState(null);
  const [fcmState, setFcmState] = useState(() => ({
    status: getNotificationPermissionState() === 'denied' ? 'permission_denied' : 'idle',
    permission: getNotificationPermissionState(),
    token: '',
    vapidConfigured: false,
    message:
      'Aktifkan notifikasi FCM agar pembaruan status pengaduan dari admin langsung muncul secara real-time.',
  }));
  const [enablingFcm, setEnablingFcm] = useState(false);
  const [liveFcmNotification, setLiveFcmNotification] = useState(null);
  const [firestoreNotifLogs, setFirestoreNotifLogs] = useState([]);
  const seenFirestoreNotifIdsRef = useRef(new Set());
  const firestoreNotifBootstrappedRef = useRef(false);
  const swRegRef = useRef(null);
  const userRef = useRef(null);
  const adminLastActivityRef = useRef(Date.now());
  const adminTimeoutHandlerRef = useRef(null);
  userRef.current = user;
  const resolvedRole = normalizeRoleFromFirestore(
    user?.role || user?.normalized_role,
    user?.email || user?.phone_or_email
  );
  const roleMeta = getRoleMetadata(resolvedRole);
  const isGoogleUser = isGoogleAuthenticatedUser(user);
  const isNativeShell = isNativeAndroidPortal();
  const isDemoDisabled = Boolean(typeof window !== 'undefined' && window.__MONSA_ENV__?.disableDemo);
  const isStaff = Boolean(
    user &&
    isStaffRole(resolvedRole) &&
    (user.verification_status !== 'pending' && user.verification_status !== 'rejected' || isGoogleUser)
  );
  const isAdminSession = isAdminDashboardSession(user, resolvedRole);
  const isFirebaseStaff = Boolean(isStaff && user?.auth_provider === 'firebase_google');
  const isFirebaseUser = Boolean(user?.uid && user?.auth_provider === 'firebase_google');
  const activeFirestoreList = isFirebaseStaff ? firestoreComplaints : firestoreUserComplaints;
  const firestorePendingWrites = activeFirestoreList.filter((item) => item?.has_pending_writes);
  const totalQueuedOfflineCount = offlineCount + firestorePendingWrites.length;
  const headerConnectivityStatus = deriveConnectivityStatus({
    isOnline,
    firestoreFromCache: firestoreSyncMeta.fromCache,
    firestoreSnapshotLoaded: firestoreSyncMeta.loaded && isFirebaseUser,
    firestorePendingCount: firestorePendingWrites.length,
    indexedDbPendingCount: offlineCount,
    isSyncingIndexedDb: isSyncingOffline,
  });
  const trackComplaints = (() => {
    if (!isFirebaseUser) return complaints;
    const merged = new Map();
    for (const item of firestoreUserComplaints) {
      merged.set(String(item.id || item.ticket_code), item);
    }
    for (const item of complaints) {
      const key = String(item.id || item.ticket_code);
      if (!merged.has(key)) {
        merged.set(key, item);
      }
    }
    return Array.from(merged.values()).sort(
      (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    );
  })();
  const navItems = [
    { id: 'beranda', label: tLabel(lang, 'navHome'), icon: Home },
    isStaff
      ? { id: 'dashboard-staf', label: 'Dashboard', icon: ClipboardList }
      : { id: 'lapor', label: tLabel(lang, 'navReport'), icon: FilePlus2 },
    isStaff
      ? { id: 'lapor', label: tLabel(lang, 'navStaffResults'), icon: BarChart3 }
      : { id: 'pantau', label: tLabel(lang, 'navTrack'), icon: ClipboardList },
    { id: 'akun', label: user ? tLabel(lang, 'navAccount') : 'Masuk', icon: user ? UserCircle2 : LogIn },
  ];

  function syncHashRoute(hash) {
    if (typeof window !== 'undefined' && hash && window.location.hash !== hash) {
      try {
        window.history.replaceState(null, '', hash);
      } catch {
        window.location.hash = hash;
      }
    }
  }

  function openHelpGuidePage() {
    syncHashRoute('#/bantuan-panduan');
    setActiveTab('bantuan');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function openStaffComplaintForm() {
    syncHashRoute('#/buat-pengaduan');
    setActiveTab('buat-aduan');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleRoleRoutedLogin({ user: nextUser, role, route }) {
    const resolvedNextRole = normalizeRoleFromFirestore(
      role || nextUser?.role || nextUser?.normalized_role,
      nextUser?.email || nextUser?.phone_or_email
    );
    const targetRoute = route || getPostLoginRoute(resolvedNextRole);
    const normalizedUser = nextUser
      ? {
          ...nextUser,
          role: resolvedNextRole,
          role_label: nextUser.role_label || targetRoute.label,
          verification_status: nextUser.verification_status || 'verified',
        }
      : null;
    setUser(normalizedUser);
    saveOfflineUserSession(normalizedUser);
    setSessionTimeoutNotice('');
    setAdminWarningRemainingMs(null);
    adminLastActivityRef.current = Date.now();
    setShowLegacyAccountSetup(false);
    syncHashRoute(targetRoute.hash);
    setActiveTab(targetRoute.tab);
    if (normalizedUser && !isGoogleAuthenticatedUser(normalizedUser)) {
      loadSessionAndComplaints(normalizedUser);
    }
  }

  function handleExtendAdminSession() {
    adminLastActivityRef.current = Date.now();
    setAdminWarningRemainingMs(null);
    showToast('Sesi Dashboard Admin diperpanjang 15 menit lagi.');
  }

  async function handleGlobalSignOut(options = {}) {
    const timedOut = Boolean(options?.timedOut);
    const activeUser = userRef.current;
    const wasAndroidNative =
      activeUser?.auth_provider === 'android_google' ||
      activeUser?.auth_provider === 'android_school_account' ||
      isNativeShell;
    if (activeUser?.uid) {
      await cleanupFcmOnSignOut({
        userId: activeUser.uid,
        onDeleteToken: deleteUserFcmTokenFirestore,
      }).catch(() => {});
    }
    if (activeUser?.auth_provider === 'firebase_google') {
      await signOutFirebaseSession().catch(() => {});
    }
    setToken('');
    clearOfflineUserData();
    setUser(null);
    setComplaints([]);
    setFirestoreComplaints([]);
    setFirestoreUserComplaints([]);
    setFirestoreSyncMeta({ fromCache: false, loaded: false });
    setFirestoreNotifLogs([]);
    setLiveFcmNotification(null);
    seenFirestoreNotifIdsRef.current = new Set();
    firestoreNotifBootstrappedRef.current = false;
    setUnreadNotifCount(0);
    setOfflineHistoryCachedAt('');
    setAdminWarningRemainingMs(null);
    setSessionTimeoutNotice(timedOut ? ADMIN_SESSION_TIMEOUT_NOTICE : '');
    if (
      wasAndroidNative &&
      typeof window !== 'undefined' &&
      window.MonsaAndroid &&
      typeof window.MonsaAndroid.requestSignOut === 'function'
    ) {
      window.MonsaAndroid.requestSignOut();
      return;
    }
    syncHashRoute('#/login');
    setActiveTab('login');
    if (timedOut) {
      showToast('Sesi Admin berakhir otomatis setelah 15 menit tidak aktif.', 'error');
    } else {
      showToast('Anda telah keluar dari akun & cache data pribadi telah dibersihkan.');
    }
  }

  adminTimeoutHandlerRef.current = () => handleGlobalSignOut({ timedOut: true });

  function showToast(text, type = 'success') {
    setToast({ text, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && prev.text === text ? null : prev));
    }, 3600);
  }

  async function loadBootstrap() {
    try {
      const data = await apiFetch('/api/bootstrap');
      setSchool(data.school);
      setDemoAccounts(data.demo_accounts || []);
      setStats(data.stats || { total: 0, processing: 0, done: 0, tenants_count: 1 });
      setPublicRecap(data.public_recap || null);
      saveBootstrapCache(data);
    } catch {
      const cached = loadBootstrapCache();
      if (cached) {
        setSchool(cached.school);
        setDemoAccounts(cached.demo_accounts || []);
        setStats(cached.stats || { total: 0, processing: 0, done: 0, tenants_count: 1 });
        setPublicRecap(cached.public_recap || null);
      }
    }
  }

  async function loadSessionAndComplaints(currentUser) {
    let activeUser = currentUser;
    if (!activeUser && getToken()) {
      try {
        const me = await apiFetch('/api/auth/me');
        activeUser = me.user;
        setUser(activeUser);
        saveOfflineUserSession(activeUser);
      } catch (err) {
        if (err?.status === 401 || err?.status === 403) {
          setToken('');
          clearOfflineUserData();
          setUser(null);
        } else {
          // Offline / jaringan terputus: pertahankan sesi cache lokal agar riwayat tetap terbaca
          const cachedSession = loadOfflineUserSession();
          if (cachedSession?.user) {
            activeUser = cachedSession.user;
            setUser(activeUser);
          }
        }
      }
    }
    if (activeUser) {
      const scopeKey = activeUser.id || activeUser.email || 'user';
      setSchoolComplaintsLoading(true);
      try {
        const res = await apiFetch('/api/complaints');
        const nextItems = res.items || [];
        setComplaints(nextItems);
        const saved = saveOfflineComplaints(nextItems, scopeKey);
        setOfflineHistoryCachedAt(saved.cachedAt);
      } catch {
        const cached = loadOfflineComplaints(scopeKey);
        if (cached.items.length > 0) {
          setComplaints(cached.items);
          setOfflineHistoryCachedAt(cached.cachedAt);
        }
      } finally {
        setSchoolComplaintsLoading(false);
      }
      try {
        const nRes = await apiFetch('/api/notifications');
        const unread = Number(nRes.unread_count || 0);
        setUnreadNotifCount(unread);
        saveOfflineNotifications(nRes.items || [], unread);
      } catch {
        const cachedNotifs = loadOfflineNotifications();
        setUnreadNotifCount(cachedNotifs.unreadCount);
      }
    } else if (!userRef.current) {
      setComplaints([]);
      setUnreadNotifCount(0);
    }
  }

  async function refreshPendingOfflineQueue() {
    try {
      const items = await listPendingComplaints();
      setPendingOfflineItems(items);
      return items;
    } catch {
      return [];
    }
  }

  async function handleDeletePendingOffline(localId) {
    try {
      await deletePendingComplaint(localId);
      await refreshPendingOfflineQueue();
      showToast('Laporan dihapus dari antrean lokal IndexedDB.');
    } catch {
      showToast('Gagal menghapus item dari IndexedDB.', 'error');
    }
  }

  async function syncOfflineReports() {
    const activeUser = userRef.current;
    const queuedBefore = await refreshPendingOfflineQueue();
    if (!queuedBefore.length) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    setIsSyncingOffline(true);
    try {
      const result = await syncPendingComplaintsFromIndexedDb({
        isAuthenticated: Boolean(activeUser),
        onProgress: () => {
          refreshPendingOfflineQueue();
        },
        onGuestReceipt: (record, res) => {
          try {
            const code = res?.guest_ticket_code || res?.item?.ticket_code;
            const pin = res?.guest_pin;
            if (!code || !pin) return;
            const prev = JSON.parse(localStorage.getItem('monsa_guest_tickets') || '[]');
            const next = [
              {
                ticket_code: code,
                pin,
                category: res?.item?.category || record?.payload?.category || 'Pengaduan Sekolah',
                saved_at: new Date().toLocaleDateString('id-ID'),
              },
              ...prev.filter((x) => x.ticket_code !== code),
            ].slice(0, 10);
            localStorage.setItem('monsa_guest_tickets', JSON.stringify(next));
          } catch {
            // ignore storage quota
          }
        },
        submitter: async (record) => {
          const endpoint =
            record.mode === 'guest' ? '/api/complaints/guest' : record.endpoint || '/api/complaints';
          return apiFetch(endpoint, {
            method: 'POST',
            body: JSON.stringify({
              ...(record.payload || {}),
              is_offline_synced: true,
              offline_local_id: record.local_id,
              offline_queued_at: record.queued_at,
            }),
          });
        },
      });

      setPendingOfflineItems(result.remainingItems);

      if (result.syncedItems.length > 0) {
        const syncedCount = result.syncedItems.length;
        setSyncMsg(
          `${syncedCount} laporan lokal dari IndexedDB berhasil disinkronkan otomatis ke server sekolah.`
        );
        showToast(`${syncedCount} laporan offline berhasil disinkronkan!`);
        loadBootstrap();
        if (activeUser) {
          loadSessionAndComplaints(activeUser);
        }
      }
    } finally {
      setIsSyncingOffline(false);
    }
  }

  async function checkForAppUpdates(notifyUser = false) {
    setCheckingUpdate(true);
    try {
      if (swRegRef.current && swRegRef.current.update) {
        swRegRef.current.update().catch(() => {});
      }
      const info = await apiFetch('/api/app-info', { cache: 'no-store' });
      setServerAppInfo(info);
      setLastCheckedAt(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
      const hasNewer = Number(info?.version_code || 0) > CLIENT_APP_INFO.version_code;
      if (notifyUser) {
        if (hasNewer || swWaiting) {
          showToast(`Pembaruan versi v${info.version} tersedia!`);
        } else {
          showToast(`Aplikasi Anda sudah versi terbaru (v${CLIENT_APP_INFO.version}).`);
        }
      }
    } catch {
      if (notifyUser) showToast('Gagal memeriksa pembaruan ke server saat ini.', 'error');
    } finally {
      setCheckingUpdate(false);
    }
  }

  function applySwOrReloadUpdate() {
    const reg = swRegRef.current;
    if (reg && reg.waiting) {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    window.location.reload();
  }

  useEffect(() => {
    loadBootstrap();
    if (typeof window === 'undefined' || !window.__MONSA_NATIVE_USER__) {
      loadSessionAndComplaints(null);
    }
    migrateLegacyLocalStorageQueue()
      .then(() => refreshPendingOfflineQueue())
      .then((items) => {
        if (items.length > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
          syncOfflineReports();
        }
      })
      .catch(() => {});
    checkForAppUpdates(false);

    if (typeof window !== 'undefined' && window.location.search) {
      const sp = new URLSearchParams(window.location.search);
      const tCode = (sp.get('tiket') || '').trim().toUpperCase();
      const tPin = (sp.get('pin') || '').trim();
      const facParam = (sp.get('fasilitas') || sp.get('facility') || sp.get('fac') || '').trim();
      if (tCode && tPin) {
        setPresetGuestLink({ ticket_code: tCode, pin: tPin });
        setActiveTab('pantau');
      } else if (facParam) {
        const parsed = parseFacilityQrPayload(window.location.href);
        if (parsed.ok && parsed.facility) {
          setFormPresetFacility(parsed.facility);
          setActiveTab(isStaffRole(userRef.current?.role) ? 'buat-aduan' : 'lapor');
        }
      }
    }

    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          swRegRef.current = reg;
          if (reg.waiting) setSwWaiting(true);
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                setSwWaiting(true);
              }
            });
          });
        })
        .catch(() => {});
    }

    const applyHashRoute = () => {
      if (typeof window === 'undefined') return;
      const hash = window.location.hash.toLowerCase();
      if (hash === '#/login') {
        if (userRef.current) {
          const target = getPostLoginRoute(userRef.current.role);
          syncHashRoute(target.hash);
          setActiveTab(target.tab);
        } else {
          setActiveTab('login');
        }
      } else if (
        hash === '#/dashboard-kepsek' ||
        hash === '#/dashboard-guru' ||
        hash === '#/dashboard-admin'
      ) {
        setActiveTab('dashboard-staf');
      } else if (hash === '#/bantuan-panduan' || hash === '#/bantuan') {
        setActiveTab('bantuan');
      } else if (hash === '#/buat-pengaduan') {
        setActiveTab('buat-aduan');
      } else if (hash === '#/beranda-pelapor') {
        setActiveTab('beranda');
      }
    };
    applyHashRoute();
    window.addEventListener('hashchange', applyHashRoute);

    const applyNativeSession = (rawSession) => {
      const mapped = buildAppUserFromNativeSession(rawSession);
      if (mapped) {
        if (mapped.api_token) {
          setToken(mapped.api_token);
        }
        setUser(mapped);
        saveOfflineUserSession(mapped);
        setShowLegacyAccountSetup(false);
        const targetRoute = getPostLoginRoute(mapped.role);
        if (targetRoute.isStaff) {
          setActiveTab((prev) => (prev === 'login' || prev === 'beranda' ? targetRoute.tab : prev));
          syncHashRoute(targetRoute.hash);
        } else {
          setActiveTab((prev) => (prev === 'login' ? 'beranda' : prev));
          if (typeof window !== 'undefined' && window.location.hash.toLowerCase() === '#/login') {
            syncHashRoute(targetRoute.hash);
          }
        }
        if (mapped.auth_provider === 'android_school_account' || mapped.api_token) {
          loadSessionAndComplaints(mapped);
        }
      } else if (
        userRef.current?.auth_provider === 'android_google' ||
        userRef.current?.auth_provider === 'android_school_account'
      ) {
        setToken('');
        setUser(null);
      }
    };
    if (typeof window !== 'undefined') {
      window.__monsaSyncNativeUser = applyNativeSession;
      if (window.__MONSA_NATIVE_USER__) {
        applyNativeSession(window.__MONSA_NATIVE_USER__);
      }
    }
    const onNativeUserEvent = (ev) => applyNativeSession(ev?.detail ?? null);
    window.addEventListener('monsa-native-user-changed', onNativeUserEvent);

    const onSwMessage = (event) => {
      if (event?.data?.type === 'SYNC_OFFLINE_QUEUE') {
        syncOfflineReports();
      } else if (event?.data?.type === 'FCM_NOTIFICATION_CLICKED') {
        setActiveTab('pantau');
      }
    };
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }

    const unsubFirebaseAuth = observeFirebaseSession((session) => {
      if (session?.user) {
        setUser(session.user);
        saveOfflineUserSession(session.user);
        const currentHash = typeof window !== 'undefined' ? window.location.hash.toLowerCase() : '';
        if (currentHash === '#/login' || session.route.isStaff) {
          syncHashRoute(session.route.hash);
          setActiveTab(session.route.tab);
        }
      } else if (userRef.current?.auth_provider === 'firebase_google' && navigator.onLine) {
        setUser(null);
        setFirestoreComplaints([]);
      }
    });

    const onUp = () => {
      setIsOnline(true);
      loadBootstrap();
      loadSessionAndComplaints(userRef.current);
      syncOfflineReports();
      if (userRef.current?.auth_provider === 'firebase_google') {
        waitForFirestorePendingWrites().catch(() => {});
      }
    };
    const onDown = () => setIsOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      unsubFirebaseAuth();
      if (typeof window !== 'undefined' && window.__monsaSyncNativeUser === applyNativeSession) {
        delete window.__monsaSyncNativeUser;
      }
      window.removeEventListener('monsa-native-user-changed', onNativeUserEvent);
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
      window.removeEventListener('hashchange', applyHashRoute);
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  useEffect(() => {
    if (!isFirebaseStaff) {
      setFirestoreComplaints([]);
      setFirestoreLoading(false);
      return undefined;
    }
    const cachedSchool = loadOfflineComplaints('firestore_school');
    if (cachedSchool.items.length > 0) {
      setFirestoreComplaints(cachedSchool.items);
      setOfflineHistoryCachedAt(cachedSchool.cachedAt);
      setFirestoreLoading(false);
    } else {
      setFirestoreLoading(true);
    }
    const unsubscribe = subscribeAllSchoolComplaintsFirestore(
      (items, meta) => {
        setFirestoreComplaints(items);
        setFirestoreSyncMeta({
          fromCache: Boolean(meta?.fromCache),
          loaded: true,
        });
        const saved = saveOfflineComplaints(items, 'firestore_school');
        setOfflineHistoryCachedAt(saved.cachedAt);
        setFirestoreLoading(false);
      },
      () => {
        setFirestoreLoading(false);
      }
    );
    return () => unsubscribe();
  }, [isFirebaseStaff]);

  useEffect(() => {
    if (!isFirebaseUser || !user?.uid) {
      setFirestoreUserComplaints([]);
      setFirestoreSyncMeta({ fromCache: false, loaded: false });
      return undefined;
    }
    const cacheKey = `firestore_user_${user.uid}`;
    const cachedMine = loadOfflineComplaints(cacheKey);
    if (cachedMine.items.length > 0) {
      setFirestoreUserComplaints(cachedMine.items);
      setOfflineHistoryCachedAt(cachedMine.cachedAt);
    }
    const unsubscribe = subscribeUserComplaintsFirestore(
      user.uid,
      (items, meta) => {
        setFirestoreUserComplaints(items);
        if (!isFirebaseStaff) {
          setFirestoreSyncMeta({
            fromCache: Boolean(meta?.fromCache),
            loaded: true,
          });
        }
        const saved = saveOfflineComplaints(items, cacheKey);
        setOfflineHistoryCachedAt(saved.cachedAt);
      },
      () => {
        // Offline cache already served above
      }
    );
    return () => unsubscribe();
  }, [isFirebaseUser, isFirebaseStaff, user?.uid]);

  useEffect(() => {
    const prevCount = prevFirestorePendingCountRef.current;
    const currentCount = firestorePendingWrites.length;
    if (prevCount > 0 && currentCount === 0 && isOnline && isFirebaseUser) {
      const msg = `${prevCount} pengaduan dari antrean offline Firestore berhasil disinkronkan otomatis ke Cloud!`;
      setSyncMsg(msg);
      showToast(msg);
    }
    prevFirestorePendingCountRef.current = currentCount;
  }, [firestorePendingWrites.length, isOnline, isFirebaseUser]);

  useEffect(() => {
    if (isOnline) {
      syncOfflineReports();
    }
  }, [user, isOnline]);

  async function handleEnableFcmNotifications() {
    setEnablingFcm(true);
    try {
      const result = await initializeFrontendFcm({
        user: userRef.current,
        requestPermission: true,
        onSaveToken: saveUserFcmTokenFirestore,
      });
      setFcmState(result);
      showToast(
        result.message,
        result.status === 'permission_denied' || result.status === 'unsupported' ? 'error' : 'success'
      );
    } finally {
      setEnablingFcm(false);
    }
  }

  async function handleTestFcmNotification() {
    const samplePayload = buildStatusUpdateNotificationPayload({
      ticketCode: complaints[0]?.ticket_code || 'ADU-MONSA-001',
      category: complaints[0]?.category || 'Layanan Pengaduan Sekolah',
      previousStatus: 'Diterima',
      newStatus: 'Diverifikasi Piket/TPPK',
      responderRole: 'Admin Sekolah',
      staffResponse: 'Simulasi uji notifikasi real-time FCM berhasil aktif pada perangkat Anda.',
    });
    const parsed = parseIncomingFcmPayload({ ...samplePayload, _source: 'fcm_test' });
    if (parsed) {
      setLiveFcmNotification(parsed);
      await displayBrowserStatusNotification(parsed);
      showToast('Notifikasi real-time FCM berhasil dikirim ke perangkat ini.');
    }
  }

  // Initialize FCM quietly when permission is already granted & listen to foreground FCM pushes
  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    initializeFrontendFcm({
      user,
      requestPermission: false,
      onSaveToken: saveUserFcmTokenFirestore,
    }).then((result) => {
      if (active) setFcmState(result);
    });

    const unsubForeground = subscribeForegroundFcmMessages((incoming) => {
      if (!active || !incoming) return;
      if (
        incoming.targetUserId &&
        user.uid &&
        incoming.targetUserId !== user.uid &&
        !isStaff
      ) {
        return;
      }
      setLiveFcmNotification(incoming);
      setUnreadNotifCount((prev) => prev + 1);
      displayBrowserStatusNotification(incoming);
      loadBootstrap();
      loadSessionAndComplaints(userRef.current);
    });

    return () => {
      active = false;
      unsubForeground();
    };
  }, [user?.uid, user?.id, isStaff]);

  // Real-time Firestore listener on /users/{uid}/notifications for instant admin status updates
  useEffect(() => {
    if (!user?.uid || user.auth_provider !== 'firebase_google') {
      setFirestoreNotifLogs([]);
      seenFirestoreNotifIdsRef.current = new Set();
      firestoreNotifBootstrappedRef.current = false;
      return undefined;
    }

    const unsubscribe = subscribeUserStatusNotificationsFirestore(
      user.uid,
      (items) => {
        setFirestoreNotifLogs(items);
        const unreadItems = items.filter((n) => !n.read);
        if (unreadItems.length > 0) {
          setUnreadNotifCount((prev) => Math.max(prev, unreadItems.length));
        }

        if (!firestoreNotifBootstrappedRef.current) {
          items.forEach((item) => seenFirestoreNotifIdsRef.current.add(item.id));
          firestoreNotifBootstrappedRef.current = true;
          return;
        }

        const freshUnread = items.filter(
          (item) => !item.read && !seenFirestoreNotifIdsRef.current.has(item.id)
        );
        items.forEach((item) => seenFirestoreNotifIdsRef.current.add(item.id));

        if (freshUnread.length > 0) {
          const newest = freshUnread[0];
          const notifObj = {
            id: newest.id,
            title: newest.title,
            body: newest.message,
            ticketCode: newest.ticketCode,
            complaintId: newest.complaintId,
            category: newest.category,
            previousStatus: newest.previousStatus,
            newStatus: newest.newStatus,
            receivedAt: newest.created_at,
            source: 'firestore_realtime',
          };
          setLiveFcmNotification(notifObj);
          displayBrowserStatusNotification(notifObj);
          loadBootstrap();
        }
      },
      () => {
        // Non-fatal if offline or not yet signed in to Firestore
      }
    );

    return () => unsubscribe();
  }, [user?.uid, user?.auth_provider]);

  useEffect(() => {
    if (!isAdminSession) {
      setAdminWarningRemainingMs(null);
      return undefined;
    }

    adminLastActivityRef.current = Date.now();
    setAdminWarningRemainingMs(null);
    let lastRecordedActivity = adminLastActivityRef.current;
    let expiredTriggered = false;

    const evaluateSession = () => {
      if (expiredTriggered) return;
      const remaining = computeSessionRemainingMs(
        adminLastActivityRef.current,
        Date.now(),
        ADMIN_SESSION_TIMEOUT_MS
      );
      if (remaining <= 0) {
        expiredTriggered = true;
        setAdminWarningRemainingMs(null);
        adminTimeoutHandlerRef.current && adminTimeoutHandlerRef.current();
        return;
      }
      if (remaining <= ADMIN_SESSION_WARNING_MS) {
        setAdminWarningRemainingMs(remaining);
      } else {
        setAdminWarningRemainingMs((prev) => (prev !== null ? null : prev));
      }
    };

    const recordActivity = () => {
      if (expiredTriggered) return;
      const now = Date.now();
      if (now - lastRecordedActivity < 1000) return;
      // If already past timeout (e.g., laptop woke from sleep), expire instead of extending
      if (computeSessionRemainingMs(adminLastActivityRef.current, now, ADMIN_SESSION_TIMEOUT_MS) <= 0) {
        evaluateSession();
        return;
      }
      lastRecordedActivity = now;
      adminLastActivityRef.current = now;
      setAdminWarningRemainingMs((prev) => (prev !== null ? null : prev));
    };

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        evaluateSession();
      }
    };

    const activityEvents = ['pointerdown', 'keydown', 'touchstart', 'scroll', 'wheel', 'mousemove'];
    activityEvents.forEach((evt) => {
      window.addEventListener(evt, recordActivity, { passive: true });
    });
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    const timerId = window.setInterval(evaluateSession, 1000);
    return () => {
      window.clearInterval(timerId);
      activityEvents.forEach((evt) => {
        window.removeEventListener(evt, recordActivity);
      });
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [isAdminSession]);

  useEffect(() => {
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.toggle('monsa-a11y-large', a11yLarge);
      document.body.classList.toggle('monsa-high-contrast', highContrast);
    }
    return () => {
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.remove('monsa-a11y-large', 'monsa-high-contrast');
      }
    };
  }, [a11yLarge, highContrast]);

  function toggleA11yLarge() {
    setA11yLarge((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('monsa_a11y_large', next ? '1' : '0');
      } catch {
        // ignore
      }
      showToast(next ? 'Mode Huruf Besar (Ramah Lansia & Disabilitas) aktif.' : 'Ukuran huruf kembali standar.');
      return next;
    });
  }

  function toggleHighContrast() {
    setHighContrast((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('monsa_high_contrast', next ? '1' : '0');
      } catch {
        // ignore
      }
      showToast(next ? 'Mode Kontras Tinggi (Low-Vision) aktif.' : 'Kontras kembali standar.');
      return next;
    });
  }

  function toggleLang() {
    setLang((prev) => {
      const next = prev === 'id' ? 'mks' : 'id';
      try {
        localStorage.setItem('monsa_lang', next);
      } catch {
        // ignore
      }
      showToast(next === 'mks' ? "Bahasa ramah Makassar–Indonesia (Sipakainge) aktif — Tabe'!" : 'Bahasa Indonesia baku aktif.');
      return next;
    });
  }

  return (
    <div className={`min-h-screen bg-slate-100 text-slate-900 pb-24 ${a11yLarge ? 'monsa-a11y-large' : ''} ${highContrast ? 'monsa-high-contrast' : ''}`}>
      <ToastBanner toast={toast} onClose={() => setToast(null)} />
      {/* Top Official School Header */}
      <header className="sticky top-0 z-30 bg-[#0B2D52] text-white shadow-md">
        <div className="max-w-2xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white p-0.5 flex items-center justify-center shrink-0 shadow overflow-hidden">
              <img src={logoMonsa} alt="Logo UPTD SPF SDN Unggulan Mongisidi 1" className="w-full h-full object-contain rounded-xl" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-cyan-200 truncate">
                SI-PAKAINGE MONSA · PEKPPP & Ramah Rentan
              </p>
              <h1 className="font-extrabold text-sm leading-tight truncate">
                {school?.name || 'UPTD SPF SD Negeri Unggulan Mongisidi 1'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setA11yPanelOpen(true)}
              className={`px-2 py-1 rounded-full text-[10px] font-extrabold border transition inline-flex items-center gap-1 ${
                a11yLarge || highContrast
                  ? 'bg-amber-400 text-[#0B2D52] border-amber-300'
                  : 'bg-white/10 text-cyan-100 border-white/20 hover:bg-white/20'
              }`}
              title="Buka panel pengaturan aksesibilitas global"
              aria-label="Panel pengaturan aksesibilitas"
            >
              <Accessibility className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={toggleA11yLarge}
              className={`px-2 py-1 rounded-full text-[10px] font-extrabold border transition ${
                a11yLarge
                  ? 'bg-amber-400 text-[#0B2D52] border-amber-300'
                  : 'bg-white/10 text-cyan-100 border-white/20 hover:bg-white/20'
              }`}
              title="Aktifkan/matikan huruf besar untuk lansia & low-vision"
              aria-label="Mode huruf besar"
            >
              Aa+
            </button>
            <button
              type="button"
              onClick={toggleHighContrast}
              className={`px-2 py-1 rounded-full text-[10px] font-extrabold border transition inline-flex items-center gap-1 ${
                highContrast
                  ? 'bg-yellow-400 text-black border-yellow-300'
                  : 'bg-white/10 text-cyan-100 border-white/20 hover:bg-white/20'
              }`}
              title="Mode Kontras Tinggi (Hitam-Kuning) untuk low-vision"
              aria-label="Mode kontras tinggi"
            >
              <Contrast className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={openHelpGuidePage}
              data-testid="header-help-guide-btn"
              className={`px-2 py-1 rounded-full text-[10px] font-extrabold border transition inline-flex items-center gap-1 cursor-pointer ${
                activeTab === 'bantuan'
                  ? 'bg-amber-400 text-[#0B2D52] border-amber-300'
                  : 'bg-white/10 text-cyan-100 border-white/20 hover:bg-white/20'
              }`}
              title="Buka Bantuan & Panduan (Unduh PDF Manual Guru & Orang Tua)"
              aria-label="Bantuan dan Panduan"
            >
              <HelpCircle className="w-3 h-3" />
              <span className="hidden md:inline">Panduan</span>
            </button>
            <button
              type="button"
              onClick={toggleLang}
              className={`px-2 py-1 rounded-full text-[10px] font-extrabold border transition inline-flex items-center gap-0.5 ${
                lang === 'mks'
                  ? 'bg-emerald-400 text-[#0B2D52] border-emerald-300'
                  : 'bg-white/10 text-cyan-100 border-white/20 hover:bg-white/20'
              }`}
              title="Ganti bahasa Indonesia / Makassar-Indonesia (Sipakainge)"
              aria-label="Ganti bahasa"
            >
              <Languages className="w-3 h-3" /> {lang.toUpperCase()}
            </button>
            {user && unreadNotifCount > 0 && (
              <button
                onClick={() => setActiveTab('pantau')}
                className="relative bg-rose-600 text-white px-2.5 py-1 rounded-full text-[10px] font-extrabold flex items-center gap-1 shadow"
                title="Lihat pemberitahuan tindak lanjut sekolah"
              >
                <Bell className="w-3 h-3" /> {unreadNotifCount}
              </button>
            )}
            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab(isStaff ? 'dashboard-staf' : 'akun')}
                className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-400 text-[#0B2D52] inline-flex items-center gap-1 shadow"
                title={`Masuk sebagai ${roleMeta.label}`}
              >
                <ShieldCheck className="w-3 h-3" />
                <span className="hidden sm:inline">{roleMeta.shortLabel}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  syncHashRoute('#/login');
                  setActiveTab('login');
                }}
                className="px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-white text-[#0B2D52] hover:bg-cyan-50 inline-flex items-center gap-1 shadow cursor-pointer"
                title="Masuk dengan Google (Siswa/Ortu, Guru, Kepala Sekolah)"
              >
                <LogIn className="w-3 h-3" /> Masuk
              </button>
            )}
            <HeaderConnectivityIndicator
              status={headerConnectivityStatus}
              hasFirestoreSession={isFirebaseUser}
              onVerifySync={async () => {
                if (isFirebaseUser) {
                  await waitForFirestorePendingWrites().catch(() => {});
                }
                await syncOfflineReports();
                showToast('Sinkronisasi data dengan Cloud Firestore terverifikasi.');
              }}
            />
          </div>
        </div>
        <PersistentOfflineHeaderBar status={headerConnectivityStatus} />
      </header>

      {!isOnline && (
        <div
          role="status"
          data-testid="offline-mode-banner"
          className="bg-amber-50 text-amber-950 border-b border-amber-300 px-4 py-2.5 flex items-center justify-center gap-2 text-center"
        >
          <WifiOff className="w-4 h-4 shrink-0 text-amber-700" aria-hidden="true" />
          <p className="text-[11px] font-bold leading-snug">
            Mode Offline Aktif — Aplikasi &amp; riwayat pengaduan ({(isFirebaseStaff ? firestoreComplaints : trackComplaints).length} tersimpan) tetap dapat dibaca dari cache lokal
            {offlineHistoryCachedAt ? ` · Sinkron terakhir ${formatOfflineCacheTime(offlineHistoryCachedAt)}` : ''}.
            {totalQueuedOfflineCount > 0 ? ` ${totalQueuedOfflineCount} laporan menunggu koneksi untuk disinkronkan otomatis.` : ''}
          </p>
        </div>
      )}

      {isLocalDataMode() && (
        <div
          role="alert"
          className="bg-amber-400 text-amber-950 border-b-2 border-amber-500 px-4 py-2 flex items-center justify-center gap-2 text-center"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <p className="text-[11px] font-extrabold leading-snug">
            Mode Lokal — data di perangkat ini TIDAK terkirim ke sekolah. Atur alamat server sekolah di tab Akun agar laporan diterima.
          </p>
        </div>
      )}

      <main className="max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {(() => {
          const sCode = Number(serverAppInfo?.version_code || CLIENT_APP_INFO.version_code);
          const minCode = Number(serverAppInfo?.min_supported_code || CLIENT_APP_INFO.min_supported_code);
          const mustUpdate = CLIENT_APP_INFO.version_code < minCode;
          const hasUpdate = sCode > CLIENT_APP_INFO.version_code || swWaiting;
          if (!mustUpdate && (!hasUpdate || dismissedUpdateBanner)) return null;
          return (
            <div
              className={`rounded-2xl p-3 text-xs border flex flex-wrap items-center justify-between gap-2 ${
                mustUpdate ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-cyan-50 border-cyan-200 text-[#0B2D52]'
              }`}
            >
              <div className="min-w-0 flex-1">
                <p className="font-extrabold">
                  {mustUpdate ? 'Pembaruan Wajib Tersedia' : `Pembaruan Aplikasi v${serverAppInfo?.version || CLIENT_APP_INFO.version} Tersedia`}
                </p>
                <p className="text-[11px] opacity-85">
                  Perbarui agar fitur layanan, keamanan, & catatan aduan tetap sinkron.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSpecsOpen(true)}
                  className="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 font-bold text-[11px]"
                >
                  Detail
                </button>
                <button
                  type="button"
                  onClick={applySwOrReloadUpdate}
                  className="px-3 py-1.5 rounded-xl bg-[#0B2D52] text-white font-bold text-[11px] inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" /> Perbarui
                </button>
                {!mustUpdate && (
                  <button
                    type="button"
                    onClick={() => setDismissedUpdateBanner(true)}
                    className="p-1 rounded-lg hover:bg-black/5"
                    aria-label="Tutup banner pembaruan"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })()}

        {syncMsg && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-3 text-xs font-medium flex items-center justify-between">
            <span>{syncMsg}</span>
            <button onClick={() => setSyncMsg('')} className="font-bold ml-3">Tutup</button>
          </div>
        )}

        <RealtimeStatusNotificationToast
          notification={liveFcmNotification}
          onOpenTrack={() => {
            setLiveFcmNotification(null);
            setTrackPresetFilter('Semua');
            setActiveTab(isStaff ? 'dashboard-staf' : 'pantau');
          }}
          onDismiss={() => setLiveFcmNotification(null)}
        />

        {firestorePendingWrites.length > 0 && (
          <div
            role="status"
            data-testid="global-firestore-offline-banner"
            className="bg-cyan-50 border border-cyan-300 text-[#0B2D52] rounded-2xl p-3 text-xs flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Database className="w-4 h-4 text-[#0E7490] shrink-0" />
              <span className="font-semibold">
                {isOnline
                  ? `Menyinkronkan ${firestorePendingWrites.length} laporan dari antrean persisten Firestore ke Cloud…`
                  : `${firestorePendingWrites.length} laporan tersimpan di antrean offline Firestore Persistent Storage (otomatis sinkron saat koneksi kembali).`}
              </span>
            </div>
            <span className="px-2.5 py-1 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-extrabold shrink-0">
              {isOnline ? 'Sinkronisasi Cloud…' : 'Antrean Firestore'}
            </span>
          </div>
        )}

        {offlineCount > 0 && (
          <div
            role="status"
            data-testid="global-indexeddb-offline-banner"
            className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl p-3 text-xs flex flex-wrap items-center justify-between gap-2"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Database className="w-4 h-4 text-amber-700 shrink-0" />
              <span className="font-semibold">
                {isSyncingOffline
                  ? `Menyinkronkan ${offlineCount} laporan dari IndexedDB ke server sekolah…`
                  : `Ada ${offlineCount} laporan tersimpan lokal di IndexedDB (${isOnline ? 'siap disinkronkan' : 'menunggu koneksi internet'}).`}
              </span>
            </div>
            {isOnline && (
              <button
                type="button"
                disabled={isSyncingOffline}
                onClick={syncOfflineReports}
                data-testid="global-indexeddb-sync-btn"
                className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingOffline ? 'animate-spin' : ''}`} />
                {isSyncingOffline ? 'Menyinkronkan…' : 'Sinkronkan Sekarang'}
              </button>
            )}
          </div>
        )}

        {isAdminSession && adminWarningRemainingMs !== null && activeTab !== 'dashboard-staf' && (
          <div
            role="alert"
            data-testid="global-admin-timeout-warning"
            className="bg-amber-50 border-2 border-amber-400 text-amber-950 rounded-2xl p-3.5 text-xs flex flex-wrap items-center justify-between gap-2 shadow-sm"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <p className="font-bold leading-snug">
                Sesi Admin akan keluar otomatis dalam{' '}
                <span className="font-black underline">{formatRemainingCountdown(adminWarningRemainingMs)}</span>{' '}
                karena tidak ada aktivitas (batas 15 menit).
              </p>
            </div>
            <button
              type="button"
              onClick={handleExtendAdminSession}
              className="px-3 py-1.5 rounded-xl bg-[#0B2D52] text-white font-extrabold text-[11px] cursor-pointer shrink-0"
            >
              Perpanjang Sesi
            </button>
          </div>
        )}

        {activeTab === 'beranda' && (
          <div className="space-y-4">
            {/* Hero Card */}
            <div className="bg-gradient-to-br from-[#0B2D52] via-[#0F4C75] to-[#0E7490] rounded-3xl p-5 text-white shadow-lg space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/15 text-cyan-100">
                  NPSN {school?.npsn || '40313912'} · Terakreditasi A
                </span>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-400/20 text-emerald-100 flex items-center gap-1">
                  <Accessibility className="w-3 h-3" /> Ramah Kelompok Rentan & Inklusi
                </span>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-cyan-400/20 text-cyan-100">
                  Modul Pengaduan SIMPEL
                </span>
              </div>

              <div>
                <h2 className="text-lg font-extrabold leading-snug">
                  {tLabel(lang, 'greetingBanner')}
                </h2>
                <p className="text-xs text-cyan-100 mt-1.5 leading-relaxed">
                  <em>Saling Mengingatkan dengan Hormat untuk Layanan Sekolah yang Lebih Baik.</em> Diselenggarakan oleh <strong>{school?.name || 'UPTD SPF SD Negeri Unggulan Mongisidi 1'}</strong> (Kepala Sekolah: <strong>{school?.principal_name || 'Andi Windayani, S.Pd., M.Pd.'}</strong>) sesuai standar PEKPPP & Perwali Makassar No. 68 Tahun 2021.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  onClick={() => setActiveTab('lapor')}
                  className="bg-white text-[#0B2D52] font-extrabold text-xs py-3 px-4 rounded-2xl flex items-center justify-center gap-2 shadow hover:bg-cyan-50 transition"
                >
                  {isStaff ? <BarChart3 className="w-4 h-4" /> : <FilePlus2 className="w-4 h-4" />}
                  {isStaff ? 'Hasil & Penilaian' : tLabel(lang, 'ctaReport')}
                </button>
                <button
                  onClick={() => setActiveTab('pantau')}
                  className="bg-white/15 border border-white/25 text-white font-bold text-xs py-3 px-4 rounded-2xl flex items-center justify-center gap-2 hover:bg-white/20 transition"
                >
                  <ClipboardList className="w-4 h-4" /> {isStaff ? 'Kelola Aduan' : tLabel(lang, 'ctaTrack')}
                </button>
              </div>
              <button
                type="button"
                data-testid="beranda-scan-facility-qr-btn"
                onClick={() => setHomeQrScannerOpen(true)}
                className="w-full min-h-[48px] bg-amber-400 hover:bg-amber-300 text-[#0B2D52] font-extrabold text-xs py-3 px-4 rounded-2xl flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <QrCode className="w-4 h-4 shrink-0" />
                Pindai QR Fasilitas / Peralatan Sekolah → Lapor Instan
              </button>
            </div>

            {/* Akses Cepat Bantuan & Panduan (PDF Manual Guru & Orang Tua) */}
            <button
              type="button"
              onClick={openHelpGuidePage}
              data-testid="beranda-help-guide-card"
              className="w-full bg-white hover:bg-cyan-50/60 rounded-3xl p-4 border border-cyan-200/80 shadow-xs flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-cyan-50 text-[#0B2D52] border border-cyan-200 flex items-center justify-center shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#0B2D52]">
                    Bantuan &amp; Panduan Penggunaan Aplikasi
                  </p>
                  <p className="text-[11px] text-slate-600 leading-snug mt-0.5">
                    Unduh buku manual PDF resmi untuk Guru/Staf dan Orang Tua/Siswa + solusi kendala operasional.
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-[#0B2D52] text-white text-[11px] font-extrabold shrink-0">
                Buka →
              </span>
            </button>

            {/* Ruang Foto & Sambutan Resmi Kepala Sekolah (Dapat Diperbarui Admin/Kepsek) */}
            <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-50 text-cyan-800 border border-cyan-200 flex items-center gap-1">
                  <Quote className="w-3 h-3" /> {school?.welcome_title || 'Sambutan Kepala Sekolah'}
                </span>
                {user?.role === 'admin_sekolah' && user?.verification_status === 'verified' && (
                  <button
                    onClick={() => setActiveTab('akun')}
                    className="text-[10px] font-bold text-[#0B2D52] bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded-full flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" /> Edit Foto & Sambutan
                  </button>
                )}
              </div>

              <div className="flex items-start gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    if (school?.principal_photo) setZoomPrincipalPhoto(true);
                    else if (user?.role === 'admin_sekolah' && user?.verification_status === 'verified') setActiveTab('akun');
                  }}
                  className="w-20 h-24 rounded-2xl border-2 border-cyan-100 bg-gradient-to-br from-[#0B2D52] to-[#0E7490] text-white shrink-0 overflow-hidden flex flex-col items-center justify-center shadow-xs hover:scale-[1.02] transition"
                  title={school?.principal_photo ? 'Ketuk untuk memperbesar foto' : 'Foto Kepala Sekolah'}
                >
                  {school?.principal_photo ? (
                    <img
                      src={school.principal_photo}
                      alt={`Foto ${school?.principal_name || 'Kepala Sekolah'}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center px-1.5">
                      <UserCircle2 className="w-8 h-8 mx-auto text-cyan-200" />
                      <p className="text-[8px] font-bold text-cyan-100 mt-1 leading-tight">Foto Kepala Sekolah</p>
                    </div>
                  )}
                </button>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                    {school?.welcome_message ||
                      "Assalamu'alaikum Warahmatullahi Wabarakatuh. Selamat datang di SI-PAKAINGE MONSA. Kami berkomitmen menghadirkan layanan konsultasi dan pengaduan yang transparan, bebas pungli, serta ramah bagi penyandang disabilitas dan seluruh kelompok rentan."}
                  </p>
                  <div className="pt-1 border-t border-slate-100">
                    <p className="text-xs font-extrabold text-[#0B2D52]">
                      {school?.principal_name || 'Andi Windayani, S.Pd., M.Pd.'}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Kepala {school?.short_name || 'SDN Unggulan Mongisidi 1'} · NIP. 198112072007012013
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Galeri Transparansi Aktivitas Sekolah */}
            <SchoolActivityGallery schoolName={school?.short_name || school?.name} />

            {/* Peta Lokasi Sekolah Interaktif (Web; versi Android menggunakan komponen native maps-compose) */}
            {!isNativeAndroidPortal() && <SchoolLocationMapCard school={school} />}

            {/* Publikasi Rekap Pengaduan Transparan (Siap Screenshot untuk PEKPPP 05B/Screenshot/) */}
            <div className="bg-white rounded-3xl p-4 border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-[#0B2D52] flex items-center gap-1.5">
                    <BarChart3 className="w-4 h-4 text-cyan-700" /> Publikasi Rekap Pengaduan Publik (Transparan)
                  </h3>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    Pemutakhiran Real-Time: {publicRecap?.updated_at || '-'} · Bukti Publikasi PEKPPP Aspek 05
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                  {publicRecap?.completion_pct ?? 100}% Tuntas
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setTrackPresetFilter('Semua');
                    setActiveTab('pantau');
                  }}
                  className="bg-slate-50 hover:bg-slate-100 rounded-2xl p-2.5 border border-slate-200 text-center transition cursor-pointer"
                >
                  <p className="text-lg font-extrabold text-[#0B2D52]">{stats.total}</p>
                  <p className="text-[10px] text-slate-500 font-medium">Masuk →</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTrackPresetFilter('Sedang Diproses');
                    setActiveTab('pantau');
                  }}
                  className="bg-amber-50 hover:bg-amber-100/70 rounded-2xl p-2.5 border border-amber-200 text-center transition cursor-pointer"
                >
                  <p className="text-lg font-extrabold text-amber-700">{stats.processing}</p>
                  <p className="text-[10px] text-amber-700 font-medium">Diproses →</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTrackPresetFilter('Selesai');
                    setActiveTab('pantau');
                  }}
                  className="bg-emerald-50 hover:bg-emerald-100/70 rounded-2xl p-2.5 border border-emerald-200 text-center transition cursor-pointer"
                >
                  <p className="text-lg font-extrabold text-emerald-700">{stats.done}</p>
                  <p className="text-[10px] text-emerald-700 font-medium">Selesai →</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTrackPresetFilter('Prioritas Rentan');
                    setActiveTab('pantau');
                  }}
                  className="bg-cyan-50 hover:bg-cyan-100/70 rounded-2xl p-2.5 border border-cyan-200 text-center transition cursor-pointer"
                >
                  <p className="text-lg font-extrabold text-cyan-800">{publicRecap?.rentan_count ?? 0}</p>
                  <p className="text-[10px] text-cyan-800 font-medium">Rentan →</p>
                </button>
              </div>

              {/* Dashboard Statistik Recharts: Tren Pengaduan Masuk (Batang) & Status Penyelesaian (Pie Chart) */}
              <ComplaintStatsCharts
                complaints={complaints}
                stats={stats}
                publicRecap={publicRecap}
                compact
                onSelectStatus={(statusId) => {
                  if (statusId === 'selesai') setTrackPresetFilter('Selesai');
                  else if (statusId === 'diproses') setTrackPresetFilter('Sedang Diproses');
                  else setTrackPresetFilter('Semua');
                  setActiveTab('pantau');
                }}
              />

              {/* Tombol Unduh & Cetak Ringkasan Status Pengaduan PDF (jsPDF) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold text-slate-600">
                  Dokumentasi Laporan Sekolah (Format PDF · jsPDF):
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="beranda-print-status-pdf-btn"
                    onClick={() => {
                      const res = printComplaintStatusSummaryPdf({
                        complaints,
                        stats,
                        school,
                        filterLabel: 'Rekap Publik Sekolah',
                        preparedBy: user?.full_name || 'Portal Publik SI-PAKAINGE MONSA',
                      });
                      showToast(
                        res.mode === 'browser_print'
                          ? 'Dialog cetak PDF ringkasan status pengaduan dibuka.'
                          : `Ringkasan PDF berhasil disiapkan (${res.filename}).`
                      );
                    }}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-[#0B2D52] text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#0E7490]" /> Cetak PDF
                  </button>
                  <button
                    type="button"
                    data-testid="beranda-download-status-pdf-btn"
                    onClick={() => {
                      const res = downloadComplaintStatusSummaryPdf({
                        complaints,
                        stats,
                        school,
                        filterLabel: 'Rekap Publik Sekolah',
                        preparedBy: user?.full_name || 'Portal Publik SI-PAKAINGE MONSA',
                      });
                      showToast(`Ringkasan status pengaduan PDF diunduh (${res.filename}).`);
                    }}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-amber-300" /> Unduh PDF
                  </button>
                </div>
              </div>

              {publicRecap?.by_category && publicRecap.by_category.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {publicRecap.by_category.map((cat) => (
                    <button
                      type="button"
                      key={cat.category}
                      onClick={() => {
                        if (isStaff) {
                          setTrackPresetFilter('Semua');
                          setActiveTab('pantau');
                        } else {
                          setFormPresetCategory(cat.category);
                          setActiveTab('lapor');
                        }
                      }}
                      className="w-full flex items-center justify-between text-[11px] bg-slate-50 hover:bg-cyan-50 rounded-xl px-3 py-1.5 border border-slate-100 hover:border-cyan-200 transition text-left"
                    >
                      <span className="font-semibold text-slate-700 truncate pr-2">{cat.category}</span>
                      <span className="font-bold text-[#0B2D52] shrink-0">
                        {cat.total} aduan ({cat.done} selesai) · {isStaff ? 'Kelola →' : 'Lapor →'}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between text-[11px] text-slate-600 flex-wrap gap-1.5">
                  <span className="flex items-center gap-1 font-semibold">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                    Skor App: <strong>{publicRecap?.avg_app_rating ? `${publicRecap.avg_app_rating}/5` : '-'}</strong>
                    {' · '}
                    Respon Sekolah: <strong>{publicRecap?.avg_school_rating ? `${publicRecap.avg_school_rating}/5` : '-'}</strong>
                    {' · '}
                    IKM: <strong>{publicRecap?.ikm_count ? `${publicRecap.ikm_score} (${publicRecap.ikm_grade})` : '-'}</strong>
                    {' · '}
                    Tiket: <strong>{publicRecap?.avg_rating ? `${publicRecap.avg_rating}/5` : '-'}</strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                      SLA ≤ {school?.sla_hours || 24}j: {publicRecap?.sla_on_time_pct ?? 100}% Tepat Waktu
                    </span>
                    {isStaff && (publicRecap?.sla_overdue_count ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setTrackPresetFilter('Melewati SLA');
                          setActiveTab('pantau');
                        }}
                        className="text-[10px] font-extrabold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-full"
                      >
                        Alarm: {publicRecap.sla_overdue_count} Lewat SLA →
                      </button>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (isStaff) {
                      setActiveTab('lapor');
                    } else {
                      setTrackSubTab('evaluation');
                      setActiveTab('pantau');
                    }
                  }}
                  className="w-full py-2 px-3 rounded-2xl bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-[#0B2D52] text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition"
                >
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  {isStaff
                    ? 'Lihat Hasil Penilaian Pengguna & Cetak PDF →'
                    : 'Beri Penilaian Aplikasi & Respon Tindak Lanjut Sekolah →'}
                </button>
              </div>
            </div>

            {/* Etalase Standar Pelayanan Digital & Maklumat Rp 0 (PEKPPP Aspek Kebijakan Pelayanan) */}
            <ServiceStandardsCard
              school={school}
              isStaff={isStaff}
              onToast={showToast}
              onAction={() => setActiveTab('lapor')}
            />

            {/* Papan Transparansi Publik (PPID Sekolah) & Forum Konsultasi Publik (FKP) Digital */}
            <PublicFkpBoard user={user} school={school} onToast={showToast} />

            {/* Modul Ramah Kelompok Rentan & Kode Etik (Perwali No. 68/2021) */}
            <div className="bg-white rounded-3xl p-4 border border-cyan-200 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="w-9 h-9 rounded-2xl bg-cyan-50 text-cyan-800 flex items-center justify-center shrink-0">
                    <Accessibility className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-extrabold text-slate-900">
                      Pelayanan Publik Ramah Kelompok Rentan
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Perwali Kode Etik Makassar No. 68/2021 & Kode Etik UPTD SPF SDN Unggulan Mongisidi 1
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowRentanDetail(!showRentanDetail)}
                  className="text-xs font-bold text-cyan-800 flex items-center gap-1 shrink-0"
                >
                  {showRentanDetail ? 'Tutup' : 'Detail'}
                  {showRentanDetail ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {RENTAN_FACILITIES.map((f) => (
                  <button
                    type="button"
                    key={f}
                    onClick={() => setShowRentanDetail(true)}
                    className="text-[10px] font-semibold px-2.5 py-1 rounded-full bg-cyan-50 hover:bg-cyan-100 text-cyan-900 border border-cyan-200 transition"
                  >
                    ✓ {f}
                  </button>
                ))}
              </div>

              {showRentanDetail && (
                <div className="bg-slate-50 rounded-2xl p-3 border border-slate-200 space-y-2">
                  <p className="text-[11px] font-bold text-slate-800">7 Kode Etik Pegawai Melayani Kelompok Rentan:</p>
                  {RENTAN_ETHICS_7.map((item) => (
                    <p key={item} className="text-[11px] text-slate-600 leading-relaxed">{item}</p>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      if (isStaff) {
                        setTrackPresetFilter('Prioritas Rentan');
                        setActiveTab('pantau');
                      } else {
                        setFormPresetRentan(true);
                        setActiveTab('lapor');
                      }
                    }}
                    className="mt-1 px-3 py-1.5 rounded-xl bg-cyan-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
                  >
                    <Accessibility className="w-3.5 h-3.5" />
                    {isStaff ? 'Lihat Aduan Prioritas Rentan →' : 'Buat Aduan Jalur Prioritas Rentan →'}
                  </button>
                </div>
              )}
            </div>

            {/* Kanal Pengaduan Resmi & Tautan SP4N-LAPOR! */}
            <div className="bg-white rounded-3xl p-4 border border-slate-200 space-y-3">
              <h3 className="text-xs font-extrabold text-slate-900">Kanal Resmi Konsultasi, Pengaduan & SP4N-LAPOR!</h3>

              <a
                href={SP4N_LAPOR_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between p-3 rounded-2xl bg-rose-50 border border-rose-200 hover:bg-rose-100/70 transition"
              >
                <div>
                  <p className="text-xs font-extrabold text-rose-900">SP4N-LAPOR! Nasional (lapor.go.id)</p>
                  <p className="text-[11px] text-rose-700">Kanal pengaduan nasional terintegrasi Pemkot Makassar</p>
                </div>
                <ExternalLink className="w-4 h-4 text-rose-800 shrink-0" />
              </a>

              <div className="text-xs text-slate-600 space-y-1.5">
                <p className="flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-cyan-700 shrink-0" />
                  <span>Kepala Sekolah: <strong>{school?.principal_name || 'Andi Windayani, S.Pd., M.Pd.'}</strong></span>
                </p>
                <p className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-cyan-700 shrink-0 mt-0.5" />
                  <span>{school?.address || 'Jl. R.W. Monginsidi No. 13, Maricaya Baru, Kota Makassar 90142'}</span>
                </p>
                <div className="flex flex-wrap gap-2 pt-0.5">
                  <a
                    href={`https://wa.me/${(school?.notify_whatsapp || '6281355982195').replace(/\D/g, '').replace(/^0/, '62')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 font-bold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-emerald-700" /> Chat WA Pengaduan
                  </a>
                  <a
                    href="tel:04118918116"
                    className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold inline-flex items-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 text-cyan-700" /> Telepon (0411) 8918116
                  </a>
                  <a
                    href={`mailto:${school?.email || 'sdnungmongisidi1@gmail.com'}`}
                    className="px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-bold inline-flex items-center gap-1.5"
                  >
                    <Mail className="w-3.5 h-3.5 text-cyan-700" /> {school?.email || 'sdnungmongisidi1@gmail.com'}
                  </a>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-start gap-2 text-[11px] text-slate-500">
                <Layers className="w-4 h-4 text-cyan-700 shrink-0 mt-0.5" />
                <span>
                  Pemilik tunggal: <strong>UPTD SPF SDN Unggulan Mongisidi 1</strong>, dengan arsitektur database terisolasi (<code>tenant_id</code>) yang siap direplikasi untuk sekolah lain di Kota Makassar.
                </span>
              </div>
            </div>

            {/* Footer 1-Baris Info Versi, Spesifikasi & Cek Pembaruan (Terlihat sebelum/sesudah login) */}
            <div className="bg-white/80 rounded-2xl px-4 py-2.5 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-slate-600 font-semibold">
                {CLIENT_APP_INFO.app_name} <strong className="text-[#0B2D52]">v{CLIENT_APP_INFO.version}</strong> · Build {CLIENT_APP_INFO.version_code}
              </span>
              <button
                type="button"
                onClick={() => setSpecsOpen(true)}
                className="font-extrabold text-cyan-800 hover:text-[#0B2D52] inline-flex items-center gap-1"
              >
                <Info className="w-3.5 h-3.5" /> Spesifikasi & Cek Pembaruan →
              </button>
            </div>
          </div>
        )}

        {activeTab === 'lapor' && (
          isStaff ? (
            <StaffResultsTab
              user={user}
              school={school}
              stats={stats}
              publicRecap={publicRecap}
              complaints={complaints}
              onToast={showToast}
              onGoTrack={(filter) => {
                setTrackPresetFilter(filter || 'Semua');
                setTrackSubTab('tickets');
                setActiveTab('pantau');
              }}
              onRefresh={() => {
                loadBootstrap();
                loadSessionAndComplaints(user);
              }}
            />
          ) : (
            <ComplaintFormTab
              user={user}
              school={school}
              lang={lang}
              isOnline={isOnline}
              presetCategory={formPresetCategory}
              presetRentan={formPresetRentan}
              presetFacility={formPresetFacility}
              onClearPreset={() => {
                setFormPresetCategory('');
                setFormPresetRentan(false);
                setFormPresetFacility(null);
              }}
              onToast={showToast}
              onGoTrack={() => {
                setTrackPresetFilter('Semua');
                setActiveTab('pantau');
              }}
              onOpenGuestLink={(code, pin) => {
                setPresetGuestLink({ ticket_code: code, pin });
                setActiveTab('pantau');
              }}
              onCreated={() => {
                refreshPendingOfflineQueue();
                loadBootstrap();
                if (!isFirebaseUser) {
                  loadSessionAndComplaints(user);
                }
              }}
              onNeedAuth={() => setActiveTab('akun')}
              pendingOfflineItems={pendingOfflineItems}
              firestorePendingWrites={firestorePendingWrites}
              isSyncingOffline={isSyncingOffline}
              onSyncOffline={syncOfflineReports}
              onDeletePendingOffline={handleDeletePendingOffline}
            />
          )
        )}

        {activeTab === 'buat-aduan' && (
          <ComplaintFormTab
            user={user}
            school={school}
            lang={lang}
            isOnline={isOnline}
            presetCategory={formPresetCategory}
            presetRentan={formPresetRentan}
            presetFacility={formPresetFacility}
            onClearPreset={() => {
              setFormPresetCategory('');
              setFormPresetRentan(false);
              setFormPresetFacility(null);
            }}
            onToast={showToast}
            onGoTrack={() => {
              setTrackPresetFilter('Semua');
              setActiveTab(isStaff ? 'dashboard-staf' : 'pantau');
            }}
            onOpenGuestLink={(code, pin) => {
              setPresetGuestLink({ ticket_code: code, pin });
              setActiveTab('pantau');
            }}
            onCreated={() => {
              refreshPendingOfflineQueue();
              loadBootstrap();
              if (!isFirebaseUser) {
                loadSessionAndComplaints(user);
              }
            }}
            onNeedAuth={() => setActiveTab('akun')}
            onBackToDashboard={
              isStaff
                ? () => {
                    syncHashRoute(roleMeta.hash);
                    setActiveTab('dashboard-staf');
                  }
                : undefined
            }
            pendingOfflineItems={pendingOfflineItems}
            firestorePendingWrites={firestorePendingWrites}
            isSyncingOffline={isSyncingOffline}
            onSyncOffline={syncOfflineReports}
            onDeletePendingOffline={handleDeletePendingOffline}
          />
        )}

        {activeTab === 'pantau' && (
          <ComplaintTrackTab
            user={user}
            school={school}
            complaints={trackComplaints}
            isOnline={isOnline}
            pendingOfflineItems={pendingOfflineItems}
            firestorePendingWrites={firestorePendingWrites}
            isSyncingOffline={isSyncingOffline}
            onSyncOffline={syncOfflineReports}
            onDeletePendingOffline={handleDeletePendingOffline}
            fcmState={fcmState}
            enablingFcm={enablingFcm}
            onEnableFcm={handleEnableFcmNotifications}
            onTestFcm={handleTestFcmNotification}
            firestoreNotifLogs={firestoreNotifLogs}
            onMarkFirestoreNotifsRead={async (ids) => {
              if (user?.uid && ids?.length) {
                await markUserNotificationsReadFirestore(user.uid, ids);
                setUnreadNotifCount(0);
              }
            }}
            presetFilter={trackPresetFilter}
            presetSubTab={trackSubTab}
            presetGuestLink={presetGuestLink}
            onClearSubTab={() => setTrackSubTab('')}
            onClearGuestLink={() => setPresetGuestLink(null)}
            onToast={showToast}
            onGoLapor={() => setActiveTab(isStaff ? 'buat-aduan' : 'lapor')}
            onRefresh={() => {
              loadBootstrap();
              loadSessionAndComplaints(user);
            }}
            onNeedAuth={() => setActiveTab('akun')}
          />
        )}

        {activeTab === 'login' && (
          user ? (
            <AccountSchoolTab
              user={user}
              school={school}
              demoAccounts={demoAccounts}
              serverAppInfo={serverAppInfo}
              checkingUpdate={checkingUpdate}
              swWaiting={swWaiting}
              onCheckUpdate={checkForAppUpdates}
              onOpenSpecs={() => setSpecsOpen(true)}
              onToast={showToast}
              onAuthChange={(newUser) => {
                if (!newUser) {
                  handleGlobalSignOut();
                  return;
                }
                const nextRole = normalizeRoleFromFirestore(
                  newUser.role,
                  newUser.email || newUser.phone_or_email
                );
                const nextRoute = getPostLoginRoute(nextRole);
                handleRoleRoutedLogin({ user: newUser, role: nextRole, route: nextRoute });
              }}
              onSchoolUpdated={(updated) => {
                setSchool(updated);
                loadBootstrap();
              }}
              onTenantChanged={(tenantCode) => {
                setUser(null);
                setComplaints([]);
                setUnreadNotifCount(0);
                loadBootstrap();
                showToast(`Beralih pratinjau ke tenant ${tenantCode}. Silakan masuk dengan akun sekolah tersebut.`);
              }}
            />
          ) : (
            <Login
              school={school}
              sessionTimeoutMessage={sessionTimeoutNotice}
              onDismissSessionTimeout={() => setSessionTimeoutNotice('')}
              onLoginSuccess={handleRoleRoutedLogin}
              onCancel={() => {
                syncHashRoute('#/beranda-pelapor');
                setActiveTab('beranda');
              }}
              onToast={showToast}
            />
          )
        )}

        {activeTab === 'dashboard-staf' && (
          isStaff ? (
            <DashboardGuru
              user={user}
              school={school}
              role={resolvedRole}
              complaints={isFirebaseStaff ? firestoreComplaints : complaints}
              loading={isFirebaseStaff ? firestoreLoading : schoolComplaintsLoading}
              dataSource={isFirebaseStaff ? 'firestore' : 'school_api'}
              adminSessionWarningMs={isAdminSession ? adminWarningRemainingMs : null}
              onExtendAdminSession={handleExtendAdminSession}
              onOpenHelpGuide={openHelpGuidePage}
              onOpenComplaintForm={openStaffComplaintForm}
              onRefresh={() => {
                loadBootstrap();
                if (!isFirebaseStaff) loadSessionAndComplaints(user);
              }}
              onSignOut={() => handleGlobalSignOut()}
              onToast={showToast}
            />
          ) : user ? (
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs text-center space-y-3">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-cyan-50 text-[#0B2D52] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-extrabold text-[#0B2D52]">
                Akses Khusus Guru, Tim TPPK &amp; Kepala Sekolah
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
                Anda sudah masuk dengan akun Google <strong>{user.email || user.full_name}</strong> sebagai{' '}
                <strong>{roleMeta.label}</strong>. Hak akses staf sekolah diberikan melalui verifikasi Admin Sekolah di Cloud Firestore.
              </p>
              <button
                type="button"
                onClick={() => {
                  syncHashRoute('#/beranda-pelapor');
                  setActiveTab('beranda');
                }}
                className="px-4 py-2.5 rounded-2xl bg-[#0B2D52] text-white text-xs font-extrabold cursor-pointer"
              >
                Kembali ke Beranda Pelapor
              </button>
            </div>
          ) : (
            <Login
              school={school}
              sessionTimeoutMessage={sessionTimeoutNotice}
              onDismissSessionTimeout={() => setSessionTimeoutNotice('')}
              onLoginSuccess={handleRoleRoutedLogin}
              onCancel={() => {
                syncHashRoute('#/beranda-pelapor');
                setActiveTab('beranda');
              }}
              onToast={showToast}
            />
          )
        )}

        {activeTab === 'akun' && (
          !user && !showLegacyAccountSetup && !isNativeShell ? (
            <div className="space-y-3">
              <Login
                school={school}
                sessionTimeoutMessage={sessionTimeoutNotice}
                onDismissSessionTimeout={() => setSessionTimeoutNotice('')}
                onLoginSuccess={handleRoleRoutedLogin}
                onToast={showToast}
              />
              {!isDemoDisabled && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowLegacyAccountSetup(true)}
                    className="text-[11px] font-bold text-cyan-800 hover:text-[#0B2D52] underline py-1 cursor-pointer"
                  >
                    Pengaturan Server Sekolah &amp; Mode Pengembang →
                  </button>
                </div>
              )}
            </div>
          ) : (
            <AccountSchoolTab
              user={user}
              school={school}
              demoAccounts={demoAccounts}
              serverAppInfo={serverAppInfo}
              checkingUpdate={checkingUpdate}
              swWaiting={swWaiting}
              onCheckUpdate={checkForAppUpdates}
              onOpenSpecs={() => setSpecsOpen(true)}
              onToast={showToast}
              onAuthChange={(newUser) => {
                if (!newUser) {
                  handleGlobalSignOut();
                  return;
                }
                const nextRole = normalizeRoleFromFirestore(
                  newUser.role,
                  newUser.email || newUser.phone_or_email
                );
                const nextRoute = getPostLoginRoute(nextRole);
                handleRoleRoutedLogin({ user: newUser, role: nextRole, route: nextRoute });
              }}
              onSchoolUpdated={(updated) => {
                setSchool(updated);
                loadBootstrap();
              }}
              onTenantChanged={(tenantCode) => {
                setUser(null);
                setComplaints([]);
                setUnreadNotifCount(0);
                loadBootstrap();
                showToast(`Beralih pratinjau ke tenant ${tenantCode}. Silakan masuk dengan akun sekolah tersebut.`);
              }}
            />
          )
        )}

        {activeTab === 'bantuan' && (
          <HelpGuidePage
            user={user}
            school={school}
            resolvedRole={resolvedRole}
            onBackToDashboard={() => {
              if (isStaff) {
                const target = getPostLoginRoute(resolvedRole);
                syncHashRoute(target.hash);
                setActiveTab('dashboard-staf');
              } else {
                syncHashRoute('#/beranda-pelapor');
                setActiveTab('beranda');
              }
            }}
            onOpenChatbot={() => setChatOpen(true)}
            onToast={showToast}
          />
        )}
      </main>

      {/* Floating AI Assistant Button */}
      <button
        onClick={() => setChatOpen(true)}
        className="fixed bottom-20 right-4 z-40 bg-gradient-to-r from-[#0B2D52] to-[#0E7490] text-white px-4 py-3 rounded-full shadow-xl flex items-center gap-2 text-xs font-bold hover:scale-105 transition"
      >
        <Bot className="w-4 h-4" /> {tLabel(lang, 'ctaChat')}
      </button>

      {/* Bottom 4-Tab Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 shadow-lg">
        <div className="max-w-2xl mx-auto grid grid-cols-4 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const showBadge = item.id === 'pantau' && unreadNotifCount > 0;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 transition ${
                  active ? 'text-[#0B2D52] font-extrabold' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <div className="relative">
                  <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : ''}`} />
                  {showBadge && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-extrabold flex items-center justify-center">
                      {unreadNotifCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <ChatbotDrawer
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        user={user}
        school={school}
        onNavigateTab={(tab) => {
          setActiveTab(tab);
          setChatOpen(false);
        }}
      />

      <AppSpecsModal
        open={specsOpen}
        onClose={() => setSpecsOpen(false)}
        serverAppInfo={serverAppInfo}
        checkingUpdate={checkingUpdate}
        lastCheckedAt={lastCheckedAt}
        swWaiting={swWaiting}
        onCheckUpdate={() => checkForAppUpdates(true)}
        onApplyUpdate={applySwOrReloadUpdate}
      />

      {a11yPanelOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Pengaturan Aksesibilitas Global"
          onClick={() => setA11yPanelOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-3xl border border-slate-200 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-cyan-50 text-cyan-800 flex items-center justify-center shrink-0">
                  <Accessibility className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-extrabold text-[#0B2D52]">Pengaturan Aksesibilitas</h2>
                  <p className="text-[11px] text-slate-500">
                    Kelola kelas global <code>monsa-a11y-large</code> &amp; <code>monsa-high-contrast</code> pada halaman.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setA11yPanelOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
                aria-label="Tutup pengaturan aksesibilitas"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
                <div>
                  <p className="text-xs font-extrabold text-slate-900">Mode Huruf Besar (Aa+)</p>
                  <p className="text-[11px] text-slate-500">
                    Mengaktifkan kelas <code>monsa-a11y-large</code> pada <code>document.body</code>.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={a11yLarge}
                  onChange={toggleA11yLarge}
                  className="w-5 h-5 accent-[#0B2D52]"
                  aria-label="Aktifkan monsa-a11y-large"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
                <div>
                  <p className="text-xs font-extrabold text-slate-900">Mode Kontras Tinggi</p>
                  <p className="text-[11px] text-slate-500">
                    Mengaktifkan kelas <code>monsa-high-contrast</code> pada <code>document.body</code>.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={highContrast}
                  onChange={toggleHighContrast}
                  className="w-5 h-5 accent-[#0B2D52]"
                  aria-label="Aktifkan monsa-high-contrast"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {(a11yLarge || highContrast) && (
                <button
                  type="button"
                  onClick={() => {
                    if (a11yLarge) toggleA11yLarge();
                    if (highContrast) toggleHighContrast();
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Reset Standar
                </button>
              )}
              <button
                type="button"
                onClick={() => setA11yPanelOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#0B2D52] text-white text-xs font-extrabold"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {zoomPrincipalPhoto && school?.principal_photo && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4" onClick={() => setZoomPrincipalPhoto(false)}>
          <div className="relative max-w-md w-full bg-white rounded-3xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomPrincipalPhoto(false)}
              className="absolute top-3 right-3 bg-slate-900/70 text-white rounded-full p-1.5"
              aria-label="Tutup foto"
            >
              <X className="w-4 h-4" />
            </button>
            <img src={school.principal_photo} alt={school.principal_name} className="w-full max-h-[70vh] object-contain bg-slate-900" />
            <div className="p-4 text-center">
              <p className="text-sm font-extrabold text-[#0B2D52]">{school.principal_name}</p>
              <p className="text-xs text-slate-500">Kepala {school.short_name} · NIP. 198112072007012013</p>
            </div>
          </div>
        </div>
      )}
      <FacilityQrScannerModal
        open={homeQrScannerOpen}
        onClose={() => setHomeQrScannerOpen(false)}
        onFacilityDetected={(facility) => {
          setFormPresetFacility(facility);
          setActiveTab(isStaff ? 'buat-aduan' : 'lapor');
          showToast(`Fasilitas "${facility.name}" (${facility.code}) ditautkan. Silakan lengkapi laporan.`);
        }}
        onToast={showToast}
      />
    </div>
  );
}
