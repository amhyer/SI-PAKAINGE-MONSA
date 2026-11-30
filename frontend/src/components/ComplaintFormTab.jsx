import { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Send,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
  Accessibility,
  Camera,
  Trash2,
  MessageCircle,
  Mail,
  ClipboardList,
  Mic,
  MicOff,
  KeyRound,
  Copy,
  UserCircle2,
  Siren,
  Baby,
  Square,
  AudioLines,
  Link2,
  Database,
  RefreshCw,
  ArrowLeft,
  CloudUpload,
  Languages,
  Volume2,
  VolumeX,
  Undo2,
  QrCode,
  MapPin,
  Wrench,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';
import { isFirebaseWebConfigured, submitComplaintToFirestore } from '../firebase';
import {
  clearComplaintFormDraft,
  enqueueOfflineComplaint,
  isLikelyNetworkError,
  loadComplaintFormDraft,
  saveComplaintFormDraft,
} from '../utils/indexedDbComplaints';
import {
  CHILD_IMPACTS,
  CHILD_LOCATIONS,
  CHILD_MODE_ISSUES,
  COMPLAINT_CATEGORIES,
  DISABILITY_TYPES,
  URGENCIES,
  VULNERABLE_GROUPS,
} from '../constants';
import { ConfirmModal } from './ConfirmModal';
import QrCodeSvg from './QrCodeSvg';
import FacilityQrScannerModal from './FacilityQrScannerModal';
import {
  createDictationSession,
  formatDictatedText,
  isSttSupported,
  isTtsSupported,
  speakText,
  SPEECH_LANGUAGES,
  stopSpeech,
} from '../utils/speech';
import { tLabel } from '../utils/i18n';

function compressImageToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        for (const maxW of [960, 720, 560]) {
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          for (const q of [0.72, 0.55, 0.42]) {
            const out = canvas.toDataURL('image/jpeg', q);
            if (out.length <= 880000) {
              resolve(out);
              return;
            }
          }
        }
        reject(new Error('Ukuran foto masih terlalu besar (>900 KB) setelah kompresi. Gunakan foto yang lebih kecil.'));
      };
      img.onerror = () => reject(new Error('File gambar tidak dapat dibaca.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.readAsDataURL(file);
  });
}

