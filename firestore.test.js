const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

test("Unauthenticated user: denied all reads and writes", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const now = new Date(Date.now() - 1000);

  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(
    unauthDb.collection("users").doc(ALICE_UID).collection("complaints").get()
  );
  await assertFails(
    unauthDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .doc("cmp_1")
      .set({
        userId: ALICE_UID,
        ticketCode: "ADU-CLOUD-001",
        category: "Fasilitas Kelas / Toilet / Kantin",
        urgency: "Penting",
        locationDetail: "Toilet Lantai 1",
        description: "Kunci pintu rusak perlu segera diperbaiki.",
        status: "Diterima",
        anonymousReport: false,
        priorityRentan: false,
        createdAt: now,
        updatedAt: now,
      })
  );
});

test("UserProfile: owner create & partial update succeed, cross-user & ghost fields fail", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      displayName: "Ibu Kartini",
      email: "kartini@example.com",
      roleLabel: "Orang Tua / Wali",
      createdAt: created,
      updatedAt: created,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      displayName: "Ibu Kartini (Wali IV-A)",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Reject future timestamp
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      displayName: "Future Time",
      updatedAt: new Date(Date.now() + 60000),
    })
  );

  // Reject ghost field (shadow update)
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      isAdmin: true,
      updatedAt: new Date(Date.now() - 500),
    })
  );

  // Reject cross-user read and root list
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(aliceDb.collection("users").get());
});

test("CloudComplaint: Kotlin create, list, status update & terminal lock work; invalid payloads fail", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 10000);

  const complaintRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("complaints")
    .doc("cmp_001");

  // Valid create with full LAKSA+ schema & UU PDP anonymity (no reporterName, no @DocumentId id)
  await assertSucceeds(
    complaintRef.set({
      userId: ALICE_UID,
      ticketCode: "ADU-MONSA-101",
      category: "Perundungan / Bullying (TPPK)",
      urgency: "Darurat Anak",
      locationDetail: "Selasar Kelas IV",
      studentInfo: "Kelas IV-A",
      description: "Mohon pendampingan guru piket untuk siswa kelas IV.",
      status: "Diterima",
      anonymousReport: true,
      priorityRentan: true,
      vulnerableGroup: "Penyandang Disabilitas / Siswa Inklusi",
      disabilityType: "Disabilitas Intelektual / Inklusi",
      specialNeedNote: "Mohon balas lewat pesan teks WA dan didampingi guru inklusi.",
      routedTo: "Tim TPPK & Kepala Sekolah",
      createdAt: created,
      updatedAt: created,
    })
  );

  // Valid non-anonymous create with reporterName
  await assertSucceeds(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .doc("cmp_named")
      .set({
        userId: ALICE_UID,
        ticketCode: "ADU-MONSA-103",
        category: "Fasilitas Kelas / Toilet / Kantin",
        urgency: "Penting",
        locationDetail: "Toilet Inklusi Lantai 1",
        studentInfo: "Kelas III-B",
        description: "Pegangan tangan di toilet disabilitas perlu dikencangkan.",
        status: "Diterima",
        anonymousReport: false,
        reporterName: "Ibu Kartini",
        priorityRentan: true,
        vulnerableGroup: "Penyandang Disabilitas / Siswa Inklusi",
        disabilityType: "Disabilitas Fisik / Kursi Roda",
        routedTo: "Tim Sarpras & K3 Sekolah",
        createdAt: created,
        updatedAt: created,
      })
  );

  // Reject reporterName when anonymousReport is true (UU PDP privacy invariant)
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .doc("cmp_anon_leak")
      .set({
        userId: ALICE_UID,
        ticketCode: "ADU-MONSA-104",
        category: "Saran & Aspirasi Sekolah",
        urgency: "Biasa",
        locationDetail: "Loket TU",
        description: "Laporan anonim tidak boleh menyertakan nama pelapor.",
        status: "Diterima",
        anonymousReport: true,
        reporterName: "Nama Bocor",
        priorityRentan: false,
        createdAt: created,
        updatedAt: created,
      })
  );

  // Owner list & Firestore status-filtered queries (Menunggu, Diproses, Selesai) succeed
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("complaints").get()
  );
  await assertSucceeds(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .where("status", "==", "Diterima")
      .get()
  );
  await assertSucceeds(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .where("status", "in", ["Diverifikasi Piket/TPPK", "Ditangani TPPK/Kepsek"])
      .get()
  );
  await assertSucceeds(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .where("status", "==", "Selesai")
      .get()
  );

  // Reject `@DocumentId` id field on create
  await assertFails(
    aliceDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .doc("cmp_002")
      .set({
        id: "cmp_002",
        userId: ALICE_UID,
        ticketCode: "ADU-MONSA-102",
        category: "Saran & Aspirasi Sekolah",
        urgency: "Biasa",
        locationDetail: "Halaman Sekolah",
        description: "Penambahan bangku taman untuk ruang tunggu orang tua.",
        status: "Diterima",
        anonymousReport: false,
        priorityRentan: false,
        createdAt: created,
        updatedAt: created,
      })
  );

  // Valid workflow status transition: Diterima (Menunggu) -> Ditangani TPPK/Kepsek (Diproses) -> Selesai
  await assertSucceeds(
    complaintRef.update({
      status: "Ditangani TPPK/Kepsek",
      updatedAt: new Date(Date.now() - 3000),
    })
  );

  await assertSucceeds(
    complaintRef.update({
      status: "Selesai",
      updatedAt: new Date(Date.now() - 2000),
    })
  );

  // Terminal state lock: once Selesai, cannot be updated further
  await assertFails(
    complaintRef.update({
      status: "Diterima",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Cross-user access denied
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("complaints").get()
  );
  await assertFails(
    bobDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .doc("cmp_001")
      .get()
  );
});

