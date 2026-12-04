export interface PermissionDefinition {
  key: string;
  section: string;
  label: string;
  description: string;
  mainAdminOnly?: boolean;
}

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // A. Dashboard
  { key: "dashboard.view", section: "Dashboard", label: "View Dashboard", description: "Access the admin dashboard overview" },
  { key: "dashboard.stats", section: "Dashboard", label: "View Statistics & Summaries", description: "View business performance metrics and charts" },

  // B. Customer Management
  { key: "customers.view", section: "Customer Management", label: "View Customer Records", description: "View customer profiles and interaction history" },
  { key: "customers.create", section: "Customer Management", label: "Add Customers", description: "Create new customer records" },
  { key: "customers.edit", section: "Customer Management", label: "Edit Customer Records", description: "Update customer contact and property details" },
  { key: "customers.delete", section: "Customer Management", label: "Delete / Archive Customers", description: "Archive or remove customer records" },
  { key: "customers.export", section: "Customer Management", label: "Export Customer Information", description: "Download customer records" },

  // C. Quote Management
  { key: "quotes.view", section: "Quote Management", label: "View Quote Requests", description: "View customer quote enquiries" },
  { key: "quotes.create", section: "Quote Management", label: "Create Quote Requests", description: "Book or create quote requests on behalf of customers" },
  { key: "quotes.edit", section: "Quote Management", label: "Edit Quote Requests", description: "Modify quote details and quoted amounts" },
  { key: "quotes.delete", section: "Quote Management", label: "Delete Quote Requests", description: "Move quote requests to Trash" },
  { key: "quotes.respond", section: "Quote Management", label: "Respond to Quote Requests", description: "Send replies to customer quote requests" },
  { key: "quotes.status", section: "Quote Management", label: "Change Quote Statuses", description: "Update quote workflow statuses" },
  { key: "quotes.export", section: "Quote Management", label: "Export Quote Records", description: "Download quote request datasets" },

  // D. Booking and Service Management
  { key: "bookings.view", section: "Booking & Service Management", label: "View Bookings", description: "View cleaning appointments and schedules" },
  { key: "bookings.create", section: "Booking & Service Management", label: "Create Bookings", description: "Create cleaning bookings on behalf of customers" },
  { key: "bookings.edit", section: "Booking & Service Management", label: "Edit Bookings", description: "Update booking details and pricing" },
  { key: "bookings.reschedule", section: "Booking & Service Management", label: "Reschedule Bookings", description: "Move booking dates and time slots" },
  { key: "bookings.cancel", section: "Booking & Service Management", label: "Cancel Bookings", description: "Cancel scheduled cleaning appointments" },
  { key: "bookings.delete", section: "Booking & Service Management", label: "Delete Bookings", description: "Move cleaning bookings to Trash" },
  { key: "bookings.services", section: "Booking & Service Management", label: "Manage Service Records", description: "Manage service job status and cleaning services" },
  { key: "bookings.export", section: "Booking & Service Management", label: "Export Booking Records", description: "Download booking datasets" },

  // E. Communication Management
  { key: "communications.view", section: "Communication Management", label: "View Customer Messages", description: "Read direct messages and conversation threads" },
  { key: "communications.email", section: "Communication Management", label: "Send & Reply to Emails", description: "Send and reply to customer emails" },
  { key: "communications.whatsapp", section: "Communication Management", label: "Manage WhatsApp Messages", description: "View and reply to WhatsApp conversations" },
  { key: "communications.calls", section: "Communication Management", label: "Initiate Telephone Calls", description: "Use browser softphone and manage Twilio calls" },
  { key: "communications.history", section: "Communication Management", label: "View Communication History", description: "View full cross-channel communication logs" },
  { key: "communications.manage", section: "Communication Management", label: "Manage Communication Records", description: "Update conversation statuses and trigger sync" },
  { key: "communications.delete", section: "Communication Management", label: "Delete Conversations", description: "Move conversations to Trash" },

  // F. Ballpark Estimator
  { key: "estimator.view", section: "Ballpark Estimator", label: "View Estimator Settings", description: "View current pricing rules and calculation variables" },
  { key: "estimator.edit", section: "Ballpark Estimator", label: "Edit Estimator Settings", description: "Update pricing rules, multipliers, and variables" },

  // G. Availability and Scheduling
  { key: "availability.view", section: "Availability & Scheduling", label: "View Availability", description: "View working hours, slots, and overrides" },
  { key: "availability.edit", section: "Availability & Scheduling", label: "Modify Availability & Schedules", description: "Update working days, hours, blocked dates, and capacities" },

  // H. Data Export and Reports
  { key: "reports.view", section: "Data Export & Reports", label: "View Reports", description: "Access operational reports and summaries" },
  { key: "reports.export", section: "Data Export & Reports", label: "Export Filtered & Grouped Datasets", description: "Download CSV, Excel, and PDF reports" },

  // I. Notifications
  { key: "notifications.view", section: "Notifications", label: "View Notifications", description: "View dashboard alerts and unread counts" },
  { key: "notifications.manage", section: "Notifications", label: "Manage Notification Statuses", description: "Mark notifications as read and configure preferences" },

  // J. Request Status and Workflow Management
  { key: "workflows.view", section: "Status & Workflow Management", label: "View Request Statuses", description: "View statuses and workflow pipelines" },
  { key: "workflows.status", section: "Status & Workflow Management", label: "Change Request Statuses", description: "Update request, booking, and message statuses" },
  { key: "workflows.notes", section: "Status & Workflow Management", label: "Add Internal Notes & Follow-ups", description: "Create internal admin-only notes and reminders" },
  { key: "workflows.assign", section: "Status & Workflow Management", label: "Indicate Attending Administrator", description: "Log or update which administrator attended to a request" },
  { key: "workflows.history", section: "Status & Workflow Management", label: "View Status History", description: "Inspect full status transition history" },
  { key: "workflows.manage_statuses", section: "Status & Workflow Management", label: "Manage Custom Statuses", description: "Create, edit, activate/deactivate custom status options" },

  // K. Administrator Management
  { key: "admins.view", section: "Administrator Management", label: "View Administrators", description: "View admin accounts and activity", mainAdminOnly: false },
  { key: "admins.create", section: "Administrator Management", label: "Add Administrators", description: "Create and invite new administrators", mainAdminOnly: true },
  { key: "admins.edit", section: "Administrator Management", label: "Edit Administrator Details", description: "Modify administrator accounts", mainAdminOnly: true },
  { key: "admins.permissions", section: "Administrator Management", label: "Assign Permissions", description: "Grant or revoke granular permissions", mainAdminOnly: true },
  { key: "admins.toggle_active", section: "Administrator Management", label: "Activate / Deactivate Administrators", description: "Enable or disable admin access", mainAdminOnly: true },
  { key: "admins.delete", section: "Administrator Management", label: "Delete Administrators", description: "Move administrator accounts to Trash or permanently delete", mainAdminOnly: true },
  { key: "audit.view", section: "Administrator Management", label: "View Activity & Audit Logs", description: "Inspect security audit logs", mainAdminOnly: true },

  // L. Trash & Data Recovery
  { key: "trash.view", section: "Trash & Data Recovery", label: "View Trash", description: "View deleted records in the Trash section" },
  { key: "trash.restore", section: "Trash & Data Recovery", label: "Restore from Trash", description: "Restore deleted records back to active lists" },
  { key: "trash.delete", section: "Trash & Data Recovery", label: "Permanently Delete from Trash", description: "Permanently erase records from Trash", mainAdminOnly: true },
];