function buildGuestTrackUrl(ticketCode, pin) {
  if (typeof window === 'undefined') return `?tiket=${encodeURIComponent(ticketCode)}&pin=${encodeURIComponent(pin)}`;
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?tiket=${encodeURIComponent(ticketCode)}&pin=${encodeURIComponent(pin)}`;
}

export default function ComplaintFormTab({
  user,
  school,
  lang = 'id',
  isOnline,
  presetCategory,
  presetRentan,
  presetFacility,
  onClearPreset,
  onToast,
  onGoTrack,
  onOpenGuestLink,
  onCreated,
  onNeedAuth,
  onBackToDashboard,
  pendingOfflineItems = [],
  firestorePendingWrites = [],
  isSyncingOffline = false,
  onSyncOffline,
  onDeletePendingOffline,
}) {
  const [category, setCategory] = useState(COMPLAINT_CATEGORIES[0].id);
  const [urgency, setUrgency] = useState('Penting');
  const [vulnerableGroup, setVulnerableGroup] = useState(VULNERABLE_GROUPS[0].id);
  const [needsPriorityAssistance, setNeedsPriorityAssistance] = useState(false);
  const [disabilityType, setDisabilityType] = useState('');
  const [specialNeedNote, setSpecialNeedNote] = useState('');

  // Mode Anak & Darurat TPPK
  const [childMode, setChildMode] = useState(false);
  const [childIssue, setChildIssue] = useState(CHILD_MODE_ISSUES[0]);
  const [childImpacts, setChildImpacts] = useState([]);
  const [childLocation, setChildLocation] = useState(CHILD_LOCATIONS[0]);

  const [locationDetail, setLocationDetail] = useState('');
  const [linkedFacility, setLinkedFacility] = useState(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [studentInfo, setStudentInfo] = useState('');
  const [description, setDescription] = useState('');
  const [photoData, setPhotoData] = useState('');
  const [photoName, setPhotoName] = useState('');

  // Voice Note (Audio Evidence)
  const [audioEvidence, setAudioEvidence] = useState('');
  const [recordingAudio, setRecordingAudio] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecRef = useRef(null);
  const recTimerRef = useRef(null);
  const recChunksRef = useRef([]);

  const [isAnonymous, setIsAnonymous] = useState(true);
  const [guestReporterName, setGuestReporterName] = useState('');
  const [guestReceipt, setGuestReceipt] = useState(null);
  const [listening, setListening] = useState(false);
  const [dictationTarget, setDictationTarget] = useState(null);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [speechLang, setSpeechLang] = useState('id-ID');
  const [dictationError, setDictationError] = useState('');
  const [previousDescriptionBeforeDictation, setPreviousDescriptionBeforeDictation] = useState(null);
  const [readingBack, setReadingBack] = useState(false);
  const dictationRef = useRef(null);
  const descriptionInputRef = useRef(null);
  const sttSupported = isSttSupported();
  const ttsSupported = isTtsSupported();
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [draftRestoredAt, setDraftRestoredAt] = useState('');
  const [draftSavedAt, setDraftSavedAt] = useState('');
  const draftHydratedRef = useRef(false);

  function applyLinkedFacility(facility, silent = false) {
    if (!facility) return;
    setLinkedFacility(facility);
    setLocationDetail(facility.locationDetail || facility.name || '');
    if (facility.category && COMPLAINT_CATEGORIES.some((c) => c.id === facility.category)) {
      setCategory(facility.category);
    }
    if (facility.priorityRentan) {
      setNeedsPriorityAssistance(true);
      setVulnerableGroup(VULNERABLE_GROUPS[1].id);
    }
    if (!silent && onToast) {
      onToast(`Lokasi fasilitas "${facility.name}" (${facility.code}) berhasil ditautkan via QR.`);
    }
  }

  useEffect(() => {
    if (presetCategory) {
      setCategory(presetCategory);
    }
    if (presetRentan) {
      setVulnerableGroup(VULNERABLE_GROUPS[1].id);
      setNeedsPriorityAssistance(true);
    }
    if (presetFacility) {
      applyLinkedFacility(presetFacility, true);
    }
    if ((presetCategory || presetRentan || presetFacility) && onClearPreset) {
      onClearPreset();
    }
  }, [presetCategory, presetRentan, presetFacility]);

  useEffect(() => {
    let active = true;
    loadComplaintFormDraft()
      .then((saved) => {
        if (!active || !saved) return;
        const hasContent = Boolean(
          saved.description ||
            saved.locationDetail ||
            saved.studentInfo ||
            saved.photoData ||
            saved.audioEvidence ||
            saved.specialNeedNote
        );
        if (!hasContent) return;
        if (saved.category) setCategory(saved.category);
        if (saved.urgency) setUrgency(saved.urgency);
        if (saved.vulnerableGroup) setVulnerableGroup(saved.vulnerableGroup);
        if (typeof saved.needsPriorityAssistance === 'boolean') {
          setNeedsPriorityAssistance(saved.needsPriorityAssistance);
        }
        if (saved.disabilityType) setDisabilityType(saved.disabilityType);
        if (saved.specialNeedNote) setSpecialNeedNote(saved.specialNeedNote);
        if (saved.locationDetail) setLocationDetail(saved.locationDetail);
        if (saved.linkedFacility) setLinkedFacility(saved.linkedFacility);
        if (saved.studentInfo) setStudentInfo(saved.studentInfo);
        if (saved.description) setDescription(saved.description);
        if (saved.photoData) setPhotoData(saved.photoData);
        if (saved.photoName) setPhotoName(saved.photoName);
        if (saved.audioEvidence) setAudioEvidence(saved.audioEvidence);
        if (typeof saved.isAnonymous === 'boolean') setIsAnonymous(saved.isAnonymous);
        if (saved.guestReporterName) setGuestReporterName(saved.guestReporterName);
        setDraftRestoredAt(saved.saved_at || new Date().toISOString());
      })
      .catch(() => {})
      .finally(() => {
        if (active) draftHydratedRef.current = true;
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!draftHydratedRef.current) return undefined;
    const hasContent = Boolean(
      description.trim() ||
        locationDetail.trim() ||
        linkedFacility ||
        studentInfo.trim() ||
        photoData ||
        audioEvidence ||
        specialNeedNote.trim()
    );
    const timer = setTimeout(() => {
      if (!hasContent) {
        clearComplaintFormDraft().catch(() => {});
        setDraftSavedAt('');
        return;
      }
      saveComplaintFormDraft({
        category,
        urgency,
        vulnerableGroup,
        needsPriorityAssistance,
        disabilityType,
        specialNeedNote,
        locationDetail,
        linkedFacility,
        studentInfo,
        description,
        photoData,
        photoName,
        audioEvidence,
        isAnonymous,
        guestReporterName,
      })
        .then((saved) => setDraftSavedAt(saved?.saved_at || new Date().toISOString()))
        .catch(() => {});
    }, 450);
    return () => clearTimeout(timer);
  }, [
    category,
    urgency,
    vulnerableGroup,
    needsPriorityAssistance,
    disabilityType,
    specialNeedNote,
    locationDetail,
    linkedFacility,
    studentInfo,
    description,
    photoData,
    photoName,
    audioEvidence,
    isAnonymous,
    guestReporterName,
  ]);

  useEffect(() => {
    return () => {
      if (recTimerRef.current) clearInterval(recTimerRef.current);
      if (mediaRecRef.current && mediaRecRef.current.state === 'recording') {
        mediaRecRef.current.stop();
      }
      if (dictationRef.current) {
        dictationRef.current.abort();
        dictationRef.current = null;
      }
      stopSpeech();
    };
  }, []);

  const isGuestMode = !user;
  const usesFirestorePersistence = Boolean(
    user?.uid && user?.auth_provider === 'firebase_google' && isFirebaseWebConfigured()
  );

  function saveGuestTicketLocal(code, pin, cat) {
    try {
      const prev = JSON.parse(localStorage.getItem('monsa_guest_tickets') || '[]');
      const next = [{ ticket_code: code, pin, category: cat, saved_at: new Date().toLocaleDateString('id-ID') }, ...prev].slice(0, 10);
      localStorage.setItem('monsa_guest_tickets', JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  }

  function stopDictationSession() {
    if (dictationRef.current) {
      dictationRef.current.stop();
      dictationRef.current = null;
    }
    setListening(false);
    setDictationTarget(null);
    setInterimTranscript('');
  }

  function handleToggleReadback() {
    if (readingBack) {
      stopSpeech();
      setReadingBack(false);
      return;
    }
    const textToRead = description.trim();
    if (!textToRead) {
      onToast && onToast('Belum ada teks keluhan untuk dibacakan.', 'error');
      return;
    }
    if (listening) {
      stopDictationSession();
    }
    speakText(`Isi pengaduan Anda: ${textToRead}`, (active) => {
      setReadingBack(active);
    });
  }

  function handleUndoLastDictation() {
    if (previousDescriptionBeforeDictation === null) return;
    setDescription(previousDescriptionBeforeDictation);
    setPreviousDescriptionBeforeDictation(null);
    onToast && onToast('Hasil dikte suara terakhir dibatalkan.');
  }

  function handleToggleDictation(target = 'description') {
    setDictationError('');
    if (readingBack) {
      stopSpeech();
      setReadingBack(false);
    }

    if (listening && dictationTarget === target) {
      stopDictationSession();
      onToast && onToast('Dikte suara dihentikan.');
      return;
    }

    if (dictationRef.current) {
      dictationRef.current.abort();
      dictationRef.current = null;
    }

    if (recordingAudio) {
      stopVoiceNote();
    }

    const isContinuousTarget = target === 'description';
    const session = createDictationSession({
      lang: speechLang,
      continuous: isContinuousTarget,
      interimResults: true,
      autoRestart: isContinuousTarget,
      onStart: () => {
        setListening(true);
        setDictationTarget(target);
        setInterimTranscript('');
      },
      onInterim: (interim) => {
        setInterimTranscript(interim);
      },
      onFinal: (finalChunk) => {
        if (target === 'location') {
          setLocationDetail((prev) => formatDictatedText(prev, finalChunk));
        } else if (target === 'specialNeed') {
          setSpecialNeedNote((prev) => formatDictatedText(prev, finalChunk));
        } else {
          setDescription((prev) => {
            setPreviousDescriptionBeforeDictation(prev);
            return formatDictatedText(prev, finalChunk);
          });
        }
      },
      onError: (msg) => {
        setDictationError(msg);
        onToast && onToast(msg, 'error');
      },
      onEnd: () => {
        setListening(false);
        setDictationTarget(null);
        setInterimTranscript('');
        dictationRef.current = null;
      },
    });

    if (!session) return;
    dictationRef.current = session;
    const started = session.start();
    if (!started) {
      dictationRef.current = null;
      setListening(false);
      setDictationTarget(null);
    }
  }

  async function startVoiceNote() {
    if (listening) {
      stopDictationSession();
    }
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      onToast && onToast('Perekam suara (MediaRecorder) tidak didukung di browser/perangkat ini.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream);
      recChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recTimerRef.current) clearInterval(recTimerRef.current);
        setRecordingAudio(false);
        const blob = new Blob(recChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size > 520000) {
          onToast && onToast('Rekaman suara terlalu panjang (>500 KB). Mohon rekam lebih singkat (maks 35 detik).', 'error');
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          const dataUrl = String(reader.result || '');
          if (dataUrl.length > 740000) {
            onToast && onToast('Ukuran pesan suara melebihi batas 700 KB setelah dikodekan. Mohon rekam lebih singkat.', 'error');
            return;
          }
          setAudioEvidence(dataUrl);
          onToast && onToast('Pesan suara (Voice Note) siap dilampirkan!');
        };
        reader.readAsDataURL(blob);
      };
      mediaRecRef.current = recorder;
      recorder.start();
      setRecordingAudio(true);
      setRecordSeconds(0);
      recTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => {
          if (s + 1 >= 35) {
            recorder.stop();
            return 35;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      onToast && onToast('Izin mikrofon ditolak atau tidak tersedia di perangkat ini.', 'error');
    }
  }

  function stopVoiceNote() {
    if (mediaRecRef.current && mediaRecRef.current.state === 'recording') {
      mediaRecRef.current.stop();
    }
  }

  async function handlePhotoPick(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoData(compressed);
      setPhotoName(file.name);
      onToast && onToast('Foto bukti siap dilampirkan.');
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
      onToast && onToast(err.message, 'error');
    }
  }

  function toggleChildImpact(id) {
    setChildImpacts((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function resetFormFields() {
    setDescription('');
    setLocationDetail('');
    setLinkedFacility(null);
    setStudentInfo('');
    setPhotoData('');
    setPhotoName('');
    setAudioEvidence('');
    setDisabilityType('');
    setSpecialNeedNote('');
    setChildImpacts([]);
    setGuestReporterName('');
    setVulnerableGroup(VULNERABLE_GROUPS[0].id);
    setNeedsPriorityAssistance(false);
    setDraftRestoredAt('');
    setDraftSavedAt('');
    clearComplaintFormDraft().catch(() => {});
  }

  function handleChildEmergencySubmit() {
    const impactLabels = CHILD_IMPACTS.filter((im) => childImpacts.includes(im.id)).map((im) => im.label);
    const autoDesc =
      `[LAPOR DARURAT MODE ANAK] Kejadian: ${childIssue.id}. Lokasi: ${childLocation}.` +
      (impactLabels.length ? ` Dampak/Perasaan: ${impactLabels.join(', ')}.` : '') +
      (description.trim() ? ` Cerita tambahan: ${description.trim()}` : '');

    executeSubmit({
      category: childIssue.category,
      urgency: childIssue.urgency,
      vulnerable_group: 'Anak-Anak Membutuhkan Pendampingan Khusus',
      needs_priority_assistance: true,
      disability_type: disabilityType,
      special_need_note: specialNeedNote.trim(),
      child_mode: true,
      impact_tags: childImpacts,
      location_detail: childLocation,
      student_info: studentInfo || 'Pelapor Anak (Mode Ramah Siswa)',
      description: autoDesc,
      photo_data: photoData,
      audio_evidence: audioEvidence,
      is_anonymous: isAnonymous,
      ...(isGuestMode && !isAnonymous ? { reporter_name: guestReporterName.trim() } : {}),
    });
  }

  function requestSubmit(e) {
    e.preventDefault();
    if (!description.trim() && !audioEvidence) {
      setFeedback({ type: 'error', text: 'Mohon isi uraian kejadian atau rekam pesan suara terlebih dahulu.' });
      onToast && onToast('Isi uraian kejadian atau rekam pesan suara.', 'error');
      return;
    }
    const isVulnerableSelected = vulnerableGroup !== VULNERABLE_GROUPS[0].id;
    const isPriority = needsPriorityAssistance || isVulnerableSelected || Boolean(disabilityType);
    const offlineStorageLabel = usesFirestorePersistence ? 'Firestore Persistent Storage' : 'IndexedDB';
    setConfirmState({
      title: !isOnline
        ? `Simpan Pengaduan di Antrean Offline (${offlineStorageLabel})?`
        : isGuestMode
          ? 'Kirim Lapor Cepat Tanpa Akun?'
          : 'Konfirmasi Kirim Pengaduan',
      message:
        `Kategori: ${category}\n` +
        `Urgensi: ${urgency}${isPriority ? ' (Jalur Prioritas Inklusi/Rentan)' : ''}\n` +
        `Identitas: ${isAnonymous ? 'Anonim (Dilindungi UU PDP)' : isGuestMode ? (guestReporterName.trim() || 'Warga Sekolah (Lapor Cepat)') : user.full_name}\n\n` +
        `${!isOnline
          ? usesFirestorePersistence
            ? 'Perangkat sedang offline: pengaduan akan disimpan aman ke cache persisten Cloud Firestore dan otomatis tersinkronisasi saat koneksi internet kembali.'
            : 'Perangkat sedang offline: pengaduan (termasuk foto & suara) akan disimpan aman ke IndexedDB perangkat dan dikirim otomatis saat koneksi internet kembali.'
          : isGuestMode
            ? 'Setelah terkirim, Anda akan menerima Kode Tiket, PIN 6-Digit, & QR Lacak 1-Klik.'
            : 'Pastikan data sudah benar sebelum dikirim ke sekolah.'}`,
      confirmLabel: isOnline
        ? 'Ya, Kirim Pengaduan'
        : usesFirestorePersistence
          ? 'Ya, Simpan ke Antrean Firestore'
          : 'Ya, Simpan di IndexedDB',
      tone: 'primary',
      onConfirm: () => executeSubmit(),
    });
  }

  async function saveComplaintToIndexedDb(payload, reasonText = '') {
    const endpoint = isGuestMode ? '/api/complaints/guest' : '/api/complaints';
    const record = await enqueueOfflineComplaint({
      payload,
      endpoint,
      mode: isGuestMode ? 'guest' : 'authenticated',
      authorRole: user?.role || 'tamu',
      authorName: isAnonymous
        ? 'Anonim (UU PDP)'
        : user?.full_name || guestReporterName.trim() || 'Warga Sekolah',
    });
    resetFormFields();
    setConfirmState(null);
    setFeedback({
      type: 'offline',
      localTicketCode: record.local_ticket_code,
      text:
        reasonText ||
        `Perangkat sedang offline. Laporan ${record.local_ticket_code} (termasuk foto & pesan suara) tersimpan aman di database lokal IndexedDB dan akan disinkronkan otomatis saat sinyal internet kembali.`,
    });
    onToast && onToast(`Laporan ${record.local_ticket_code} tersimpan lokal di IndexedDB.`, 'success');
    onCreated && onCreated(null, { queuedOffline: true, record });
  }

  async function executeSubmit(overridePayload = null) {
    if (listening) {
      stopDictationSession();
    }
    const isVulnerableSelected = vulnerableGroup !== VULNERABLE_GROUPS[0].id;
    const payload = overridePayload || {
      category,
      urgency,
      vulnerable_group: isVulnerableSelected ? vulnerableGroup : '',
      needs_priority_assistance: needsPriorityAssistance || isVulnerableSelected || Boolean(disabilityType),
      disability_type: disabilityType,
      special_need_note: specialNeedNote.trim(),
      child_mode: childMode,
      impact_tags: childImpacts,
      location_detail: locationDetail,
      facility_code: linkedFacility?.code || '',
      facility_name: linkedFacility?.name || '',
      facility_building: linkedFacility?.building || '',
      equipment_tag: linkedFacility?.equipment || '',
      student_info: studentInfo,
      description: description.trim() || '[Lampiran Pesan Suara Pelapor]',
      photo_data: photoData,
      audio_evidence: audioEvidence,
      is_anonymous: isAnonymous,
      ...(isGuestMode && !isAnonymous ? { reporter_name: guestReporterName.trim() } : {}),
    };

    if (usesFirestorePersistence) {
      setSubmitting(true);
      setFeedback(null);
      setGuestReceipt(null);
      try {
        const res = await submitComplaintToFirestore({
          userId: user.uid,
          payload,
          reporterDisplayName: user.full_name || user.email || '',
        });
        resetFormFields();
        if (res.queuedOffline) {
          setFeedback({
            type: 'offline',
            localTicketCode: res.item.ticket_code,
            text: `Perangkat sedang offline atau jaringan lambat. Pengaduan ${res.item.ticket_code} telah disimpan aman di Firestore Persistent Storage dan akan disinkronkan otomatis ke Cloud saat koneksi kembali.`,
          });
          onToast &&
            onToast(
              `Tiket ${res.item.ticket_code} masuk antrean offline Firestore (otomatis sinkron saat online).`,
              'success'
            );
        } else {
          setFeedback({
            type: 'success',
            text: `Laporan terkirim ke Cloud Firestore! Kode Tiket: ${res.item.ticket_code} (Diteruskan ke ${res.item.routed_to}).`,
            notification: null,
          });
          onToast && onToast(`Pengaduan ${res.item.ticket_code} tersimpan di Cloud Firestore!`);
        }
        onCreated && onCreated(res.item, { queuedOffline: res.queuedOffline, engine: 'firestore' });
      } catch (err) {
        setFeedback({
          type: 'error',
          text: err?.message || 'Gagal menyimpan pengaduan ke penyimpanan persisten Firestore.',
        });
        onToast && onToast(err?.message || 'Gagal menyimpan pengaduan ke Firestore.', 'error');
      } finally {
        setSubmitting(false);
        setConfirmState(null);
      }
      return;
    }

    if (!isOnline) {
      setSubmitting(true);
      try {
        await saveComplaintToIndexedDb(payload);
      } catch (err) {
        setFeedback({ type: 'error', text: err?.message || 'Gagal menyimpan pengaduan ke IndexedDB lokal.' });
        onToast && onToast('Gagal menyimpan laporan offline.', 'error');
      } finally {
        setSubmitting(false);
        setConfirmState(null);
      }
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    setGuestReceipt(null);
    try {
      const endpoint = isGuestMode ? '/api/complaints/guest' : '/api/complaints';
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      resetFormFields();
      if (isGuestMode && res.guest_pin) {
        const code = res.guest_ticket_code || res.item.ticket_code;
        saveGuestTicketLocal(code, res.guest_pin, res.item.category);
        setGuestReceipt({
          ticket_code: code,
          pin: res.guest_pin,
          routed_to: res.item.routed_to,
          track_url: buildGuestTrackUrl(code, res.guest_pin),
        });
      }
      setFeedback({
        type: 'success',
        text: `Laporan terkirim! Kode Tiket: ${res.item.ticket_code} (Diteruskan ke ${res.item.routed_to}).`,
        notification: res.notification || null,
      });
      onToast && onToast(`Pengaduan ${res.item.ticket_code} berhasil dikirim!`);
      onCreated && onCreated(res.item);
    } catch (err) {
      if (isLikelyNetworkError(err)) {
        try {
          await saveComplaintToIndexedDb(
            payload,
            'Koneksi ke server sekolah terputus saat mengirim. Pengaduan otomatis dialihkan ke database lokal IndexedDB dan akan segera disinkronkan begitu jaringan stabil.'
          );
          return;
        } catch {
          // Fall through to error display
        }
      }
      setFeedback({ type: 'error', text: err.message });
      onToast && onToast(err.message, 'error');
    } finally {
      setSubmitting(false);
      setConfirmState(null);
    }
  }

  return (
    <div className="space-y-4">
      {onBackToDashboard && (
        <button
          type="button"
          onClick={onBackToDashboard}
          data-testid="form-back-to-dashboard-btn"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-extrabold text-[#0B2D52] hover:bg-slate-50 shadow-2xs transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Dashboard
        </button>
      )}

      <div className="bg-gradient-to-r from-[#0B2D52] to-[#0E7490] rounded-3xl p-4 text-white space-y-2.5">
        <div className="flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-cyan-200 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-bold text-sm">
              {tLabel(lang, 'formHeading')} — {school?.short_name || 'SDN Unggulan Mongisidi 1'}
            </h2>
            <p className="text-[11px] text-cyan-100 mt-1 leading-relaxed">
              Terintegrasi dengan standar PEKPPP Aspek 05 & Pelayanan Ramah Kelompok Rentan (Perwali Makassar No. 68/2021). Target respons maksimal {school?.sla_hours || 24} jam.
            </p>
          </div>
        </div>
        {isGuestMode && (
          <div className="bg-white/15 border border-white/25 rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-bold text-cyan-100 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 shrink-0" /> Mode Lapor Cepat Tanpa Akun aktif — langsung dapat QR Tiket & PIN 6-Digit!
            </span>
            <button
              type="button"
              onClick={onNeedAuth}
              className="px-2.5 py-1 rounded-xl bg-white text-[#0B2D52] font-extrabold text-[10px] inline-flex items-center gap-1"
            >
              <UserCircle2 className="w-3.5 h-3.5" /> Masuk Akun
            </button>
          </div>
        )}
      </div>

      {/* Kartu Inklusi: Input Pengaduan Suara ke Teks (Web Speech API) */}
      <div
        data-testid="inclusive-voice-hero-card"
        className={`rounded-3xl p-4 border-2 transition space-y-2.5 ${
          listening && dictationTarget === 'description'
            ? 'bg-rose-50/90 border-rose-400 shadow-sm'
            : 'bg-gradient-to-br from-cyan-50 via-white to-emerald-50/70 border-cyan-200'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                listening && dictationTarget === 'description'
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-[#0B2D52] text-white'
              }`}
            >
              <Mic className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-xs font-extrabold text-[#0B2D52]">
                  Lapor Tanpa Mengetik · Input Suara ke Teks (Inklusi)
                </h3>
                <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-900 border border-cyan-300">
                  Web Speech API
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Dirancang untuk memudahkan orang tua, lansia, dan penyandang disabilitas: cukup ucapkan keluhan Anda, sistem otomatis menuliskannya ke formulir. Ucapkan <em>&ldquo;titik&rdquo;</em>, <em>&ldquo;koma&rdquo;</em>, atau <em>&ldquo;baris baru&rdquo;</em> untuk tanda baca.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {sttSupported ? (
              <button
                type="button"
                data-testid="inclusive-voice-quick-btn"
                aria-pressed={listening && dictationTarget === 'description'}
                onClick={() => {
                  handleToggleDictation('description');
                  if (!listening) {
                    descriptionInputRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'center',
                    });
                  }
                }}
                className={`min-h-[48px] px-4 py-2.5 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 shadow-sm transition cursor-pointer ${
                  listening && dictationTarget === 'description'
                    ? 'bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-300'
                    : 'bg-[#0B2D52] hover:bg-[#0F4C75] text-white'
                }`}
              >
                {listening && dictationTarget === 'description' ? (
                  <>
                    <MicOff className="w-4 h-4 animate-pulse" /> Hentikan Dikte
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-amber-300" /> Bicara Sekarang
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={recordingAudio ? stopVoiceNote : startVoiceNote}
                className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
              >
                <AudioLines className="w-4 h-4" />
                {recordingAudio ? `Stop Rekaman (${recordSeconds}d)` : 'Rekam Pesan Suara'}
              </button>
            )}

            {ttsSupported && description.trim().length > 0 && (
              <button
                type="button"
                data-testid="inclusive-voice-readback-btn"
                onClick={handleToggleReadback}
                className={`min-h-[48px] px-3.5 py-2.5 rounded-2xl text-xs font-extrabold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                  readingBack
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white hover:bg-emerald-50 text-[#0B2D52] border-slate-300'
                }`}
              >
                {readingBack ? (
                  <>
                    <VolumeX className="w-4 h-4" /> Stop Baca
                  </>
                ) : (
                  <>
                    <Volume2 className="w-4 h-4 text-[#0E7490]" /> Dengarkan Ulang
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {listening && dictationTarget === 'description' && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-2xl bg-white border border-rose-200 px-3 py-2 text-[11px] text-rose-900 font-semibold"
          >
            {interimTranscript
              ? `Sedang menangkap ucapan: "${interimTranscript}"`
              : 'Mikrofon aktif… silakan ceritakan keluhan Anda dengan suara yang jelas.'}
          </div>
        )}
      </div>

      {/* Kartu Cepat Pemindai QR Fasilitas & Peralatan Sekolah */}
      <div
        data-testid="facility-qr-hero-card"
        className={`rounded-3xl p-4 border-2 transition space-y-2.5 ${
          linkedFacility
            ? 'bg-emerald-50/80 border-emerald-300'
            : 'bg-white border-slate-200 shadow-2xs'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                linkedFacility ? 'bg-emerald-600 text-white' : 'bg-cyan-50 text-[#0B2D52] border border-cyan-200'
              }`}
            >
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-xs font-extrabold text-[#0B2D52]">
                  {linkedFacility
                    ? 'Fasilitas Sekolah Tertaut via QR'
                    : 'Pindai QR Fasilitas & Peralatan Sekolah'}
                </h3>
                {linkedFacility && (
                  <span className="font-mono text-[9px] font-black px-2 py-0.5 rounded-full bg-emerald-200/80 text-emerald-950">
                    {linkedFacility.code}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed mt-0.5">
                {linkedFacility
                  ? `${linkedFacility.name}${linkedFacility.building ? ` · ${linkedFacility.building}` : ''}`
                  : 'Gunakan kamera untuk memindai stiker QR di ruang kelas, toilet, lab, atau peralatan agar lokasi & kategori laporan terisi otomatis.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="open-facility-qr-scanner-btn"
              onClick={() => setQrScannerOpen(true)}
              className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#0B2D52] hover:bg-[#0F4C75] text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-xs cursor-pointer transition"
            >
              <QrCode className="w-4 h-4 text-amber-300" />
              {linkedFacility ? 'Ganti / Pindai Ulang' : 'Pindai QR Kamera'}
            </button>
            {linkedFacility && (
              <button
                type="button"
                data-testid="unlink-facility-qr-btn"
                onClick={() => {
                  setLinkedFacility(null);
                  onToast && onToast('Tautan QR fasilitas dilepaskan.');
                }}
                aria-label="Lepas tautan QR fasilitas"
                className="min-w-[44px] min-h-[48px] rounded-2xl bg-white hover:bg-rose-50 border border-slate-300 text-rose-700 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Status Mode Offline Firestore Persistent Storage / IndexedDB & Auto-Draft */}
      {!isOnline && (
        <div
          role="status"
          data-testid="offline-indexeddb-form-banner"
          className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-3.5 text-xs text-amber-950 flex items-start gap-2.5"
        >
          <div className="w-8 h-8 rounded-2xl bg-amber-500/20 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
            <WifiOff className="w-4 h-4" />
          </div>
          <div className="space-y-0.5">
            <p className="font-extrabold flex items-center gap-1.5 flex-wrap">
              <span>
                {usesFirestorePersistence
                  ? 'Mode Offline Aktif · Antrean Persisten Cloud Firestore'
                  : 'Mode Offline Aktif · Penyimpanan Lokal IndexedDB'}
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-950 inline-flex items-center gap-1">
                <Database className="w-3 h-3" /> Siap Tanpa Internet
              </span>
            </p>
            <p className="text-[11px] text-amber-900 leading-relaxed">
              {usesFirestorePersistence ? (
                <>
                  Pengaduan yang dikirim tanpa internet langsung ditulis ke <strong>Firestore Persistent Storage</strong> perangkat Anda dan akan <strong>disinkronkan otomatis ke Cloud</strong> begitu koneksi internet kembali.
                </>
              ) : (
                <>
                  Guru dan orang tua tetap dapat mengisi formulir pengaduan lengkap (termasuk foto bukti &amp; pesan suara). Data tersimpan aman di <strong>IndexedDB</strong> perangkat dan otomatis terkirim ke server sekolah begitu koneksi kembali.
                </>
              )}
            </p>
          </div>
        </div>
      )}

      {(draftRestoredAt || draftSavedAt) && (
        <div
          data-testid="indexeddb-draft-indicator"
          className="bg-cyan-50/80 border border-cyan-200 rounded-2xl px-3.5 py-2 text-[11px] text-cyan-950 flex items-center justify-between gap-2 flex-wrap"
        >
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <Database className="w-3.5 h-3.5 text-[#0E7490] shrink-0" />
            {draftRestoredAt && !draftSavedAt
              ? 'Draft pengaduan Anda dipulihkan otomatis dari IndexedDB perangkat.'
              : 'Isian formulir tersimpan otomatis sebagai draft lokal di IndexedDB.'}
          </span>
          <button
            type="button"
            onClick={() => {
              resetFormFields();
              onToast && onToast('Draft lokal dihapus.');
            }}
            className="text-[10px] font-extrabold text-rose-700 hover:underline cursor-pointer"
          >
            Hapus Draft
          </button>
        </div>
      )}

      {firestorePendingWrites.length > 0 && (
        <div
          data-testid="firestore-pending-queue-panel"
          className="bg-white border-2 border-cyan-300 rounded-3xl p-4 space-y-2.5 shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-cyan-100 text-[#0B2D52] inline-flex items-center justify-center">
                <CloudUpload className="w-4 h-4" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-[#0B2D52]">
                  Antrean Offline Firestore Persistent Storage ({firestorePendingWrites.length})
                </p>
                <p className="text-[10px] text-slate-500">
                  {isOnline
                    ? 'Koneksi aktif — Firestore sedang menyinkronkan antrean otomatis ke Cloud…'
                    : 'Tersimpan aman di cache persisten Firestore · akan terkirim otomatis saat online.'}
                </p>
              </div>
            </div>
            <span className="text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
              {isOnline ? 'Menyinkronkan Cloud…' : 'Menunggu Sinyal'}
            </span>
          </div>
          <div className="space-y-1.5">
            {firestorePendingWrites.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl bg-cyan-50/60 border border-cyan-200 px-3 py-2 flex items-start justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-extrabold text-[#0B2D52]">{item.ticket_code}</span>
                    <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-amber-200/80 text-amber-950">
                      Antrean Offline Firestore
                    </span>
                  </div>
                  <p className="font-bold text-slate-800 truncate">{item.category || 'Pengaduan Sekolah'}</p>
                  <p className="text-[10px] text-slate-600 line-clamp-1">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {pendingOfflineItems.length > 0 && (
        <div
          data-testid="indexeddb-pending-queue-panel"
          className="bg-white border-2 border-amber-300 rounded-3xl p-4 space-y-2.5 shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-xl bg-amber-100 text-amber-800 inline-flex items-center justify-center">
                <CloudUpload className="w-4 h-4" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-[#0B2D52]">
                  Antrean Sinkronisasi Lokal IndexedDB ({pendingOfflineItems.length})
                </p>
                <p className="text-[10px] text-slate-500">
                  {isOnline
                    ? 'Koneksi tersedia — ketuk sinkronkan atau tunggu pengiriman otomatis.'
                    : 'Menunggu koneksi internet untuk mengirim laporan secara otomatis.'}
                </p>
              </div>
            </div>
            {isOnline && onSyncOffline && (
              <button
                type="button"
                disabled={isSyncingOffline}
                onClick={onSyncOffline}
                data-testid="indexeddb-sync-now-btn"
                className="px-3 py-1.5 rounded-xl bg-[#0B2D52] hover:bg-[#0F4C75] disabled:opacity-60 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingOffline ? 'animate-spin' : ''}`} />
                {isSyncingOffline ? 'Menyinkronkan…' : 'Sinkronkan Sekarang'}
              </button>
            )}
          </div>
          <div className="space-y-1.5">
            {pendingOfflineItems.map((item) => (
              <div
                key={item.local_id}
                className="rounded-2xl bg-amber-50/70 border border-amber-200 px-3 py-2 flex items-start justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono font-extrabold text-[#0B2D52]">
                      {item.local_ticket_code}
                    </span>
                    <span
                      className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${
                        item.sync_status === 'syncing'
                          ? 'bg-cyan-100 text-cyan-900'
                          : item.sync_status === 'error'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-200/80 text-amber-950'
                      }`}
                    >
                      {item.sync_status === 'syncing'
                        ? 'Mengirim…'
                        : item.sync_status === 'error'
                          ? 'Gagal Validasi'
                          : 'Menunggu Sinyal'}
                    </span>
                  </div>
                  <p className="font-bold text-slate-800 truncate">{item.payload?.category || 'Pengaduan Sekolah'}</p>
                  <p className="text-[10px] text-slate-600 line-clamp-1">
                    {item.payload?.description}
                  </p>
                  {item.last_error && (
                    <p className="text-[10px] text-rose-700 font-semibold">{item.last_error}</p>
                  )}
                </div>
                {onDeletePendingOffline && item.sync_status !== 'syncing' && (
                  <button
                    type="button"
                    onClick={() => onDeletePendingOffline(item.local_id)}
                    className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100 shrink-0 cursor-pointer"
                    aria-label={`Hapus antrean ${item.local_ticket_code}`}
                    title="Hapus dari antrean lokal"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Mode Anak & Tombol Lapor Darurat TPPK 1-Ketuk */}
      <div className={`rounded-3xl p-4 border-2 transition space-y-3 ${childMode ? 'bg-rose-50 border-rose-300' : 'bg-white border-rose-200'}`}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <Siren className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-extrabold text-rose-950 flex items-center gap-1.5">
                {tLabel(lang, 'formUrgentBtn')}
              </h3>
              <p className="text-[11px] text-rose-800">
                Khusus siswa SD atau pelapor darurat perundungan/kekerasan: pilih gambar, perasaan, lokasi, langsung terkirim tanpa mengetik panjang!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setChildMode(!childMode)}
            className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 inline-flex items-center gap-1.5 ${
              childMode ? 'bg-slate-800 text-white' : 'bg-rose-600 hover:bg-rose-700 text-white'
            }`}
          >
            <Baby className="w-4 h-4" /> {childMode ? 'Kembali Form Biasa' : 'Buka Mode Anak'}
          </button>
        </div>

        {childMode && (
          <div className="bg-white rounded-2xl p-3.5 border border-rose-200 space-y-3 text-xs">
            <div>
              <p className="font-extrabold text-slate-900 mb-2">1. Apa yang terjadi hari ini? (Sentuh satu kartu)</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {CHILD_MODE_ISSUES.map((ci) => (
                  <button
                    type="button"
                    key={ci.id}
                    onClick={() => setChildIssue(ci)}
                    className={`p-3 rounded-2xl border text-left transition ${
                      childIssue.id === ci.id
                        ? 'bg-rose-50 border-rose-600 ring-2 ring-rose-500'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="text-xl block mb-1">{ci.emoji}</span>
                    <span className="font-extrabold text-[11px] text-slate-900 leading-snug block">{ci.id}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="font-extrabold text-slate-900 mb-1.5">2. Bagaimana perasaanmu sekarang? (Boleh pilih lebih dari satu)</p>
              <div className="flex flex-wrap gap-1.5">
                {CHILD_IMPACTS.map((im) => {
                  const active = childImpacts.includes(im.id);
                  return (
                    <button
                      type="button"
                      key={im.id}
                      onClick={() => toggleChildImpact(im.id)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${
                        active ? 'bg-rose-600 text-white border-rose-600' : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {im.emoji} {im.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="font-extrabold text-slate-900 mb-1.5">3. Di mana kejadiannya?</p>
              <div className="flex flex-wrap gap-1.5">
                {CHILD_LOCATIONS.map((loc) => (
                  <button
                    type="button"
                    key={loc}
                    onClick={() => setChildLocation(loc)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border ${
                      childLocation === loc ? 'bg-[#0B2D52] text-white border-[#0B2D52]' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {loc}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-extrabold text-slate-900">4. Cerita tambahan (Opsional — bisa lewat suara)</p>
                {sttSupported && (
                  <button
                    type="button"
                    onClick={() => handleToggleDictation('child_note')}
                    data-testid="child-mode-voice-dictation-btn"
                    aria-pressed={listening && dictationTarget === 'child_note'}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                      listening && dictationTarget === 'child_note'
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-cyan-50 hover:bg-cyan-100 text-[#0B2D52] border border-cyan-200'
                    }`}
                  >
                    {listening && dictationTarget === 'child_note' ? (
                      <>
                        <Square className="w-3 h-3" /> Stop Dikte
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" /> Bicara Sekarang
                      </>
                    )}
                  </button>
                )}
              </div>
              {listening && dictationTarget === 'child_note' && (
                <p className="text-[11px] text-rose-700 font-semibold bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                  Mendengarkan suara… {interimTranscript ? `"${interimTranscript}"` : 'Silakan ceritakan kejadiannya.'}
                </p>
              )}
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ceritakan singkat atau ketuk Bicara Sekarang untuk mendikte..."
                className="w-full rounded-xl border border-rose-200 px-3 py-2 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleChildEmergencySubmit}
              className="w-full py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md"
            >
              <Siren className="w-4 h-4" />
              {submitting ? 'MENGIRIM SINYAL DARURAT...' : 'KIRIM DARURAT KE TIM TPPK SEKARANG (1-KETUK)'}
            </button>
          </div>
        )}
      </div>

      {/* Kartu Resi Lapor Cepat + QR Code + Tautan 1-Klik */}
      {guestReceipt && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-3xl p-4 space-y-3 text-xs">
          <p className="font-extrabold text-amber-950 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4 text-amber-700" /> Kartu Lacak Cepat (Tiket, PIN & QR Code 1-Klik)
          </p>
          <p className="text-[11px] text-amber-900">
            Simpan kartu ini atau kirim ke WhatsApp pribadi Anda. Pindai QR atau klik tautannya kapan saja untuk langsung melihat balasan sekolah tanpa mengetik ulang PIN:
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <QrCodeSvg value={guestReceipt.track_url} size={132} />
            <div className="flex-1 w-full space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white rounded-2xl p-2.5 border border-amber-200 text-center">
                  <p className="text-[10px] font-bold text-slate-500">KODE TIKET</p>
                  <p className="text-sm font-black font-mono text-[#0B2D52] mt-0.5">{guestReceipt.ticket_code}</p>
                </div>
                <div className="bg-white rounded-2xl p-2.5 border border-amber-200 text-center">
                  <p className="text-[10px] font-bold text-slate-500">PIN 6-DIGIT</p>
                  <p className="text-sm font-black font-mono text-emerald-700 mt-0.5">{guestReceipt.pin}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(guestReceipt.track_url);
                      onToast && onToast('Tautan Lacak 1-Klik berhasil disalin!');
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-950 font-bold text-[11px] inline-flex items-center gap-1.5"
                >
                  <Link2 className="w-3.5 h-3.5" /> Salin Tautan 1-Klik
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Kartu Lacak SI-PAKAINGE MONSA\nTiket: ${guestReceipt.ticket_code}\nPIN: ${guestReceipt.pin}\nBuka 1-Klik: ${guestReceipt.track_url}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Simpan ke WhatsApp Saya
                </a>
                <button
                  type="button"
                  onClick={() => {
                    const txt = `Tiket SI-PAKAINGE MONSA: ${guestReceipt.ticket_code} | PIN: ${guestReceipt.pin}`;
                    if (navigator.clipboard?.writeText) {
                      navigator.clipboard.writeText(txt);
                      onToast && onToast('Kode Tiket & PIN berhasil disalin.');
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 text-amber-950 font-bold text-[11px] inline-flex items-center gap-1.5"
                >
                  <Copy className="w-3.5 h-3.5" /> Salin PIN
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenGuestLink) {
                      onOpenGuestLink(guestReceipt.ticket_code, guestReceipt.pin);
                    } else if (onGoTrack) {
                      onGoTrack();
                    }
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#0B2D52] text-white font-bold text-[11px] inline-flex items-center gap-1.5"
                >
                  <ClipboardList className="w-3.5 h-3.5" /> Cek Balasan Langsung →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-2xl p-3.5 text-xs space-y-2 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : feedback.type === 'offline'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === 'offline' ? (
              <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
            ) : feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="font-medium leading-relaxed">{feedback.text}</span>
          </div>
          {feedback.notification && (
            <div className="flex flex-wrap gap-2 pt-1">
              <a
                href={feedback.notification.wa_link}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-xl bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Kirim Alert WA ke Guru Piket
              </a>
              <a
                href={feedback.notification.mailto_link}
                className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-[11px] font-bold flex items-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5" /> Kirim Salinan Email Sekolah
              </a>
              {onGoTrack && (
                <button
                  type="button"
                  onClick={onGoTrack}
                  className="px-3 py-1.5 rounded-xl bg-[#0B2D52] text-white text-[11px] font-bold flex items-center gap-1.5"
                >
                  <ClipboardList className="w-3.5 h-3.5" /> Lihat di Tab Pantau →
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <form onSubmit={requestSubmit} className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">1. Pilih Kategori Pengaduan</label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {COMPLAINT_CATEGORIES.map((cat) => (
              <button
                type="button"
                key={cat.id}
                onClick={() => setCategory(cat.id)}
                className={`text-left p-3 rounded-2xl border transition ${
                  category === cat.id
                    ? 'border-[#0B2D52] bg-cyan-50/70 ring-1 ring-[#0B2D52]'
                    : 'border-slate-200 bg-slate-50/60 hover:bg-slate-50'
                }`}
              >
                <p className="text-xs font-bold text-slate-900">{cat.id}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{cat.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Modul Prioritas Kelompok Rentan & Tag Kebutuhan Khusus Disabilitas (LAKSA+) */}
        <div className="bg-cyan-50/70 border border-cyan-200 rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-start gap-2">
            <Accessibility className="w-4 h-4 text-cyan-800 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-cyan-950">2. Prioritas Disabilitas, Lansia & Sekolah Inklusi (Perwali 68/2021 · LAKSA+)</p>
              <p className="text-[11px] text-cyan-800">
                Penyandang disabilitas, siswa inklusi, lansia, & ibu hamil langsung masuk Antrean Prioritas Inklusi dengan penyesuaian cara respon petugas.
              </p>
            </div>
          </div>

          <select
            value={vulnerableGroup}
            onChange={(e) => {
              const val = e.target.value;
              setVulnerableGroup(val);
              if (val !== VULNERABLE_GROUPS[0].id) setNeedsPriorityAssistance(true);
            }}
            className="w-full rounded-xl border border-cyan-200 px-3 py-2 text-xs bg-white font-medium text-slate-800"
          >
            {VULNERABLE_GROUPS.map((vg) => (
              <option key={vg.id} value={vg.id}>{vg.id} — {vg.desc}</option>
            ))}
          </select>

          <div>
            <p className="text-[11px] font-bold text-cyan-950 mb-1.5">Tag Kebutuhan Khusus (Opsional — Memicu Antrean Prioritas Inklusi):</p>
            <div className="flex flex-wrap gap-1.5">
              {DISABILITY_TYPES.map((dt) => {
                const active = disabilityType === dt.id;
                return (
                  <button
                    type="button"
                    key={dt.id}
                    onClick={() => {
                      const next = active ? '' : dt.id;
                      setDisabilityType(next);
                      if (next) setNeedsPriorityAssistance(true);
                    }}
                    className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border transition ${
                      active ? 'bg-[#0B2D52] text-white border-[#0B2D52]' : 'bg-white text-cyan-950 border-cyan-200 hover:bg-cyan-100'
                    }`}
                  >
                    {dt.label}
                  </button>
                );
              })}
            </div>
            {disabilityType && (
              <p className="text-[10px] text-emerald-800 font-semibold mt-1.5 bg-emerald-50 border border-emerald-200 rounded-xl px-2.5 py-1.5">
                Panduan untuk petugas: {DISABILITY_TYPES.find((d) => d.id === disabilityType)?.guidance}
              </p>
            )}
          </div>

          {(needsPriorityAssistance || disabilityType) && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-bold text-cyan-950">
                  Catatan Kebutuhan Pendampingan
                </label>
                {sttSupported && (
                  <button
                    type="button"
                    data-testid="special-need-voice-btn"
                    onClick={() => handleToggleDictation('specialNeed')}
                    aria-pressed={listening && dictationTarget === 'specialNeed'}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                      listening && dictationTarget === 'specialNeed'
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-white hover:bg-cyan-100 text-[#0B2D52] border border-cyan-300'
                    }`}
                  >
                    {listening && dictationTarget === 'specialNeed' ? (
                      <>
                        <Square className="w-2.5 h-2.5" /> Stop
                      </>
                    ) : (
                      <>
                        <Mic className="w-3 h-3" /> Dikte
                      </>
                    )}
                  </button>
                )}
              </div>
              <input
                type="text"
                value={specialNeedNote}
                onChange={(e) => setSpecialNeedNote(e.target.value)}
                placeholder="Catatan kebutuhan pendampingan (mis. balas via WA teks / perlu kursi roda di gerbang)"
                className="w-full rounded-xl border border-cyan-200 px-3 py-1.5 text-xs bg-white"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs text-cyan-950 font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={needsPriorityAssistance}
              onChange={(e) => setNeedsPriorityAssistance(e.target.checked)}
              className="rounded border-cyan-400 text-cyan-800"
            />
            Aktifkan Jalur Prioritas Tanpa Antre & Pendampingan Khusus
          </label>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-2">3. Tingkat Mendesak</label>
          <div className="grid grid-cols-3 gap-2">
            {URGENCIES.map((u) => (
              <button
                type="button"
                key={u.id}
                onClick={() => setUrgency(u.id)}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition ${
                  urgency === u.id ? u.color + ' ring-2 ring-offset-1 ring-slate-400' : 'bg-white border-slate-200 text-slate-500'
                }`}
              >
                {u.id}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
              <label className="block text-xs font-bold text-slate-700">Lokasi / Ruang Kelas (Opsional)</label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setQrScannerOpen(true)}
                  data-testid="location-qr-scan-btn"
                  aria-label="Pindai QR lokasi fasilitas atau peralatan"
                  className="px-2 py-0.5 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer transition bg-[#0B2D52] hover:bg-[#0F4C75] text-white"
                >
                  <QrCode className="w-3 h-3 text-amber-300" /> Pindai QR
                </button>
                {sttSupported && (
                  <button
                    type="button"
                    onClick={() => handleToggleDictation('location')}
                    data-testid="location-voice-dictation-btn"
                    aria-label="Dikte lokasi kejadian dengan suara"
                    aria-pressed={listening && dictationTarget === 'location'}
                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer transition ${
                      listening && dictationTarget === 'location'
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-cyan-50 hover:bg-cyan-100 text-[#0B2D52] border border-cyan-200'
                    }`}
                  >
                    {listening && dictationTarget === 'location' ? (
                      <>
                        <Square className="w-2.5 h-2.5" /> Stop
                      </>
                    ) : (
                      <>
                        <Mic className="w-3 h-3" /> Dikte
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
            <input
              type="text"
              value={locationDetail}
              onChange={(e) => setLocationDetail(e.target.value)}
              data-testid="complaint-location-input"
              placeholder="Contoh: Kelas 4B, Toilet Disabilitas, Loket TU"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-600"
            />
            {linkedFacility && (
              <div
                data-testid="linked-facility-inline-badge"
                className="mt-1.5 rounded-xl bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 text-[10px] text-emerald-950 space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-emerald-700 shrink-0" />
                    {linkedFacility.name} ({linkedFacility.code})
                  </span>
                  <button
                    type="button"
                    onClick={() => setLinkedFacility(null)}
                    className="text-rose-700 font-bold hover:underline cursor-pointer"
                  >
                    Lepas
                  </button>
                </div>
                {linkedFacility.equipment && (
                  <p className="text-emerald-900 inline-flex items-start gap-1">
                    <Wrench className="w-3 h-3 shrink-0 mt-0.5 text-emerald-700" />
                    <span>{linkedFacility.equipment}</span>
                  </p>
                )}
              </div>
            )}
            {listening && dictationTarget === 'location' && (
              <p className="mt-1 text-[10px] font-semibold text-rose-700">
                Mendengarkan lokasi… {interimTranscript ? `"${interimTranscript}"` : 'Sebutkan ruang/lokasi.'}
              </p>
            )}
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Kelas / Info Siswa (Opsional)</label>
            <input
              type="text"
              value={studentInfo}
              onChange={(e) => setStudentInfo(e.target.value)}
              placeholder="Contoh: Kelas 3A (atau kosongkan)"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-600"
            />
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                4. Ceritakan Kejadian (Ketik atau Dikte Suara Langsung)
              </label>
              <p className="text-[10px] text-slate-500">
                Orang tua dapat mendiktekan keluhan secara langsung — ucapan otomatis diubah menjadi teks.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {sttSupported && (
                <>
                  <label className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-slate-600">
                    <Languages className="w-3 h-3 text-cyan-700" />
                    <select
                      aria-label="Bahasa pengenal suara"
                      data-testid="voice-dictation-lang-select"
                      value={speechLang}
                      disabled={listening}
                      onChange={(e) => setSpeechLang(e.target.value)}
                      className="bg-transparent text-[10px] font-bold text-slate-700 focus:outline-none cursor-pointer disabled:opacity-60"
                    >
                      {SPEECH_LANGUAGES.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleToggleDictation('description')}
                    data-testid="voice-dictation-toggle-btn"
                    aria-pressed={listening && dictationTarget === 'description'}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition shadow-2xs ${
                      listening && dictationTarget === 'description'
                        ? 'bg-rose-600 hover:bg-rose-700 text-white ring-2 ring-rose-300'
                        : 'bg-[#0B2D52] hover:bg-[#0F4C75] text-white'
                    }`}
                  >
                    {listening && dictationTarget === 'description' ? (
                      <>
                        <MicOff className="w-3.5 h-3.5 animate-pulse" /> Hentikan Dikte
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" /> Dikte Suara → Teks
                      </>
                    )}
                  </button>
                </>
              )}
              {!recordingAudio ? (
                <button
                  type="button"
                  onClick={startVoiceNote}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 cursor-pointer"
                >
                  <AudioLines className="w-3.5 h-3.5" /> Rekam Voice Note
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopVoiceNote}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 bg-rose-600 text-white animate-pulse cursor-pointer"
                >
                  <Square className="w-3 h-3" /> Stop ({recordSeconds}d / 35d)
                </button>
              )}
            </div>
          </div>

          {listening && dictationTarget === 'description' && (
            <div
              data-testid="voice-dictation-live-panel"
              role="status"
              aria-live="polite"
              className="mb-2 rounded-2xl border border-rose-300 bg-rose-50/90 px-3.5 py-2.5 text-xs space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-rose-900 font-extrabold">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-600" />
                  </span>
                  <span>Mikrofon Aktif — Silakan diktekan keluhan Anda ({speechLang})</span>
                </div>
                <button
                  type="button"
                  onClick={stopDictationSession}
                  data-testid="voice-dictation-stop-inline-btn"
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Square className="w-2.5 h-2.5" /> Selesai Bicara
                </button>
              </div>
              <p className="text-[11px] text-rose-800 italic leading-relaxed">
                {interimTranscript
                  ? `Teks sementara: "${interimTranscript}"`
                  : 'Mendengarkan suara Anda… Kata yang diucapkan akan otomatis masuk ke kotak uraian di bawah.'}
              </p>
            </div>
          )}

          {!sttSupported && (
            <div
              data-testid="voice-dictation-status-note"
              className="mb-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 flex items-center gap-2"
            >
              <MicOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>
                Browser ini belum mendukung Web Speech API (Dikte Suara → Teks). Gunakan Google Chrome/Edge/Android, atau ketuk{' '}
                <strong>Rekam Voice Note</strong> untuk melampirkan rekaman suara.
              </span>
            </div>
          )}

          {dictationError && (
            <div
              data-testid="voice-dictation-error-banner"
              role="alert"
              className="mb-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800 flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {dictationError}
              </span>
              <button
                type="button"
                onClick={() => setDictationError('')}
                className="text-[10px] font-extrabold text-rose-700 underline shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          <textarea
            ref={descriptionInputRef}
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            data-testid="complaint-description-textarea"
            placeholder="Tuliskan kronologi, atau ketuk 'Dikte Suara → Teks' untuk mendiktekan keluhan langsung lewat mikrofon..."
            className={`w-full rounded-2xl border px-3.5 py-2.5 text-xs focus:outline-none focus:ring-2 transition ${
              listening && dictationTarget === 'description'
                ? 'border-rose-400 bg-rose-50/20 focus:ring-rose-500'
                : 'border-slate-200 focus:ring-cyan-600'
            }`}
          />
          {(previousDescriptionBeforeDictation !== null || (ttsSupported && description.trim())) && (
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px]">
              <span className="text-slate-500">
                Tips dikte: ucapkan <strong>&ldquo;titik&rdquo;</strong>, <strong>&ldquo;koma&rdquo;</strong>, atau <strong>&ldquo;baris baru&rdquo;</strong>.
              </span>
              <div className="flex items-center gap-1.5">
                {previousDescriptionBeforeDictation !== null && (
                  <button
                    type="button"
                    data-testid="voice-dictation-undo-btn"
                    onClick={handleUndoLastDictation}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Undo2 className="w-3 h-3" /> Urungkan Dikte Terakhir
                  </button>
                )}
                {ttsSupported && description.trim() && (
                  <button
                    type="button"
                    data-testid="voice-dictation-readback-inline-btn"
                    onClick={handleToggleReadback}
                    className="px-2.5 py-1 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-[#0B2D52] border border-cyan-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {readingBack ? (
                      <>
                        <VolumeX className="w-3 h-3" /> Hentikan Suara
                      </>
                    ) : (
                      <>
                        <Volume2 className="w-3 h-3" /> Bacakan Uraian
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}
          {audioEvidence && (
            <div className="mt-2 bg-amber-50 border border-amber-200 rounded-2xl p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex-1 min-w-[180px]">
                <p className="text-[10px] font-bold text-amber-950 mb-1">Lampiran Pesan Suara (Voice Note) Siap Dikirim:</p>
                <audio controls src={audioEvidence} className="w-full h-8" />
              </div>
              <button
                type="button"
                onClick={() => setAudioEvidence('')}
                className="p-2 rounded-xl text-rose-700 hover:bg-rose-100"
                aria-label="Hapus pesan suara"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Unggah Foto Bukti (Opsional, Kompresi Otomatis di Perangkat) */}
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-cyan-700" /> 5. Lampirkan Foto Bukti (Opsional)
              </p>
              <p className="text-[11px] text-slate-500">
                Cocok untuk laporan fasilitas rusak, kebersihan, atau dokumen. Dikompresi otomatis agar hemat kuota.
              </p>
            </div>
            <label className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer hover:bg-slate-100 shrink-0">
              Pilih Foto / Kamera
              <input type="file" accept="image/*" onChange={handlePhotoPick} className="hidden" />
            </label>
          </div>
          {photoData && (
            <div className="flex items-center justify-between gap-3 bg-white p-2 rounded-xl border border-slate-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <img src={photoData} alt="Pratinjau foto bukti" className="w-14 h-14 object-cover rounded-lg border border-slate-200 shrink-0" />
                <span className="text-[11px] font-semibold text-slate-700 truncate">{photoName || 'Foto bukti siap dikirim'}</span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setConfirmState({
                    title: 'Hapus Foto Bukti?',
                    message: 'Foto lampiran yang sudah dipilih akan dihapus dari formulir ini.',
                    confirmLabel: 'Ya, Hapus Foto',
                    tone: 'danger',
                    onConfirm: () => {
                      setPhotoData('');
                      setPhotoName('');
                      setConfirmState(null);
                      onToast && onToast('Foto bukti dihapus.');
                    },
                  })
                }
                className="p-2 rounded-xl text-rose-600 hover:bg-rose-50"
                aria-label="Hapus foto"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-slate-800">Sembunyikan Identitas (Anonim)</p>
              <p className="text-[11px] text-slate-500">Nama pelapor disamarkan sesuai UU PDP No. 27/2022</p>
            </div>
            <button
              type="button"
              onClick={() => setIsAnonymous(!isAnonymous)}
              className={`w-12 h-7 rounded-full p-1 transition ${isAnonymous ? 'bg-emerald-600' : 'bg-slate-300'}`}
            >
              <div className={`w-5 h-5 rounded-full bg-white shadow transition ${isAnonymous ? 'translate-x-5' : ''}`} />
            </button>
          </div>
          {isGuestMode && !isAnonymous && (
            <input
              type="text"
              value={guestReporterName}
              onChange={(e) => setGuestReporterName(e.target.value)}
              placeholder="Nama Pelapor (opsional, mis. Wali Murid Kelas 4)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
            />
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          data-testid="complaint-form-submit-btn"
          className="w-full py-3 rounded-2xl bg-[#0B2D52] hover:bg-[#092341] text-white font-bold text-xs flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer"
        >
          {isOnline ? <Send className="w-4 h-4" /> : <Database className="w-4 h-4" />}
          {submitting
            ? isOnline
              ? 'Mengirim Pengaduan...'
              : usesFirestorePersistence
                ? 'Menyimpan ke Antrean Firestore...'
                : 'Menyimpan ke IndexedDB...'
            : isOnline
              ? tLabel(lang, 'formSubmit')
              : usesFirestorePersistence
                ? 'Simpan Offline (Firestore · Otomatis Sinkron)'
                : 'Simpan Offline (IndexedDB · Otomatis Sinkron)'}
        </button>
      </form>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        tone={confirmState?.tone}
        loading={submitting}
        onConfirm={() => confirmState?.onConfirm && confirmState.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      <FacilityQrScannerModal
        open={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onFacilityDetected={(facility) => applyLinkedFacility(facility)}
        onToast={onToast}
      />
    </div>
  );
}