test("GeminiChatMessage: owner create, list & delete succeed; update & cross-user fail", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 5000);

  const msgRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("chatMessages")
    .doc("msg_001");

  await assertSucceeds(
    msgRef.set({
      userId: ALICE_UID,
      sender: "user",
      text: "Bagaimana alur pengaduan ramah kelompok rentan di SDN Mongisidi 1?",
      modelUsed: "gemini-3.8-flash",
      createdAt: created,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("chatMessages").get()
  );

  // Immutable chat messages cannot be edited
  await assertFails(msgRef.update({ text: "Edited message" }));

  // Cross-user read denied
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("chatMessages").get()
  );

  // Owner can clear history
  await assertSucceeds(msgRef.delete());
});

test("StatusNotification: owner create, list, mark-read & delete succeed; content tamper & cross-user fail", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const created = new Date(Date.now() - 5000);

  const notifRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("notifications")
    .doc("notif_001");

  // Valid create (read must start false)
  await assertSucceeds(
    notifRef.set({
      userId: ALICE_UID,
      complaintId: "cmp_001",
      ticketCode: "ADU-MONSA-101",
      category: "Perundungan / Bullying (TPPK)",
      previousStatus: "Diterima",
      newStatus: "Ditangani TPPK/Kepsek",
      title: "Status Pengaduan Diperbarui",
      message: "Tiket ADU-MONSA-101 berubah dari Diterima menjadi Ditangani TPPK/Kepsek.",
      read: false,
      createdAt: created,
    })
  );

  // Owner list succeeds
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).collection("notifications").get()
  );

  // Reject tampering message text on update
  await assertFails(
    notifRef.update({
      message: "Pesan dipalsukan",
      read: true,
      readAt: new Date(Date.now() - 1000),
    })
  );

  // Valid mark-as-read update
  await assertSucceeds(
    notifRef.update({
      read: true,
      readAt: new Date(Date.now() - 1000),
    })
  );

  // Cross-user read and write denied
  await assertFails(
    bobDb.collection("users").doc(ALICE_UID).collection("notifications").get()
  );
  await assertFails(
    bobDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("notifications")
      .doc("notif_001")
      .delete()
  );

  // Owner can delete notification
  await assertSucceeds(notifRef.delete());
});

test("School Admin RBAC: verified admin monitors all complaints via collectionGroup; regular users cannot escalate", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID).firestore();
  const bobDb = testEnv.authenticatedContext(BOB_UID).firestore();
  const adminDb = testEnv
    .authenticatedContext("admin_uid_001", {
      email: "amhyer21091993@gmail.com",
      email_verified: true,
    })
    .firestore();
  const created = new Date(Date.now() - 10000);

  // Regular user cannot self-assign admin role on create
  await assertFails(
    bobDb.collection("users").doc(BOB_UID).set({
      userId: BOB_UID,
      displayName: "Bob",
      role: "admin",
      roleLabel: "Admin Palsu",
      createdAt: created,
      updatedAt: created,
    })
  );

  // Alice creates a complaint
  const aliceComplaint = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("complaints")
    .doc("cmp_school_01");

  await assertSucceeds(
    aliceComplaint.set({
      userId: ALICE_UID,
      ticketCode: "ADU-MONSA-901",
      category: "Fasilitas Kelas / Toilet / Kantin",
      urgency: "Penting",
      locationDetail: "Ruang UKS",
      description: "Lampu ruang UKS padam perlu penggantian segera.",
      status: "Diterima",
      anonymousReport: false,
      priorityRentan: false,
      createdAt: created,
      updatedAt: created,
    })
  );

  // Regular user Bob cannot run collectionGroup query across all complaints
  await assertFails(bobDb.collectionGroup("complaints").get());

  // Verified school admin can monitor all complaints via collectionGroup
  await assertSucceeds(adminDb.collectionGroup("complaints").get());

  // Verified school admin can advance complaint status
  await assertSucceeds(
    adminDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .doc("cmp_school_01")
      .update({
        status: "Ditangani TPPK/Kepsek",
        updatedAt: new Date(Date.now() - 1000),
      })
  );
});

