import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'b2_accounts.json');

// Verify path confinement inside project data directory
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid store path configuration');
}

const VALID_GOVERNORATES = new Set([
  'baghdad',
  'erbil',
  'kirkuk',
  'sulaymaniyah',
  'basra',
  'najaf',
  'karbala',
  'ninawa',
  'duhok',
]);

const VALID_TX = new Set(['sale', 'rent']);
const VALID_CATEGORIES = new Set(['villa', 'apartment', 'commercial', 'office_space', 'land']);
const VALID_VIS = new Set(['private', 'network']);
const VALID_STATUS = new Set(['available', 'reserved', 'closed', 'archived']);

// In-memory random fallback signing secret when SESSION_SECRET env var is unset
const SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

export interface StoredOffice {
  id: string;
  ownerUid: string;
  officeName: string;
  licenseNumber: string;
  phone: string;
  normalizedPhone: string;
  district: string;
  governorate: string;
  governorateLocked: boolean;
  status: 'pending' | 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
  passwordSalt: string;
  passwordHash: string;
}

export interface PublicOffice {
  id: string;
  ownerUid: string;
  officeName: string;
  licenseNumber: string;
  phone: string;
  district: string;
  governorate: string;
  governorateLocked: boolean;
  status: 'pending' | 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

export interface StoredProperty {
  id: string;
  officeId: string;
  ownerUid: string;
  officeName: string;
  governorate: string;
  title: string;
  description: string;
  txType: 'sale' | 'rent';
  category: 'villa' | 'apartment' | 'commercial' | 'office_space' | 'land';
  district: string;
  priceUsd: number;
  areaSqm: number;
  bedrooms: number;
  bathrooms: number;
  floors: number;
  visibility: 'private' | 'network';
  status: 'available' | 'reserved' | 'closed' | 'archived';
  imageUrl: string;
  features: string[];
  createdAt: string;
  updatedAt: string;
}

interface AuthStoreData {
  offices: StoredOffice[];
  properties: StoredProperty[];
}

export interface SessionPayload {
  uid: string;
  officeId: string;
  governorate: string;
  exp: number;
}

let cachedStore: AuthStoreData | null = null;

function ensureStoreFile(): AuthStoreData {
  if (cachedStore) {
    return cachedStore;
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const empty: AuthStoreData = { offices: [], properties: [] };
    fs.writeFileSync(STORE_PATH, JSON.stringify(empty, null, 2), 'utf8');
    cachedStore = empty;
    return cachedStore;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
    cachedStore = {
      offices: Array.isArray(parsed.offices) ? parsed.offices : [],
      properties: Array.isArray(parsed.properties) ? parsed.properties : [],
    };
    return cachedStore;
  } catch {
    cachedStore = { offices: [], properties: [] };
    return cachedStore;
  }
}

function saveStoreFile(data: AuthStoreData): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
  cachedStore = data;
}

function toAsciiDigits(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
}

export function normalizeIraqiPhoneServer(raw: string): string | null {
  const digits = toAsciiDigits(raw).replace(/\D/g, '');
  let normalized = digits;
  if (normalized.startsWith('00964')) {
    normalized = normalized.slice(2);
  } else if (normalized.startsWith('07') && normalized.length === 11) {
    normalized = `964${normalized.slice(1)}`;
  } else if (normalized.startsWith('7') && normalized.length === 10) {
    normalized = `964${normalized}`;
  }
  return /^9647[0-9]{9}$/.test(normalized) ? normalized : null;
}

export function formatDisplayPhoneServer(normalized964: string): string {
  const local = normalized964.startsWith('964') ? `0${normalized964.slice(3)}` : normalized964;
  if (local.length === 11) {
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  }
  return local;
}

