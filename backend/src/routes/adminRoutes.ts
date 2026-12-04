import { Router } from "express";
import {
  createAdministrator,
  deleteAdministrator,
  getDashboardStats,
  getPermissionCatalog,
  listAdministrators,
  listAuditLogs,
  resendAdminInvite,
  updateAdministrator,
} from "../controllers/adminController";
import {
  createDateOverride,
  deleteDateOverride,
  getAvailabilityAdmin,
  updateWeeklyRules,
} from "../controllers/availabilityController";
import {
  adminCreateBooking,
  attendBooking,
  deleteBooking,
  getBookingDetail,
  listBookings,
  rescheduleBooking,
  updateBookingStatus,
} from "../controllers/bookingController";
import {
  attendConversation,
  createOrInitiateCallLog,
  deleteConversation,
  getConversationMessages,
  getTwilioVoiceToken,
  listCallLogs,
  listConversations,
  sendEmailReply,
  sendWhatsAppReply,
  triggerZohoSync,
  updateCallLog,
  updateConversationStatus,
} from "../controllers/communicationController";
import {
  archiveCustomer,
  createCustomer,
  getCustomerDetail,
  listCustomers,
  updateCustomer,
} from "../controllers/customerController";
import {
  getEstimatorSettingsAdmin,
  updateEstimatorSettingsAdmin,
} from "../controllers/estimatorController";
import { exportData } from "../controllers/exportController";
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  streamAdminEvents,
} from "../controllers/notificationController";
import {
  adminCreateQuote,
  attendQuote,
  convertQuoteToBooking,
  deleteQuote,
  getQuoteDetail,
  listQuotes,
  respondToQuote,
  updateQuote,
  updateQuoteStatus,
} from "../controllers/quoteController";
import {
  listTrash,
  permanentlyDeleteFromTrash,
  restoreFromTrash,
} from "../controllers/trashController";
import {
  createMessageTemplate,
  deleteMessageTemplate,
  listMessageTemplates,
  updateMessageTemplate,
} from "../controllers/templateController";
import {
  completeFollowUpNote,
  createCustomStatus,
  createInternalNote,
  listDueFollowUpReminders,
  listStatuses,
  updateCustomStatus,
} from "../controllers/workflowController";
import { authenticateAdmin } from "../middleware/auth";
import {
  requireAnyPermission,
  requireMainAdmin,
  requirePermission,
} from "../middleware/requirePermission";

const router = Router();

// Every admin route requires a valid live administrator session
router.use(authenticateAdmin);

// Real-time SSE events & notifications
router.get("/events", streamAdminEvents);
router.get("/notifications", requirePermission("notifications.view"), listNotifications);
router.post("/notifications/:id/read", requirePermission("notifications.manage"), markNotificationRead);
router.post("/notifications/read-all", requirePermission("notifications.manage"), markAllNotificationsRead);
router.delete("/notifications/:id", requirePermission("notifications.manage"), deleteNotification);

// Dashboard stats
router.get("/dashboard/stats", requireAnyPermission("dashboard.view", "dashboard.stats"), getDashboardStats);

// Customers
router.get("/customers", requirePermission("customers.view"), listCustomers);
router.get("/customers/:id", requirePermission("customers.view"), getCustomerDetail);
router.post("/customers", requirePermission("customers.create"), createCustomer);
router.patch("/customers/:id", requirePermission("customers.edit"), updateCustomer);
router.delete("/customers/:id", requirePermission("customers.delete"), archiveCustomer);

// Quote Requests
router.get("/quotes", requirePermission("quotes.view"), listQuotes);
router.get("/quotes/:id", requirePermission("quotes.view"), getQuoteDetail);
router.post("/quotes", requirePermission("quotes.create"), adminCreateQuote);
router.patch("/quotes/:id", requirePermission("quotes.edit"), updateQuote);
router.delete("/quotes/:id", requirePermission("quotes.delete"), deleteQuote);
router.patch("/quotes/:id/status", requireAnyPermission("quotes.status", "workflows.status"), updateQuoteStatus);
router.post("/quotes/:id/attend", requireAnyPermission("quotes.edit", "quotes.respond", "quotes.status", "workflows.assign"), attendQuote);
router.post("/quotes/:id/respond", requirePermission("quotes.respond"), respondToQuote);
router.post("/quotes/:id/convert-to-booking", requirePermission("bookings.create"), convertQuoteToBooking);