test("School Staff Roles RBAC: Admin assigns Kepala Sekolah & Guru; staff monitor & update complaints but cannot manage roles or delete", async () => {
  const aliceDb = testEnv.authenticatedContext(ALICE_UID, {
    email: "orangtua@example.com",
    email_verified: true,
  }).firestore();
  const adminDb = testEnv
    .authenticatedContext("admin_uid_001", {
      email: "amhyer21091993@gmail.com",
      email_verified: true,
    })
    .firestore();
  const kepsekEmail = "kepsek@sdnungmongisidi1.sch.id";
  const guruEmail = "guru.tppk@sdnungmongisidi1.sch.id";
  const kepsekDb = testEnv
    .authenticatedContext("kepsek_uid_001", {
      email: kepsekEmail,
      email_verified: true,
    })
    .firestore();
  const guruDb = testEnv
    .authenticatedContext("guru_uid_001", {
      email: guruEmail,
      email_verified: true,
    })
    .firestore();
  const created = new Date(Date.now() - 10000);

  // Regular parent cannot assign themselves a staff role
  await assertFails(
    aliceDb.collection("schoolStaffRoles").doc("orangtua@example.com").set({
      email: "orangtua@example.com",
      displayName: "Orang Tua Palsu",
      role: "guru",
      createdAt: created,
      updatedAt: created,
    })
  );

  // Admin registers Kepala Sekolah and Guru/TPPK
  await assertSucceeds(
    adminDb.collection("schoolStaffRoles").doc(kepsekEmail).set({
      email: kepsekEmail,
      displayName: "Andi Windayani, S.Pd., M.Pd.",
      role: "kepala_sekolah",
      unitLabel: "Pimpinan Sekolah",
      assignedByEmail: "amhyer21091993@gmail.com",
      createdAt: created,
      updatedAt: created,
    })
  );
  await assertSucceeds(
    adminDb.collection("schoolStaffRoles").doc(guruEmail).set({
      email: guruEmail,
      displayName: "Budi Santoso, S.Pd.",
      role: "guru",
      unitLabel: "Tim TPPK & Wali Kelas IV-A",
      assignedByEmail: "amhyer21091993@gmail.com",
      createdAt: created,
      updatedAt: created,
    })
  );

  // Staff member can read their own role document, but cannot list all staff roles or read someone else's
  await assertSucceeds(kepsekDb.collection("schoolStaffRoles").doc(kepsekEmail).get());
  await assertSucceeds(guruDb.collection("schoolStaffRoles").doc(guruEmail).get());
  await assertFails(kepsekDb.collection("schoolStaffRoles").get());
  await assertFails(guruDb.collection("schoolStaffRoles").doc(kepsekEmail).get());

  // Kepala Sekolah & Guru cannot create or modify staff role assignments
  await assertFails(
    kepsekDb.collection("schoolStaffRoles").doc("baru@example.com").set({
      email: "baru@example.com",
      displayName: "Baru",
      role: "admin",
      createdAt: created,
      updatedAt: created,
    })
  );

  // Alice creates a complaint
  const cmpRef = aliceDb
    .collection("users")
    .doc(ALICE_UID)
    .collection("complaints")
    .doc("cmp_staff_01");
  await assertSucceeds(
    cmpRef.set({
      userId: ALICE_UID,
      ticketCode: "ADU-MONSA-888",
      category: "Perundungan / Bullying (TPPK)",
      urgency: "Darurat Anak",
      locationDetail: "Selasar Kelas V",
      description: "Mohon pendampingan segera oleh tim TPPK sekolah.",
      status: "Diterima",
      anonymousReport: true,
      priorityRentan: false,
      createdAt: created,
      updatedAt: created,
    })
  );

  // Both Kepala Sekolah and Guru/TPPK can read all complaints via collectionGroup
  await assertSucceeds(kepsekDb.collectionGroup("complaints").get());
  await assertSucceeds(guruDb.collectionGroup("complaints").get());

  // Parent cannot forge a staffResponse on their own complaint
  await assertFails(
    cmpRef.update({
      staffResponse: "Balasan palsu dari pelapor",
      respondedByName: "Kepsek Palsu",
      respondedByRole: "Kepala Sekolah",
      respondedAt: new Date(Date.now() - 5000),
      updatedAt: new Date(Date.now() - 5000),
    })
  );

  // Guru/TPPK can advance status and attach an official follow-up response
  await assertSucceeds(
    guruDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .doc("cmp_staff_01")
      .update({
        status: "Diverifikasi Piket/TPPK",
        staffResponse: "Laporan diterima Tim TPPK. Wali kelas & konselor segera menemui siswa.",
        respondedByName: "Budi Santoso, S.Pd.",
        respondedByRole: "Guru / Tim TPPK",
        respondedAt: new Date(Date.now() - 4000),
        updatedAt: new Date(Date.now() - 4000),
      })
  );

  // Kepala Sekolah can provide final follow-up reply, mark Selesai, and notify reporter
  await assertSucceeds(
    kepsekDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .doc("cmp_staff_01")
      .update({
        status: "Selesai",
        staffResponse: "Mediasi selesai dilakukan bersama orang tua & tim TPPK. Terima kasih atas laporannya.",
        respondedByName: "Andi Windayani, S.Pd., M.Pd.",
        respondedByRole: "Kepala Sekolah",
        respondedAt: new Date(Date.now() - 2000),
        updatedAt: new Date(Date.now() - 2000),
      })
  );
  await assertSucceeds(
    kepsekDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("notifications")
      .doc("notif_staff_reply_01")
      .set({
        userId: ALICE_UID,
        complaintId: "cmp_staff_01",
        ticketCode: "ADU-MONSA-888",
        category: "Perundungan / Bullying (TPPK)",
        previousStatus: "Diverifikasi Piket/TPPK",
        newStatus: "Selesai",
        title: "Balasan Kepala Sekolah · ADU-MONSA-888",
        message: "Mediasi selesai dilakukan bersama orang tua & tim TPPK.",
        read: false,
        createdAt: new Date(Date.now() - 1500),
      })
  );

  // Staff cannot delete parent's complaint (audit trail preserved)
  await assertFails(
    kepsekDb
      .collection("users")
      .doc(ALICE_UID)
      .collection("complaints")
      .doc("cmp_staff_01")
      .delete()
  );

  // Admin can remove Guru role, but cannot delete primary admin lock
  await assertSucceeds(adminDb.collection("schoolStaffRoles").doc(guruEmail).delete());
  await assertFails(
    adminDb.collection("schoolStaffRoles").doc("amhyer21091993@gmail.com").delete()
  );
});

