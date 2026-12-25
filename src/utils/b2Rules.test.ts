import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectDialect,
  filterPropertiesForOffice,
  formatArabicPropertyCount,
  formatCompactPrice,
  formatDisplayIraqiPhone,
  formatIqdPrice,
  formatUsdPrice,
  getPropertySerialCode,
  normalizeIraqiPhone,
  phoneToAuthEmail,
  validateGovernorateChange,
  validateListingInput,
  validatePhonePasswordInput,
} from './b2Rules';
import type { OfficeAccount, PropertyListing } from '../types/b2';

const baghdadOffice: OfficeAccount = {
  id: 'off-bag-1',
  ownerUid: 'uid-bag-1',
  officeName: 'مكتب دجلة للعقارات',
  licenseNumber: 'BG-102',
  phone: '07701234567',
  district: 'المنصور',
  governorate: 'baghdad',
  governorateLocked: true,
  status: 'active',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const sampleListings: PropertyListing[] = [
  {
    id: 'p1',
    officeId: 'off-bag-1',
    ownerUid: 'uid-bag-1',
    officeName: 'مكتب دجلة للعقارات',
    governorate: 'baghdad',
    title: 'فيلا حديثة في المنصور',
    description: 'فيلا واسعة مع حديقة ومسبح خاص',
    txType: 'sale',
    category: 'villa',
    district: 'المنصور',
    priceUsd: 480000,
    areaSqm: 400,
    bedrooms: 5,
    bathrooms: 4,
    floors: 2,
    visibility: 'private',
    status: 'available',
    imageUrl: '',
    features: ['مسبح', 'مصعد'],
    createdAt: '2026-01-02T00:00:00Z',
    updatedAt: '2026-01-02T00:00:00Z',
  },
  {
    id: 'p2',
    officeId: 'off-bag-2',
    ownerUid: 'uid-bag-2',
    officeName: 'مكتب النهرين',
    governorate: 'baghdad',
    title: 'شقة في الجادرية',
    description: 'شقة بإطلالة نهرية ضمن الشبكة المغلقة',
    txType: 'rent',
    category: 'apartment',
    district: 'الجادرية',
    priceUsd: 1800,
    areaSqm: 190,
    bedrooms: 3,
    bathrooms: 2,
    floors: 1,
    visibility: 'network',
    status: 'available',
    imageUrl: '',
    features: ['حراسة'],
    createdAt: '2026-01-03T00:00:00Z',
    updatedAt: '2026-01-03T00:00:00Z',
  },
  {
    id: 'p3',
    officeId: 'off-bag-2',
    ownerUid: 'uid-bag-2',
    officeName: 'مكتب النهرين',
    governorate: 'baghdad',
    title: 'أرض خاصة سرية',
    description: 'عرض خاص غير مشارك مع الشبكة',
    txType: 'sale',
    category: 'land',
    district: 'اليرموك',
    priceUsd: 900000,
    areaSqm: 600,
    bedrooms: 0,
    bathrooms: 0,
    floors: 1,
    visibility: 'private',
    status: 'available',
    imageUrl: '',
    features: [],
    createdAt: '2026-01-04T00:00:00Z',
    updatedAt: '2026-01-04T00:00:00Z',
  },
  {
    id: 'p4',
    officeId: 'off-erb-1',
    ownerUid: 'uid-erb-1',
    officeName: 'مكتب هەولێر',
    governorate: 'erbil',
    title: 'شقة في إمباير وورلد',
    description: 'شقة فاخرة في أربيل ضمن الشبكة',
    txType: 'sale',
    category: 'apartment',
    district: 'إمباير',
    priceUsd: 210000,
    areaSqm: 160,
    bedrooms: 3,
    bathrooms: 2,
    floors: 1,
    visibility: 'network',
    status: 'available',
    imageUrl: '',
    features: [],
    createdAt: '2026-01-05T00:00:00Z',
    updatedAt: '2026-01-05T00:00:00Z',
  },
];

test('filterPropertiesForOffice isolates governorate and private listings', () => {
  const result = filterPropertiesForOffice(sampleListings, baghdadOffice, {
    scope: 'all',
    txType: 'all',
    category: 'all',
    searchQuery: '',
  });
  assert.deepEqual(
    result.map((p) => p.id),
    ['p1', 'p2']
  );
});

test('filterPropertiesForOffice filters mine vs network scope accurately', () => {
  const mine = filterPropertiesForOffice(sampleListings, baghdadOffice, {
    scope: 'mine',
    txType: 'all',
    category: 'all',
    searchQuery: '',
  });
  assert.deepEqual(
    mine.map((p) => p.id),
    ['p1']
  );

  const network = filterPropertiesForOffice(sampleListings, baghdadOffice, {
    scope: 'network',
    txType: 'rent',
    category: 'all',
    searchQuery: 'الجادرية',
  });
  assert.deepEqual(
    network.map((p) => p.id),
    ['p2']
  );
});

test('validateGovernorateChange blocks non-admin override on locked governorate', () => {
  const denied = validateGovernorateChange({
    actorRole: 'office',
    currentGovernorate: 'baghdad',
    nextGovernorate: 'erbil',
    governorateLocked: true,
  });
  assert.equal(denied.valid, false);

  const adminNoReason = validateGovernorateChange({
    actorRole: 'admin',
    currentGovernorate: 'baghdad',
    nextGovernorate: 'erbil',
    governorateLocked: true,
    reason: 'ok',
  });
  assert.equal(adminNoReason.valid, false);

  const adminAllowed = validateGovernorateChange({
    actorRole: 'admin',
    currentGovernorate: 'baghdad',
    nextGovernorate: 'erbil',
    governorateLocked: true,
    reason: 'نقل المقر الرئيسي بكتاب رسمي معتمد',
  });
  assert.equal(adminAllowed.valid, true);
});

test('validateListingInput enforces boundaries and positive prices', () => {
  assert.equal(
    validateListingInput({
      title: 'فيلا المنصور الحديثة',
      description: 'فيلا مؤثثة بالكامل مع كراج لثلاث سيارات',
      district: 'المنصور',
      priceUsd: 450000,
      areaSqm: 350,
      bedrooms: 5,
      bathrooms: 4,
      floors: 2,
      txType: 'sale',
      category: 'villa',
    }).valid,
    true
  );

  assert.equal(
    validateListingInput({
      title: 'دار',
      description: 'قصير',
      district: 'أ',
      priceUsd: -100,
      areaSqm: 0,
      bedrooms: 2,
      bathrooms: 1,
      floors: 1,
      txType: 'sale',
      category: 'villa',
    }).valid,
    false
  );
});

test('detectDialect recognizes Iraqi, Kurdish, and Turkmen prompts', () => {
  assert.equal(detectDialect('اريد فيلا حلوة بالمنصور شكد سعرها'), 'iraqi');
  assert.equal(detectDialect('خانوویەکی نوێم دەوێت لە هەولێر'), 'kurdish');
  assert.equal(detectDialect('Kerkükte kiralık ofis lazım'), 'turkmen');
});

test('price formatters display readable USD amounts', () => {
  assert.equal(formatUsdPrice(480000, 'sale'), '$480,000');
  assert.equal(formatUsdPrice(1800, 'rent'), '$1,800 / شهرياً');
  assert.equal(formatCompactPrice(1250000), '$1.25M');
  assert.equal(formatCompactPrice(340000), '$340K');
});

test('serial codes, IQD formatter, and Arabic count labels work deterministically', () => {
  const code = getPropertySerialCode({ id: 'p1' });
  assert.match(code, /^B2-\d{6}$/);
  assert.equal(code, getPropertySerialCode({ id: 'p1' }));
  assert.equal(formatIqdPrice(100000, 'sale'), '131,000,000 د.ع');
  assert.equal(formatArabicPropertyCount(1), 'عقار واحد');
  assert.equal(formatArabicPropertyCount(2), 'عقاران');
  assert.equal(formatArabicPropertyCount(6), '6 عقارات');
  assert.equal(formatArabicPropertyCount(14), '14 عقاراً');
});

test('normalizeIraqiPhone and validatePhonePasswordInput handle local, international, and Arabic-Indic numbers', () => {
  assert.equal(normalizeIraqiPhone('0770 412 8890'), '9647704128890');
  assert.equal(normalizeIraqiPhone('+964 750 662 4410'), '9647506624410');
  assert.equal(normalizeIraqiPhone('009647809053311'), '9647809053311');
  assert.equal(normalizeIraqiPhone('٠٧٧١٢٣٠٩٩٨١'), '9647712309981');
  assert.equal(normalizeIraqiPhone('12345'), null);
  assert.equal(formatDisplayIraqiPhone('9647704128890'), '0770 412 8890');
  assert.equal(phoneToAuthEmail('9647704128890'), 'p9647704128890@phone.b2iq.app');

  assert.equal(
    validatePhonePasswordInput({
      phone: '0770 123 4567',
      password: 'secret123',
      confirmPassword: 'secret123',
      isRegister: true,
    }).valid,
    true
  );
  assert.equal(
    validatePhonePasswordInput({
      phone: '0770 123 4567',
      password: '123',
      isRegister: false,
    }).valid,
    false
  );
  assert.equal(
    validatePhonePasswordInput({
      phone: '0770 123 4567',
      password: 'secret123',
      confirmPassword: 'wrong',
      isRegister: true,
    }).valid,
    false
  );
});