// Bookings & Cleaning Schedules
router.get("/bookings", requirePermission("bookings.view"), listBookings);
router.get("/bookings/:id", requirePermission("bookings.view"), getBookingDetail);
router.post("/bookings", requirePermission("bookings.create"), adminCreateBooking);
router.delete("/bookings/:id", requirePermission("bookings.delete"), deleteBooking);
router.post("/bookings/:id/reschedule", requirePermission("bookings.reschedule"), rescheduleBooking);
router.patch("/bookings/:id/status", requireAnyPermission("bookings.edit", "workflows.status"), updateBookingStatus);
router.post("/bookings/:id/attend", requireAnyPermission("bookings.edit", "workflows.assign"), attendBooking);

// Centralized Communications (Email, WhatsApp, Website Messages, Twilio Voice)
router.get("/communications/conversations", requirePermission("communications.view"), listConversations);
router.get("/communications/conversations/:id", requirePermission("communications.view"), getConversationMessages);
router.delete("/communications/conversations/:id", requirePermission("communications.delete"), deleteConversation);
router.patch("/communications/conversations/:id/status", requireAnyPermission("communications.manage", "workflows.status"), updateConversationStatus);
router.post("/communications/conversations/:id/attend", requireAnyPermission("communications.manage", "communications.email", "communications.whatsapp", "workflows.assign"), attendConversation);
router.post("/communications/email/send", requirePermission("communications.email"), sendEmailReply);
router.post("/communications/email/sync", requirePermission("communications.manage"), triggerZohoSync);
router.post("/communications/whatsapp/send", requirePermission("communications.whatsapp"), sendWhatsAppReply);

// Message Templates (All admins can read/use; Main Admin manages)
router.get("/communications/templates", requireAnyPermission("communications.view", "quotes.view", "quotes.respond"), listMessageTemplates);
router.post("/communications/templates", requireMainAdmin, createMessageTemplate);
router.patch("/communications/templates/:id", requireMainAdmin, updateMessageTemplate);
router.delete("/communications/templates/:id", requireMainAdmin, deleteMessageTemplate);

// Telephone Calling (Twilio Programmable Voice)
router.get("/communications/calls", requirePermission("communications.history"), listCallLogs);
router.get("/communications/calls/voice-token", requirePermission("communications.calls"), getTwilioVoiceToken);
router.post("/communications/calls", requirePermission("communications.calls"), createOrInitiateCallLog);
router.patch("/communications/calls/:id", requirePermission("communications.calls"), updateCallLog);

// Availability & Schedules
router.get("/availability", requirePermission("availability.view"), getAvailabilityAdmin);
router.put("/availability/weekly", requirePermission("availability.edit"), updateWeeklyRules);
router.post("/availability/overrides", requirePermission("availability.edit"), createDateOverride);
router.delete("/availability/overrides/:id", requirePermission("availability.edit"), deleteDateOverride);

// Ballpark Estimator Settings
router.get("/estimator", requirePermission("estimator.view"), getEstimatorSettingsAdmin);
router.put("/estimator", requirePermission("estimator.edit"), updateEstimatorSettingsAdmin);

// Request Statuses & Workflows + Internal Notes
router.get("/workflows/statuses", requireAnyPermission("workflows.view", "quotes.view", "bookings.view", "communications.view"), listStatuses);
router.post("/workflows/statuses", requirePermission("workflows.manage_statuses"), createCustomStatus);
router.patch("/workflows/statuses/:id", requirePermission("workflows.manage_statuses"), updateCustomStatus);
router.post("/workflows/notes", requirePermission("workflows.notes"), createInternalNote);
router.get("/workflows/reminders/due", requireAnyPermission("workflows.notes", "workflows.view", "dashboard.view"), listDueFollowUpReminders);
router.post("/workflows/notes/:id/complete", requirePermission("workflows.notes"), completeFollowUpNote);

// Data Exports (CSV, XLSX, PDF)
router.get("/exports/:dataset", requireAnyPermission("reports.export", "customers.export", "quotes.export", "bookings.export"), exportData);

// Administrator Management & RBAC (Main Admin controlled)
router.get("/admins/permissions-catalog", requirePermission("admins.view"), getPermissionCatalog);
router.get("/admins", requireAnyPermission("admins.view", "workflows.assign"), listAdministrators);
router.post("/admins", requireMainAdmin, createAdministrator);
router.patch("/admins/:id", requireMainAdmin, updateAdministrator);
router.delete("/admins/:id", requireMainAdmin, deleteAdministrator);
router.post("/admins/:id/resend-invite", requireMainAdmin, resendAdminInvite);

// Trash & Data Recovery
router.get("/trash", requirePermission("trash.view"), listTrash);
router.post("/trash/:type/:id/restore", requirePermission("trash.restore"), restoreFromTrash);
router.delete("/trash/:type/:id/permanent", requirePermission("trash.delete"), permanentlyDeleteFromTrash);

// Security & Activity Audit Logs
router.get("/audit-logs", requirePermission("audit.view"), listAuditLogs);

export default router;