test("StaffFcmToken: verified Guru & Kepala Sekolah register FCM device tokens; parents & cross-user writes fail", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, {
      email: "orangtua@example.com",
      email_verified: true,
    })
    .firestore();
  const adminDb = testEnv
    .authenticatedContext("admin_uid_001", {
      email: "amhyer21091993@gmail.com",
      email_verified: true,
    })
    .firestore();
  const guruEmail = "guru.piket@sdnungmongisidi1.sch.id";
  const kepsekEmail = "kepsek@sdnungmongisidi1.sch.id";
  const guruDb = testEnv
    .authenticatedContext("guru_uid_002", {
      email: guruEmail,
      email_verified: true,
    })
    .firestore();
  const kepsekDb = testEnv
    .authenticatedContext("kepsek_uid_002", {
      email: kepsekEmail,
      email_verified: true,
    })
    .firestore();
  const now = new Date(Date.now() - 2000);
  const sampleToken = "fcm_android_token_sample_1234567890_abcdef";

  // Seed verified staff roles
  await assertSucceeds(
    adminDb.collection("schoolStaffRoles").doc(guruEmail).set({
      email: guruEmail,
      displayName: "Siti Rahma, S.Pd.",
      role: "guru",
      createdAt: now,
      updatedAt: now,
    })
  );
  await assertSucceeds(
    adminDb.collection("schoolStaffRoles").doc(kepsekEmail).set({
      email: kepsekEmail,
      displayName: "Andi Windayani, S.Pd., M.Pd.",
      role: "kepala_sekolah",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Unauthenticated and regular parents cannot register FCM staff tokens
  await assertFails(
    unauthDb.collection("staffFcmTokens").doc(ALICE_UID).set({
      userId: ALICE_UID,
      email: "orangtua@example.com",
      displayName: "Anon",
      role: "guru",
      fcmToken: sampleToken,
      platform: "android",
      notificationsEnabled: true,
      updatedAt: now,
    })
  );
  await assertFails(
    aliceDb.collection("staffFcmTokens").doc(ALICE_UID).set({
      userId: ALICE_UID,
      email: "orangtua@example.com",
      displayName: "Orang Tua",
      role: "guru",
      fcmToken: sampleToken,
      platform: "android",
      notificationsEnabled: true,
      updatedAt: now,
    })
  );

  // Verified Guru and Kepala Sekolah can register their own FCM device token
  await assertSucceeds(
    guruDb.collection("staffFcmTokens").doc("guru_uid_002").set({
      userId: "guru_uid_002",
      email: guruEmail,
      displayName: "Siti Rahma, S.Pd.",
      role: "guru",
      fcmToken: sampleToken,
      platform: "android",
      topics: ["monsa_staff_alerts", "monsa_role_guru", "monsa_urgent_tppk"],
      notificationsEnabled: true,
      updatedAt: now,
    })
  );
  await assertSucceeds(
    kepsekDb.collection("staffFcmTokens").doc("kepsek_uid_002").set({
      userId: "kepsek_uid_002",
      email: kepsekEmail,
      displayName: "Andi Windayani, S.Pd., M.Pd.",
      role: "kepala_sekolah",
      fcmToken: `${sampleToken}_kepsek`,
      platform: "android",
      topics: ["monsa_staff_alerts", "monsa_role_kepsek", "monsa_urgent_tppk"],
      notificationsEnabled: true,
      updatedAt: now,
    })
  );

  // Staff cannot read or overwrite another staff member's FCM token, and cannot list all tokens
  await assertFails(guruDb.collection("staffFcmTokens").doc("kepsek_uid_002").get());
  await assertFails(guruDb.collection("staffFcmTokens").get());

  // School Admin can list registered staff tokens
  await assertSucceeds(adminDb.collection("staffFcmTokens").get());

  // Owner can delete their own token upon sign-out
  await assertSucceeds(guruDb.collection("staffFcmTokens").doc("guru_uid_002").delete());
});

test("UserFcmToken: owner registers & deletes web FCM token; school staff can read for dispatch; cross-user & invalid payloads fail", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, {
      email: "orangtua@example.com",
      email_verified: true,
    })
    .firestore();
  const bobDb = testEnv
    .authenticatedContext(BOB_UID, {
      email: "bob@example.com",
      email_verified: true,
    })
    .firestore();
  const adminDb = testEnv
    .authenticatedContext("admin_uid_001", {
      email: "amhyer21091993@gmail.com",
      email_verified: true,
    })
    .firestore();
  const now = new Date(Date.now() - 1500);
  const sampleWebToken = "fcm_web_token_sample_9876543210_xyzabcdef";

  const tokenRef = (db) =>
    db.collection("users").doc(ALICE_UID).collection("fcmTokens").doc("web_dev_01");

  // Unauthenticated and cross-user writes fail
  await assertFails(
    tokenRef(unauthDb).set({
      userId: ALICE_UID,
      fcmToken: sampleWebToken,
      platform: "web",
      notificationsEnabled: true,
      updatedAt: now,
    })
  );
  await assertFails(
    tokenRef(bobDb).set({
      userId: ALICE_UID,
      fcmToken: sampleWebToken,
      platform: "web",
      notificationsEnabled: true,
      updatedAt: now,
    })
  );

  // Invalid short token fails
  await assertFails(
    tokenRef(aliceDb).set({
      userId: ALICE_UID,
      fcmToken: "short_tok",
      platform: "web",
      notificationsEnabled: true,
      updatedAt: now,
    })
  );

  // Owner registers web FCM token cleanly
  await assertSucceeds(
    tokenRef(aliceDb).set({
      userId: ALICE_UID,
      fcmToken: sampleWebToken,
      platform: "web",
      deviceLabel: "Chrome Mobile",
      notificationsEnabled: true,
      updatedAt: now,
    })
  );

  // Owner and School Admin can read; another regular user cannot
  await assertSucceeds(tokenRef(aliceDb).get());
  await assertSucceeds(tokenRef(adminDb).get());
  await assertFails(tokenRef(bobDb).get());

  // Owner can remove token on sign-out
  await assertSucceeds(tokenRef(aliceDb).delete());
});




