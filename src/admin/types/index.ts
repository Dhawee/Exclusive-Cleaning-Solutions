export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  roleName: string;
  isMainAdmin: boolean;
  isActive?: boolean;
  hasActivated?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
  permissions: string[];
}

export interface RequestStatusOption {
  id: string;
  record_type: "quote" | "booking" | "message" | "service";
  code: string;
  label: string;
  color_hex: string;
  badge_bg: string;
  badge_text: string;
  description?: string | null;
  is_system: boolean;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
}

export interface StatusHistoryEntry {
  id: string;
  record_type: string;
  record_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by_label: string;
  reason_note: string | null;
  created_at: string;
}

export interface InternalNoteEntry {
  id: string;
  record_type: string;
  record_id: string;
  author_admin_id: string;
  author_name?: string;
  note_text: string;
  is_follow_up: boolean;
  follow_up_due_at: string | null;
  follow_up_completed_at: string | null;
  created_at: string;
}

export interface AdminNotification {
  id: string;
  recipient_admin_id: string | null;
  type: string;
  title: string;
  body: string;
  record_type: string | null;
  record_id: string | null;
  customer_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface EstimatorSettingsData {
  baseHours: number;
  bedroomIncrementHours: number;
  bathroomIncrementHours: number;
  minHours: number;
  minBedrooms: number;
  maxBedrooms: number;
  minBathrooms: number;
  maxBathrooms: number;
  serviceMultipliers: Array<{ key: string; label: string; multiplier: number; active: boolean }>;
  frequencyRates: Array<{ key: string; label: string; hourlyRate: number; active: boolean }>;
  rangeLowerOffset: number;
  rangeUpperOffset: number;
  currencySymbol: string;
  guideBadge: string;
  subtitle: string;
  disclaimer: string;
  updatedAt?: string;
  updatedByName?: string | null;
}

export interface PermissionCatalogItem {
  key: string;
  section: string;
  label: string;
  description: string;
  mainAdminOnly?: boolean;
}