function toPublicOffice(office: StoredOffice): PublicOffice {
  return {
    id: office.id,
    ownerUid: office.ownerUid,
    officeName: office.officeName,
    licenseNumber: office.licenseNumber,
    phone: office.phone,
    district: office.district,
    governorate: office.governorate,
    governorateLocked: office.governorateLocked,
    status: office.status,
    createdAt: office.createdAt,
    updatedAt: office.updatedAt,
  };
}

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password: string, salt: string, expectedHashHex: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function createSessionToken(office: PublicOffice): string {
  const payload: SessionPayload = {
    uid: office.ownerUid,
    officeId: office.id,
    governorate: office.governorate,
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, providedSig] = parts;
  if (!body || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(body)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.uid !== 'string' ||
      typeof parsed.officeId !== 'string' ||
      typeof parsed.governorate !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function registerOfficeAccount(input: {
  phone: string;
  password: string;
  officeName: string;
  licenseNumber: string;
  district: string;
  governorate: string;
}): { ok: true; token: string; office: PublicOffice } | { ok: false; status: number; error: string } {
  const normalizedPhone = normalizeIraqiPhoneServer(input.phone);
  if (!normalizedPhone) {
    return {
      ok: false,
      status: 400,
      error: 'يرجى إدخال رقم هاتف عراقي صحيح يبدأ بـ 07 (مثال: 0770 123 4567).',
    };
  }
  if (typeof input.password !== 'string' || input.password.length < 6 || input.password.length > 128) {
    return {
      ok: false,
      status: 400,
      error: 'كلمة المرور يجب أن تتكون من 6 أحرف أو أرقام على الأقل.',
    };
  }
  const officeName = input.officeName.trim();
  const licenseNumber = input.licenseNumber.trim();
  const district = input.district.trim();
  const governorate = input.governorate.trim();

  if (officeName.length < 2 || officeName.length > 120) {
    return { ok: false, status: 400, error: 'يرجى إدخال اسم مكتب صالح (2 إلى 120 حرفاً).' };
  }
  if (licenseNumber.length < 3 || licenseNumber.length > 40) {
    return { ok: false, status: 400, error: 'يرجى إدخال رقم رخصة دلالية صالح.' };
  }
  if (!VALID_GOVERNORATES.has(governorate)) {
    return { ok: false, status: 400, error: 'المحافظة المختارة غير صالحة.' };
  }

  const store = ensureStoreFile();
  if (store.offices.some((o) => o.normalizedPhone === normalizedPhone)) {
    return {
      ok: false,
      status: 409,
      error: 'رقم الهاتف هذا مسجّل مسبقاً. يرجى الانتقال إلى تبويب «تسجيل الدخول».',
    };
  }

  const now = new Date().toISOString();
  const id = `off-${crypto.randomUUID()}`;
  const { salt, hash } = hashPassword(input.password);

  const created: StoredOffice = {
    id,
    ownerUid: id,
    officeName,
    licenseNumber,
    phone: formatDisplayPhoneServer(normalizedPhone),
    normalizedPhone,
    district: district.slice(0, 100),
    governorate,
    governorateLocked: true, // Permanent Governorate Lock
    status: 'active',
    createdAt: now,
    updatedAt: now,
    passwordSalt: salt,
    passwordHash: hash,
  };

  store.offices.push(created);
  saveStoreFile(store);

  const publicOffice = toPublicOffice(created);
  const token = createSessionToken(publicOffice);
  return { ok: true, token, office: publicOffice };
}

export function loginOfficeAccount(input: {
  phone: string;
  password: string;
}): { ok: true; token: string; office: PublicOffice } | { ok: false; status: number; error: string } {
  const normalizedPhone = normalizeIraqiPhoneServer(input.phone);
  if (!normalizedPhone || typeof input.password !== 'string' || !input.password) {
    return {
      ok: false,
      status: 400,
      error: 'يرجى إدخال رقم هاتف عراقي صحيح وكلمة المرور.',
    };
  }

  const store = ensureStoreFile();
  const found = store.offices.find((o) => o.normalizedPhone === normalizedPhone);
  if (!found || !verifyPassword(input.password, found.passwordSalt, found.passwordHash)) {
    return {
      ok: false,
      status: 401,
      error: 'رقم الهاتف أو كلمة المرور غير صحيحة.',
    };
  }
  if (found.status === 'suspended') {
    return {
      ok: false,
      status: 403,
      error: 'تم إيقاف هذا الحساب مؤقتاً من قبل إدارة المنصة.',
    };
  }

  const publicOffice = toPublicOffice(found);
  const token = createSessionToken(publicOffice);
  return { ok: true, token, office: publicOffice };
}

export function getOfficeBySession(session: SessionPayload): PublicOffice | null {
  const store = ensureStoreFile();
  const found = store.offices.find((o) => o.id === session.officeId);
  if (!found || found.status === 'suspended') return null;
  return toPublicOffice(found);
}

export function updateOfficeProfileServer(
  session: SessionPayload,
  patch: { officeName?: unknown; phone?: unknown; district?: unknown }
): { ok: true; office: PublicOffice } | { ok: false; status: number; error: string } {
  const store = ensureStoreFile();
  const idx = store.offices.findIndex((o) => o.id === session.officeId);
  if (idx === -1) {
    return { ok: false, status: 404, error: 'الحساب غير موجود.' };
  }

  const current = store.offices[idx];
  const nextName =
    typeof patch.officeName === 'string' && patch.officeName.trim().length >= 2
      ? patch.officeName.trim().slice(0, 120)
      : current.officeName;
  const nextDistrict =
    typeof patch.district === 'string'
      ? patch.district.trim().slice(0, 100)
      : current.district;

  let nextPhone = current.phone;
  if (typeof patch.phone === 'string' && patch.phone.trim().length >= 7) {
    nextPhone = patch.phone.trim().slice(0, 25);
  }

  // Governorate and governorateLocked are STRICTLY immutable here
  const updated: StoredOffice = {
    ...current,
    officeName: nextName,
    phone: nextPhone,
    district: nextDistrict,
    updatedAt: new Date().toISOString(),
  };
  store.offices[idx] = updated;
  saveStoreFile(store);
  return { ok: true, office: toPublicOffice(updated) };
}

export function listScopedPropertiesServer(session: SessionPayload): StoredProperty[] {
  const store = ensureStoreFile();
  return store.properties.filter(
    (p) =>
      p.officeId === session.officeId ||
      (p.governorate === session.governorate && p.visibility === 'network' && p.status !== 'archived')
  );
}

export function createPropertyServer(
  session: SessionPayload,
  input: Record<string, unknown>
): { ok: true; property: StoredProperty } | { ok: false; status: number; error: string } {
  const office = getOfficeBySession(session);
  if (!office) {
    return { ok: false, status: 401, error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً.' };
  }

  const title = typeof input.title === 'string' ? input.title.trim() : '';
  const description = typeof input.description === 'string' ? input.description.trim() : '';
  const district = typeof input.district === 'string' ? input.district.trim() : '';
  const priceUsd = Number(input.priceUsd);
  const areaSqm = Number(input.areaSqm);
  const bedrooms = Math.max(0, Math.min(40, Math.trunc(Number(input.bedrooms) || 0)));
  const bathrooms = Math.max(0, Math.min(40, Math.trunc(Number(input.bathrooms) || 0)));
  const floors = Math.max(1, Math.min(120, Math.trunc(Number(input.floors) || 1)));
  const txType = typeof input.txType === 'string' && VALID_TX.has(input.txType) ? (input.txType as 'sale' | 'rent') : 'sale';
  const category =
    typeof input.category === 'string' && VALID_CATEGORIES.has(input.category)
      ? (input.category as StoredProperty['category'])
      : 'villa';
  const visibility =
    typeof input.visibility === 'string' && VALID_VIS.has(input.visibility)
      ? (input.visibility as 'private' | 'network')
      : 'network';
  const imageUrlRaw = typeof input.imageUrl === 'string' ? input.imageUrl.trim() : '';
  const safeImageUrl =
    imageUrlRaw === '' || imageUrlRaw.startsWith('/src/assets/') || imageUrlRaw.startsWith('https://')
      ? imageUrlRaw.slice(0, 500)
      : '';
  const features = Array.isArray(input.features)
    ? input.features
        .filter((f): f is string => typeof f === 'string')
        .map((f) => f.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  if (title.length < 4 || title.length > 140) {
    return { ok: false, status: 400, error: 'عنوان العقار يجب أن يكون بين 4 و140 حرفاً.' };
  }
  if (description.length < 10 || description.length > 2000) {
    return { ok: false, status: 400, error: 'الوصف يجب أن يكون بين 10 و2000 حرف.' };
  }
  if (district.length < 2 || district.length > 100) {
    return { ok: false, status: 400, error: 'يرجى تحديد الحي أو المنطقة.' };
  }
  if (!Number.isFinite(priceUsd) || priceUsd <= 0 || priceUsd > 500_000_000) {
    return { ok: false, status: 400, error: 'يرجى إدخال سعر صحيح.' };
  }
  if (!Number.isFinite(areaSqm) || areaSqm <= 0 || areaSqm > 1_000_000) {
    return { ok: false, status: 400, error: 'يرجى إدخال مساحة صحيحة.' };
  }

  const now = new Date().toISOString();
  const created: StoredProperty = {
    id: `prop-${crypto.randomUUID()}`,
    officeId: office.id,
    ownerUid: office.ownerUid,
    officeName: office.officeName,
    governorate: office.governorate, // Locked to authenticated office governorate
    title,
    description,
    txType,
    category,
    district,
    priceUsd,
    areaSqm,
    bedrooms,
    bathrooms,
    floors,
    visibility,
    status: 'available',
    imageUrl: safeImageUrl,
    features,
    createdAt: now,
    updatedAt: now,
  };

  const store = ensureStoreFile();
  store.properties.unshift(created);
  saveStoreFile(store);
  return { ok: true, property: created };
}

export function updatePropertyServer(
  session: SessionPayload,
  propertyId: string,
  patch: { visibility?: unknown; status?: unknown }
): { ok: true; property: StoredProperty } | { ok: false; status: number; error: string } {
  const store = ensureStoreFile();
  const idx = store.properties.findIndex((p) => p.id === propertyId);
  if (idx === -1) return { ok: false, status: 404, error: 'العقار غير موجود.' };
  const current = store.properties[idx];
  if (current.officeId !== session.officeId) {
    return { ok: false, status: 403, error: 'لا تملك صلاحية تعديل عقار مكتب آخر.' };
  }

  const nextVis =
    typeof patch.visibility === 'string' && VALID_VIS.has(patch.visibility)
      ? (patch.visibility as 'private' | 'network')
      : current.visibility;
  const nextStatus =
    typeof patch.status === 'string' && VALID_STATUS.has(patch.status)
      ? (patch.status as StoredProperty['status'])
      : current.status;

  const updated: StoredProperty = {
    ...current,
    visibility: nextVis,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  };
  store.properties[idx] = updated;
  saveStoreFile(store);
  return { ok: true, property: updated };
}

export function deletePropertyServer(
  session: SessionPayload,
  propertyId: string
): { ok: true } | { ok: false; status: number; error: string } {
  const store = ensureStoreFile();
  const idx = store.properties.findIndex((p) => p.id === propertyId);
  if (idx === -1) return { ok: false, status: 404, error: 'العقار غير موجود.' };
  if (store.properties[idx].officeId !== session.officeId) {
    return { ok: false, status: 403, error: 'لا تملك صلاحية حذف عقار مكتب آخر.' };
  }
  store.properties.splice(idx, 1);
  saveStoreFile(store);
  return { ok: true };
}
