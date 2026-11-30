const admin = require("firebase-admin");
const { onDocumentCreated } = require("firebase-functions/v2/firestore");

admin.initializeApp();

const NAMED_DATABASE_ID =
  "ai-studio-android-sipakain-41c1e805-5438-42c1-b845-fd33812e9422";

/**
 * Automatically dispatches a real-time FCM push notification to all verified
 * Guru, Kepala Sekolah, and Admin Sekolah devices subscribed to
 * `monsa_staff_alerts` whenever a new complaint document is created in Firestore.
 */
exports.notifyStaffOnNewComplaint = onDocumentCreated(
  {
    document: "users/{userId}/complaints/{complaintId}",
    database: NAMED_DATABASE_ID,
  },
  async (event) => {
    const data = event.data?.data();
    if (!data) return;

    const ticketCode = String(data.ticketCode || "ADU-MONSA");
    const category = String(data.category || "Pengaduan Sekolah");
    const locationDetail = String(data.locationDetail || "");
    const urgency = String(data.urgency || "Biasa");
    const priorityRentan = Boolean(data.priorityRentan);
    const isUrgent = urgency.toLowerCase().includes("darurat") || priorityRentan;

    const channelId = isUrgent
      ? "monsa_urgent_complaints"
      : "monsa_new_complaints";

    const title = isUrgent
      ? `PERINGATAN DARURAT · ${ticketCode}`
      : `Pengaduan Baru · ${ticketCode}`;

    const body = locationDetail
      ? `${category} di ${locationDetail}. Segera periksa & tindak lanjuti di SI-PAKAINGE MONSA.`
      : `${category}. Segera periksa & tindak lanjuti di SI-PAKAINGE MONSA.`;

    await admin.messaging().send({
      topic: "monsa_staff_alerts",
      notification: {
        title,
        body,
      },
      data: {
        complaintId: String(event.params.complaintId || ""),
        ticketCode,
        category,
        urgency,
        priorityRentan: String(priorityRentan),
        title,
        body,
      },
      android: {
        priority: "high",
        notification: {
          channelId,
          sound: "default",
          color: "#0B2D52",
        },
      },
    });
  }
);