export const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map((p) => p.key);

export const ROLE_TEMPLATES: Record<string, string[]> = {
  "Operations Manager": [
    "dashboard.view", "dashboard.stats",
    "customers.view", "customers.create", "customers.edit", "customers.export",
    "quotes.view", "quotes.create", "quotes.edit", "quotes.delete", "quotes.respond", "quotes.status", "quotes.export",
    "bookings.view", "bookings.create", "bookings.edit", "bookings.delete", "bookings.reschedule", "bookings.cancel", "bookings.services", "bookings.export",
    "communications.view", "communications.email", "communications.whatsapp", "communications.calls", "communications.history", "communications.manage", "communications.delete",
    "estimator.view", "availability.view", "availability.edit",
    "reports.view", "reports.export",
    "notifications.view", "notifications.manage",
    "workflows.view", "workflows.status", "workflows.notes", "workflows.assign", "workflows.history",
    "trash.view", "trash.restore",
  ],
  "Customer Support": [
    "dashboard.view",
    "customers.view", "customers.create", "customers.edit",
    "quotes.view", "quotes.respond", "quotes.status",
    "bookings.view", "bookings.reschedule",
    "communications.view", "communications.email", "communications.whatsapp", "communications.calls", "communications.history", "communications.manage",
    "availability.view",
    "notifications.view", "notifications.manage",
    "workflows.view", "workflows.status", "workflows.notes", "workflows.history",
  ],
  "Read-Only Analyst": [
    "dashboard.view", "dashboard.stats",
    "customers.view", "quotes.view", "bookings.view",
    "communications.view", "communications.history",
    "estimator.view", "availability.view", "reports.view",
    "notifications.view", "workflows.view", "workflows.history",
  ],
};

export function isValidPermissionKey(key: string): boolean {
  return ALL_PERMISSION_KEYS.includes(key);
}
