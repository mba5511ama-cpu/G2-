import type {
  GovernorateCode,
  ListingTxType,
  OfficeAccount,
  PropertyCategory,
  PropertyListing,
  SupportedDialect,
  UserRole,
} from '../types/b2';

export interface PropertyFilterOptions {
  scope: 'all' | 'mine' | 'network';
  txType: 'all' | ListingTxType;
  category: 'all' | PropertyCategory;
  searchQuery: string;
}

/**
 * Enforces strict B2B isolation and permanent governorate lock on client views
 * mirroring Firestore Security Rules and Supabase RLS policies.
 */
export function filterPropertiesForOffice(
  properties: PropertyListing[],
  office: OfficeAccount,
  options: PropertyFilterOptions
): PropertyListing[] {
  const q = options.searchQuery.trim().toLowerCase();

  return properties.filter((item) => {
    const isMine = item.officeId === office.id || item.ownerUid === office.ownerUid;

    // Strict governorate boundary for non-owned network items
    if (item.governorate !== office.governorate) {
      return false;
    }

    // Strict private listing isolation
    if (!isMine && (item.visibility !== 'network' || item.status === 'archived')) {
      return false;
    }

    if (options.scope === 'mine' && !isMine) return false;
    if (options.scope === 'network' && (isMine || item.visibility !== 'network')) return false;
    if (options.txType !== 'all' && item.txType !== options.txType) return false;
    if (options.category !== 'all' && item.category !== options.category) return false;

    if (q) {
      const serial = getPropertySerialCode(item);
      const haystack = [
        item.title,
        item.district,
        item.description,
        item.officeName,
        serial,
        ...item.features,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Guards the Permanent Governorate Lock invariant.
 * Only an Admin with an explicit audit reason may override a locked governorate.
 */
export function validateGovernorateChange(params: {
  actorRole: UserRole;
  currentGovernorate: GovernorateCode;
  nextGovernorate: GovernorateCode;
  governorateLocked: boolean;
  reason?: string;
}): ValidationResult {
  if (params.currentGovernorate === params.nextGovernorate) {
    return { valid: false, error: 'المحافظة الجديدة مطابقة للمحافظة الحالية.' };
  }
  if (params.governorateLocked && params.actorRole !== 'admin') {
    return {
      valid: false,
      error: 'المحافظة مثبتة بشكل دائم ولا يمكن تغييرها إلا عبر لوحة الإدارة في الحالات القصوى.',
    };
  }
  const trimmedReason = (params.reason ?? '').trim();
  if (params.actorRole === 'admin' && trimmedReason.length < 5) {
    return {
      valid: false,
      error: 'يرجى إدخال سبب التعديل الإداري (5 أحرف على الأقل) لتوثيقه في سجل التدقيق.',
    };
  }
  return { valid: true };
}

export interface NewListingInput {
  title: string;
  description: string;
  district: string;
  priceUsd: number;
  areaSqm: number;
  bedrooms: number;
  bathrooms: number;
  floors: number;
  txType: ListingTxType;
  category: PropertyCategory;
}

/**
 * Mirrors firebase-blueprint.json & firestore.rules validation constraints.
 */
export function validateListingInput(input: NewListingInput): ValidationResult {
  const title = input.title.trim();
  const description = input.description.trim();
  const district = input.district.trim();

  if (title.length < 4 || title.length > 140) {
    return { valid: false, error: 'عنوان العقار يجب أن يكون بين 4 و140 حرفاً.' };
  }
  if (description.length < 10 || description.length > 2000) {
    return { valid: false, error: 'الوصف يجب أن يكون بين 10 و2000 حرف.' };
  }
  if (district.length < 2 || district.length > 100) {
    return { valid: false, error: 'يرجى تحديد المنطقة أو الحي (حرفان على الأقل).' };
  }
  if (!Number.isFinite(input.priceUsd) || input.priceUsd <= 0 || input.priceUsd > 500_000_000) {
    return { valid: false, error: 'يرجى إدخال سعر صحيح بالدولار الأمريكي.' };
  }
  if (!Number.isFinite(input.areaSqm) || input.areaSqm <= 0 || input.areaSqm > 1_000_000) {
    return { valid: false, error: 'يرجى إدخال مساحة صحيحة بالمتر المربع.' };
  }
  if (!Number.isInteger(input.floors) || input.floors < 1 || input.floors > 120) {
    return { valid: false, error: 'عدد الطوابق يجب أن يكون بين 1 و120.' };
  }
  if (!Number.isInteger(input.bedrooms) || input.bedrooms < 0 || input.bedrooms > 40) {
    return { valid: false, error: 'عدد الغرف غير صالح.' };
  }
  if (!Number.isInteger(input.bathrooms) || input.bathrooms < 0 || input.bathrooms > 40) {
    return { valid: false, error: 'عدد الحمامات غير صالح.' };
  }
  return { valid: true };
}

/**
 * Lightweight dialect detector supporting Iraqi Arabic, Kurdish (Sorani/Latin),
 * and Turkmen (Iraqi/Turkish Latin & Arabic clues).
 */
export function detectDialect(text: string): SupportedDialect {
  const s = text.toLowerCase();

  // Kurdish Sorani script clues (ێ, ۆ, ڕ, ڵ, ڤ, گ, چ, پ) or common Sorani keywords
  const kurdishChars = /[ێۆڕڵڤگچپ]/;
  const kurdishWords = [
    'دەوێت',
    'خانوو',
    'شوقە',
    'هەولێر',
    'سلێمانی',
    'کرێ',
    'فرۆشتن',
    'کڕین',
    'شوێن',
    'بەڕێز',
    'xani',
    'hewler',
    'slemani',
  ];
  if (kurdishChars.test(text) || kurdishWords.some((w) => s.includes(w))) {
    return 'kurdish';
  }

  // Turkmen clues (Latin diacritics or common Turkmen/Turkish real estate terms)
  const turkmenChars = /[ğışöüçĞİŞÖÜÇ]/;
  const turkmenWords = [
    'istiyorum',
    'ev',
    'daire',
    'kiralık',
    'satılık',
    'kerkuk',
    'kerkük',
    'ofis',
    'arsa',
    'lazım',
    'var mı',
    'fiyat',
    'bina',
    'mülk',
  ];
  if (turkmenChars.test(text) || turkmenWords.some((w) => s.includes(w))) {
    return 'turkmen';
  }

  // Iraqi Arabic clues
  const iraqiWords = [
    'أريد',
    'اريد',
    'شكد',
    'شلونك',
    'فد',
    'حلو',
    'زين',
    'كاعد',
    'للبيع',
    'لو',
    'يم',
    'شقة',
    'فيلا',
    'مشتمل',
    'كاع',
    'كاعية',
    'دولار',
    'دفتر',
    'شدة',
    'بمنطقة',
    'عيني',
    'أخوي',
    'اخوي',
    'خوية',
    'خويي',
    'جان',
    'بيها',
    'مو',
  ];
  if (iraqiWords.some((w) => s.includes(w))) {
    return 'iraqi';
  }

  return 'standard';
}

export function formatDialectLabel(dialect: SupportedDialect): string {
  switch (dialect) {
    case 'iraqi':
      return 'اللهجة العراقية';
    case 'kurdish':
      return 'الكردية';
    case 'turkmen':
      return 'التركمانية';
    default:
      return 'العربية';
  }
}

export function formatUsdPrice(amount: number, txType: ListingTxType): string {
  const formatted = new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(amount);
  return txType === 'rent' ? `$${formatted} / شهرياً` : `$${formatted}`;
}

export function formatCompactPrice(amount: number): string {
  if (amount >= 1_000_000) {
    return `$${(amount / 1_000_000).toFixed(2).replace(/\.00$/, '')}M`;
  }
  if (amount >= 1_000) {
    return `$${Math.round(amount / 1_000)}K`;
  }
  return `$${amount}`;
}

/** Standard Iraq reference conversion rate (1 USD = 1,310 IQD official CBI rate). */
export const USD_TO_IQD_RATE = 1310;

export function formatIqdNumber(usdAmount: number): string {
  const iqd = Math.round((usdAmount * USD_TO_IQD_RATE) / 1000) * 1000;
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(iqd);
}

export function formatIqdPrice(usdAmount: number, txType: ListingTxType): string {
  const formatted = formatIqdNumber(usdAmount);
  return txType === 'rent' ? `${formatted} د.ع / شهرياً` : `${formatted} د.ع`;
}

/**
 * Generates a deterministic, human-searchable serial code (e.g. B2-482910)
 * from any property listing without requiring a schema migration.
 */
export function getPropertySerialCode(property: Pick<PropertyListing, 'id'>): string {
  let hash = 2166136261;
  for (let i = 0; i < property.id.length; i += 1) {
    hash ^= property.id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const sixDigits = String((Math.abs(hash) % 900000) + 100000);
  return `B2-${sixDigits}`;
}

export function formatArabicPropertyCount(count: number): string {
  if (count === 0) return 'لا توجد عقارات';
  if (count === 1) return 'عقار واحد';
  if (count === 2) return 'عقاران';
  if (count <= 10) return `${count} عقارات`;
  return `${count} عقاراً`;
}

/** Converts Arabic-Indic (٠-٩) and Persian (۰-۹) digits into ASCII digits. */
function toAsciiDigits(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

/**
 * Normalizes an Iraqi mobile number (e.g. 0770 123 4567, +9647701234567,
 * 009647701234567, or Arabic-Indic digits) into canonical 13-digit format `9647XXXXXXXXX`.
 */
export function normalizeIraqiPhone(raw: string): string | null {
  const digits = toAsciiDigits(raw).replace(/\D/g, '');
  let normalized = digits;
  if (normalized.startsWith('00964')) {
    normalized = normalized.slice(2);
  } else if (normalized.startsWith('07') && normalized.length === 11) {
    normalized = `964${normalized.slice(1)}`;
  } else if (normalized.startsWith('7') && normalized.length === 10) {
    normalized = `964${normalized}`;
  }
  if (/^9647[0-9]{9}$/.test(normalized)) {
    return normalized;
  }
  return null;
}

/** Formats canonical `9647XXXXXXXXX` into readable local display `07XX XXX XXXX`. */
export function formatDisplayIraqiPhone(normalized964: string): string {
  const local = normalized964.startsWith('964') ? `0${normalized964.slice(3)}` : normalized964;
  if (local.length === 11) {
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  }
  return local;
}

/**
 * Maps a normalized Iraqi mobile number to a synthetic Firebase Email/Password
 * account identifier so offices can register and sign in strictly with Phone + Password.
 */
export function phoneToAuthEmail(normalized964: string): string {
  return `p${normalized964}@phone.b2iq.app`;
}

export function validatePhonePasswordInput(params: {
  phone: string;
  password: string;
  confirmPassword?: string;
  isRegister: boolean;
}): { valid: boolean; normalizedPhone?: string; error?: string } {
  const normalizedPhone = normalizeIraqiPhone(params.phone);
  if (!normalizedPhone) {
    return {
      valid: false,
      error: 'يرجى إدخال رقم هاتف عراقي صحيح يبدأ بـ 07 (مثال: 0770 123 4567).',
    };
  }
  if (params.password.length < 6) {
    return {
      valid: false,
      error: 'كلمة المرور يجب أن تتكون من 6 أحرف أو أرقام على الأقل.',
    };
  }
  if (params.password.length > 128) {
    return {
      valid: false,
      error: 'كلمة المرور طويلة جداً.',
    };
  }
  if (params.isRegister && params.password !== (params.confirmPassword ?? '')) {
    return {
      valid: false,
      error: 'تأكيد كلمة المرور غير مطابق لكلمة المرور.',
    };
  }
  return { valid: true, normalizedPhone };
}


