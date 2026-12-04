export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDateOnly(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const str = typeof value === "string" ? value.slice(0, 10) : value.toISOString().slice(0, 10);
  const d = new Date(`${str}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function formatDuration(seconds: number | null | undefined): string {
  const s = Number(seconds || 0);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export function formatCurrency(amount: number | string | null | undefined, symbol = "£"): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  const num = Number(amount);
  if (Number.isNaN(num)) return "—";
  return `${symbol}${num.toFixed(2)}`;
}

const ACTION_LABELS: Record<string, string> = {
  admin_login_success: "Administrator signed in",
  admin_login_failed: "Failed sign-in attempt",
  admin_logout: "Administrator signed out",
  admin_otp_requested: "Password reset verification code requested",
  admin_password_reset_success: "Administrator password reset completed",
  admin_account_activated: "Administrator account activated",
  admin_created: "New administrator account created",
  admin_updated: "Administrator details updated",
  admin_invite_resent: "Administrator invitation resent",
  administrator_moved_to_trash: "Administrator moved to Trash",
  administrator_restored_from_trash: "Administrator restored from Trash",
  administrator_permanently_deleted: "Administrator permanently deleted",
  quote_created_by_admin: "New customer quote request created",
  quote_updated: "Customer request updated",
  quote_status_changed: "Quote status changed",
  quote_assigned: "Attending administrator updated on quote",
  quote_attended: "Administrator attended to quote request",
  quote_responded: "Email reply sent for quote request",
  quote_converted_to_booking: "Quote request converted to cleaning booking",
  quote_moved_to_trash: "Quote request moved to Trash",
  quote_restored_from_trash: "Quote request restored from Trash",
  quote_permanently_deleted: "Quote request permanently deleted",
  booking_created_by_admin: "New booking created",
  booking_status_changed: "Booking status changed",
  service_status_changed: "Service job status changed",
  booking_rescheduled: "Cleaning booking rescheduled",
  booking_assigned: "Attending administrator updated on booking",
  booking_attended: "Administrator attended to booking",
  booking_moved_to_trash: "Booking moved to Trash",
  booking_restored_from_trash: "Booking restored from Trash",
  booking_permanently_deleted: "Booking permanently deleted",
  customer_created: "New customer record created",
  customer_updated: "Customer details updated",
  customer_archived: "Customer moved to Trash",
  customer_moved_to_trash: "Customer moved to Trash",
  customer_restored_from_trash: "Customer restored from Trash",
  customer_permanently_deleted: "Customer permanently deleted",
  email_sent: "Email sent to customer",
  whatsapp_sent: "WhatsApp message sent to customer",
  conversation_status_changed: "Conversation status changed",
  conversation_attended: "Administrator attended to conversation",
  conversation_moved_to_trash: "Conversation moved to Trash",
  conversation_restored_from_trash: "Conversation restored from Trash",
  conversation_permanently_deleted: "Conversation permanently deleted",
  notification_moved_to_trash: "Notification moved to Trash",
  notification_restored_from_trash: "Notification restored from Trash",
  notification_permanently_deleted: "Notification permanently deleted",
  internal_note_added: "Internal note added",
  custom_status_created: "Custom workflow status created",
  custom_status_updated: "Workflow status updated",
  availability_updated: "Availability schedule updated",
  estimator_updated: "Ballpark estimator settings updated",
  data_exported: "Records exported",
  new_quote: "New Quote Request",
  status_changed: "Status Updated",
  booking_created: "New Booking Scheduled",
  booking_updated: "Booking Updated",
  message_received: "New Customer Message",
  assignment: "Request Handled",
};

export function formatHumanAction(action: string | null | undefined): string {
  if (!action) return "Activity recorded";
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  const cleaned = action.replace(/_/g, " ").trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function formatHumanResourceType(type: string | null | undefined): string {
  if (!type) return "Record";
  const map: Record<string, string> = {
    quote_request: "Quote Request",
    quote: "Quote Request",
    booking: "Cleaning Booking",
    customer: "Customer",
    conversation: "Conversation",
    administrator: "Administrator",
    notification: "Notification",
    request_status: "Workflow Status",
  };
  if (map[type]) return map[type];
  const cleaned = type.replace(/_/g, " ").trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export function formatHumanStatus(status: string | null | undefined): string {
  if (!status) return "—";
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function getResourceLink(
  resourceType: string | null | undefined,
  resourceId?: string | null
): string | null {
  const idQuery = resourceId ? `?id=${encodeURIComponent(resourceId)}` : "";
  switch (resourceType) {
    case "quote_request":
    case "quote":
      return `/admin/quotes${idQuery}`;
    case "booking":
      return `/admin/bookings${idQuery}`;
    case "customer":
      return `/admin/customers${idQuery}`;
    case "conversation":
      return `/admin/communications${idQuery}`;
    case "administrator":
      return "/admin/admins";
    case "notification":
      return "/admin/notifications";
    case "request_status":
      return "/admin/workflows";
    case "message_template":
      return "/admin/communications";
    default:
      return null;
  }
}

const DETAIL_KEY_LABELS: Record<string, string> = {
  isFollowUp: "Follow-up required",
  is_follow_up: "Follow-up required",
  emailSent: "Email sent",
  deliveryMode: "Delivery method",
  previousStatus: "Previous status",
  newStatus: "New status",
  nextStatus: "Updated status",
  quotedAmountGbp: "Quoted amount",
  referenceCode: "Reference",
  quoteReference: "Quote reference",
  bookingReference: "Booking reference",
  reasonNote: "Reason note",
  customerEmail: "Customer email",
  targetEmail: "Administrator email",
  scheduledDate: "Scheduled date",
  actionSummary: "Action summary",
  serviceType: "Service type",
  propertyType: "Property type",
  propertySize: "Property size",
  preferredDate: "Preferred date",
  preferredTimeSlot: "Preferred time slot",
  postcode: "Postcode",
  frequency: "Frequency",
  additionalDetails: "Additional details",
  roleName: "Role",
  assignedAdminId: "Attending administrator",
  label: "Record",
  deletedBy: "Removed by",
  restoredBy: "Restored by",
  permanentlyDeletedBy: "Permanently removed by",
};

export function formatDetailKey(key: string): string {
  if (DETAIL_KEY_LABELS[key]) return DETAIL_KEY_LABELS[key];
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function formatDetailValue(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "Not provided";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (key === "deliveryMode") {
    return value === "local" ? "Local outbox" : "Email service";
  }
  if ((key === "quotedAmountGbp" || key === "priceGbp") && !Number.isNaN(Number(value))) {
    return `£${Number(value).toFixed(2)}`;
  }
  if (key === "previousStatus" || key === "newStatus" || key === "nextStatus" || key === "status") {
    return formatHumanStatus(String(value));
  }
  if (Array.isArray(value)) {
    return value.map((v) => String(v)).join(", ") || "None";
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => `${formatDetailKey(k)}: ${formatDetailValue(k, v)}`)
      .join("; ");
  }
  const str = String(value);
  if (str === "true") return "Yes";
  if (str === "false") return "No";
  return str;
}

export function renderMessageTemplate(
  templateBody: string,
  vars: {
    customerName?: string | null;
    referenceCode?: string | null;
    serviceType?: string | null;
    quotedAmount?: string | number | null;
    preferredDate?: string | null;
    adminName?: string | null;
  }
): string {
  const amountStr =
    vars.quotedAmount !== null && vars.quotedAmount !== undefined && vars.quotedAmount !== ""
      ? `£${Number(vars.quotedAmount).toFixed(2)}`
      : "To be confirmed";
  return templateBody
    .replace(/\{customer_name\}/g, vars.customerName?.trim() || "there")
    .replace(/\{reference\}/g, vars.referenceCode?.trim() || "your enquiry")
    .replace(/\{service_type\}/g, vars.serviceType?.trim() || "cleaning")
    .replace(/\{quoted_amount\}/g, amountStr)
    .replace(/\{preferred_date\}/g, vars.preferredDate ? formatDateOnly(vars.preferredDate) : "Flexible")
    .replace(/\{admin_name\}/g, vars.adminName?.trim() || "Exclusive Cleaning Solutions Team");
}

export function buildDefaultMessageTemplate(params: {
  customerName?: string | null;
  referenceCode?: string | null;
  serviceType?: string | null;
  adminName?: string | null;
}): string {
  const name = params.customerName?.trim() || "there";
  const refPart = params.referenceCode ? ` (Reference: ${params.referenceCode})` : "";
  const servicePart = params.serviceType ? ` regarding your ${params.serviceType} enquiry` : "";
  const signOff = params.adminName?.trim() || "Exclusive Cleaning Solutions Team";

  return [
    `Hello ${name},`,
    "",
    `Thank you for contacting Exclusive Cleaning Solutions${servicePart}${refPart}.`,
    "",
    "We are reviewing your details and would be happy to assist you further. Please let us know if you have any preferred dates, access instructions, or additional requirements.",
    "",
    "Kind regards,",
    signOff,
    "Exclusive Cleaning Solutions",
    "Tel: +44 7848 116898",
  ].join("\n");
}
