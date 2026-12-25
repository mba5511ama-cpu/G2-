export type GovernorateCode =
  | 'baghdad'
  | 'erbil'
  | 'kirkuk'
  | 'sulaymaniyah'
  | 'basra'
  | 'najaf'
  | 'karbala'
  | 'ninawa'
  | 'duhok';

export type UserRole = 'office' | 'admin';
export type OfficeStatus = 'pending' | 'active' | 'suspended';
export type ListingTxType = 'sale' | 'rent';
export type PropertyCategory =
  | 'villa'
  | 'apartment'
  | 'commercial'
  | 'office_space'
  | 'land';
export type ListingVisibility = 'private' | 'network';
export type ListingStatus = 'available' | 'reserved' | 'closed' | 'archived';
export type SupportedDialect = 'iraqi' | 'kurdish' | 'turkmen' | 'standard';

export interface GovernorateInfo {
  code: GovernorateCode;
  nameAr: string;
  nameKu: string;
  nameTk: string;
  region: string;
}

export const GOVERNORATES: GovernorateInfo[] = [
  { code: 'baghdad', nameAr: 'بغداد', nameKu: 'بەغدا', nameTk: 'Bağdat', region: 'الوسط' },
  { code: 'erbil', nameAr: 'أربيل', nameKu: 'هەولێر', nameTk: 'Erbil', region: 'الإقليم' },
  { code: 'kirkuk', nameAr: 'كركوك', nameKu: 'کەرکووک', nameTk: 'Kerkük', region: 'الشمال' },
  { code: 'sulaymaniyah', nameAr: 'السليمانية', nameKu: 'سلێمانی', nameTk: 'Süleymaniye', region: 'الإقليم' },
  { code: 'basra', nameAr: 'البصرة', nameKu: 'بەسرە', nameTk: 'Basra', region: 'الجنوب' },
  { code: 'najaf', nameAr: 'النجف', nameKu: 'نەجەف', nameTk: 'Necef', region: 'الفرات الأوسط' },
  { code: 'karbala', nameAr: 'كربلاء', nameKu: 'کەربەلا', nameTk: 'Kerbela', region: 'الفرات الأوسط' },
  { code: 'ninawa', nameAr: 'نينوى', nameKu: 'نەینەوا', nameTk: 'Ninova', region: 'الشمال' },
  { code: 'duhok', nameAr: 'دهوك', nameKu: 'دهۆک', nameTk: 'Duhok', region: 'الإقليم' },
];

export const GOVERNORATE_MAP: Record<GovernorateCode, GovernorateInfo> = Object.fromEntries(
  GOVERNORATES.map((g) => [g.code, g])
) as Record<GovernorateCode, GovernorateInfo>;

export const CATEGORY_LABELS: Record<PropertyCategory, string> = {
  villa: 'فيلا / دار',
  apartment: 'شقة سكنية',
  commercial: 'مجمع تجاري',
  office_space: 'مكتب إداري',
  land: 'أرض استثمارية',
};

export const TX_TYPE_LABELS: Record<ListingTxType, string> = {
  sale: 'للبيع',
  rent: 'للإيجار',
};

export const STATUS_LABELS: Record<ListingStatus, string> = {
  available: 'متاح',
  reserved: 'محجوز',
  closed: 'مغلق',
  archived: 'مؤرشف',
};

export const OFFICE_STATUS_LABELS: Record<OfficeStatus, string> = {
  pending: 'قيد المراجعة',
  active: 'نشط',
  suspended: 'موقوف',
};

export interface OfficeAccount {
  id: string;
  ownerUid: string;
  officeName: string;
  licenseNumber: string;
  phone: string;
  district: string;
  governorate: GovernorateCode;
  governorateLocked: boolean;
  status: OfficeStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyListing {
  id: string;
  officeId: string;
  ownerUid: string;
  officeName: string;
  governorate: GovernorateCode;
  title: string;
  description: string;
  txType: ListingTxType;
  category: PropertyCategory;
  district: string;
  priceUsd: number;
  areaSqm: number;
  bedrooms: number;
  bathrooms: number;
  floors: number;
  visibility: ListingVisibility;
  status: ListingStatus;
  imageUrl: string;
  features: string[];
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  targetOfficeId: string;
  targetOfficeName?: string;
  action: string;
  previousGovernorate?: GovernorateCode;
  newGovernorate?: GovernorateCode;
  reason: string;
  createdAt: string;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  dialect?: SupportedDialect;
  matchedIds?: string[];
  timestamp: string;
  isError?: boolean;
}

export type AuthMode = 'preview' | 'firebase';

export interface SessionState {
  mode: AuthMode;
  role: UserRole;
  uid: string;
  email: string;
  displayName: string;
  office: OfficeAccount | null;
}

export const ADMIN_EMAIL = 'mba5511ama@gmail.com';
