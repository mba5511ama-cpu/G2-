import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Box,
  Lock,
  LogOut,
  MessageSquareText,
  Plus,
  PlusCircle,
  Search,
  Home,
  Heart,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Globe,
  Maximize2,
  User,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  GOVERNORATE_MAP,
  STATUS_LABELS,
  TX_TYPE_LABELS,
  type ListingStatus,
  type ListingTxType,
  type ListingVisibility,
  type OfficeAccount,
  type PropertyCategory,
  type PropertyListing,
} from '../../types/b2';
import {
  filterPropertiesForOffice,
  formatArabicPropertyCount,
  formatCompactPrice,
  formatIqdNumber,
  formatUsdPrice,
  getPropertySerialCode,
} from '../../utils/b2Rules';
import { B2Logo } from '../../components/B2Logo';
import { PropertyImage } from '../../components/PropertyImage';
import { GovernorateMapCard } from '../../components/GovernorateMapCard';
import { FloatingGlassDock } from '../../components/FloatingGlassDock';

const PropertyScene3D = lazy(() =>
  import('../../components/three/PropertyScene3D').then((m) => ({ default: m.PropertyScene3D }))
);
const PropertyDetailPage = lazy(() =>
  import('./PropertyDetailPage').then((m) => ({ default: m.PropertyDetailPage }))
);
const NewPropertyPage = lazy(() =>
  import('./NewPropertyPage').then((m) => ({ default: m.NewPropertyPage }))
);
const SmartAssistantPage = lazy(() =>
  import('./SmartAssistantPage').then((m) => ({ default: m.SmartAssistantPage }))
);

export type CurrencyMode = 'iqd' | 'usd';
type OfficeTab = 'listings' | 'favorites' | 'office' | 'account' | 'assistant' | 'scene3d';

interface OfficePortalProps {
  office: OfficeAccount;
  allProperties: PropertyListing[];
  isPreview: boolean;
  onCreateProperty: (listing: Omit<PropertyListing, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onToggleVisibility: (id: string, next: ListingVisibility) => Promise<void>;
  onChangeStatus: (id: string, next: ListingStatus) => Promise<void>;
  onDeleteProperty: (id: string) => Promise<void>;
  onUpdateOfficeProfile: (patch: { officeName: string; phone: string; district: string }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

function getFavoritesKey(officeId: string): string {
  return `b2_favs_${officeId}`;
}

export function OfficePortal({
  office,
  allProperties,
  isPreview,
  onCreateProperty,
  onToggleVisibility,
  onChangeStatus,
  onDeleteProperty,
  onUpdateOfficeProfile,
  onSignOut,
}: OfficePortalProps) {
  const [activeTab, setActiveTab] = useState<OfficeTab>('listings');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);

  // Filters & currency display preference
  const [currency, setCurrency] = useState<CurrencyMode>('iqd');
  const [scope, setScope] = useState<'all' | 'mine' | 'network'>('all');
  const [txType, setTxType] = useState<'all' | ListingTxType>('all');
  const [category, setCategory] = useState<'all' | PropertyCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Persisted office favorites (bookmarks)
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(getFavoritesKey(office.id));
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(getFavoritesKey(office.id));
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      setFavoriteIds(
        Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
      );
    } catch {
      setFavoriteIds([]);
    }
  }, [office.id]);

  const toggleFavorite = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setFavoriteIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        window.localStorage.setItem(getFavoritesKey(office.id), JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  // Office profile edit state
  const [editName, setEditName] = useState(office.officeName);
  const [editPhone, setEditPhone] = useState(office.phone);
  const [editDistrict, setEditDistrict] = useState(office.district);
  const [profileSaved, setProfileSaved] = useState(false);

  useEffect(() => {
    setEditName(office.officeName);
    setEditPhone(office.phone);
    setEditDistrict(office.district);
  }, [office.officeName, office.phone, office.district]);

  const gov = GOVERNORATE_MAP[office.governorate];

  const scopedProperties = useMemo(
    () =>
      filterPropertiesForOffice(allProperties, office, {
        scope: 'all',
        txType: 'all',
        category: 'all',
        searchQuery: '',
      }),
    [allProperties, office]
  );

  const filteredProperties = useMemo(
    () =>
      filterPropertiesForOffice(allProperties, office, {
        scope,
        txType,
        category,
        searchQuery,
      }),
    [allProperties, office, scope, txType, category, searchQuery]
  );

  const myProperties = useMemo(
    () =>
      scopedProperties.filter(
        (p) => p.officeId === office.id || p.ownerUid === office.ownerUid
      ),
    [scopedProperties, office]
  );

  const networkCount = useMemo(
    () =>
      scopedProperties.filter(
        (p) => p.officeId !== office.id && p.ownerUid !== office.ownerUid
      ).length,
    [scopedProperties, office]
  );

  const favoriteProperties = useMemo(
    () => scopedProperties.filter((p) => favoriteIds.includes(p.id)),
    [scopedProperties, favoriteIds]
  );

  const selectedProperty = useMemo(
    () => scopedProperties.find((p) => p.id === selectedPropertyId) ?? null,
    [scopedProperties, selectedPropertyId]
  );

  const openProperty = (id: string) => {
    setCreatingNew(false);
    setSelectedPropertyId(id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaved(false);
    await onUpdateOfficeProfile({
      officeName: editName.trim() || office.officeName,
      phone: editPhone.trim() || office.phone,
      district: editDistrict.trim(),
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 3000);
  };

  const renderPrice = (p: PropertyListing, compactOnMobile = true) => {
    if (currency === 'iqd') {
      return (
        <span className="inline-flex flex-wrap items-baseline gap-1">
          <span dir="ltr" className="tabular-nums">
            {formatIqdNumber(p.priceUsd)}
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-[#118A68]">
            د.ع{p.txType === 'rent' ? ' / شهرياً' : ''}
          </span>
        </span>
      );
    }

    return (
      <>
        {compactOnMobile && (
          <span className="sm:hidden" dir="ltr">
            {formatCompactPrice(p.priceUsd)}
          </span>
        )}
        <span className={compactOnMobile ? 'hidden sm:inline' : 'inline'}>
          <span dir="ltr">{formatUsdPrice(p.priceUsd, 'sale')}</span>
          {p.txType === 'rent' && (
            <span className="text-[11px] sm:text-xs font-medium text-[#5b6d67]"> / شهرياً</span>
          )}
        </span>
      </>
    );
  };

  const desktopNavItems: Array<{ id: OfficeTab; label: string }> = [
    { id: 'listings', label: 'الرئيسية' },
    { id: 'favorites', label: 'المفضلة' },
    { id: 'office', label: 'عقاراتي' },
    { id: 'assistant', label: 'المساعد الذكي' },
    { id: 'scene3d', label: 'المخطط 3D' },
  ];

  const renderPropertyCard = (property: PropertyListing) => {
    const isFav = favoriteIds.includes(property.id);
    const serial = getPropertySerialCode(property);
    const isMine =
      property.officeId === office.id || property.ownerUid === office.ownerUid;

    return (
      <div
        key={property.id}
        role="button"
        tabIndex={0}
        onClick={() => openProperty(property.id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openProperty(property.id);
          }
        }}
        className="group b2-card rounded-2xl overflow-hidden text-right flex flex-col cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:border-[#118A68]/45 hover:shadow-[0_10px_28px_rgba(16,32,27,0.09)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#118A68]"
      >
        {/* Clean Architectural Image + Top-Left Favorite Toggle */}
        <div className="relative">
          <PropertyImage src={property.imageUrl} alt={property.title} aspectClassName="aspect-[4/3]" />
          <button
            type="button"
            aria-label={isFav ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
            onClick={(e) => toggleFavorite(e, property.id)}
            className={`absolute top-2.5 left-2.5 w-8 h-8 rounded-full flex items-center justify-center transition-all shadow-sm ${
              isFav
                ? 'bg-[#118A68] text-white'
                : 'bg-white/92 text-[#5b6d67] hover:bg-white hover:text-[#118A68]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
          </button>
          <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-slate-900/72 text-white text-[10px] font-semibold">
            {TX_TYPE_LABELS[property.txType]}
          </span>
        </div>

        {/* Crisp Reference-Style White Body */}
        <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-2">
          <div className="space-y-1">
            <p className="text-[13px] sm:text-base font-bold text-[#10201b] leading-snug">
              {renderPrice(property, false)}
            </p>
            <p className="text-[11px] font-mono text-[#6a7c76] tracking-tight" dir="ltr">
              {serial}
            </p>
            <h2 className="text-xs font-semibold text-[#2d3e38] line-clamp-1 pt-0.5">
              {property.title}
            </h2>
          </div>

          <div className="pt-2 border-t border-[#eef2f0] space-y-1">
            <div className="flex items-center justify-between gap-1 text-[11px] text-[#5b6d67]">
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#118A68] shrink-0" />
                <span className="truncate">{property.district}</span>
              </span>
              <span className="tabular-nums shrink-0 inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] text-[#5b6d67]">
                <Maximize2 className="w-2.5 h-2.5 hidden sm:inline" />
                {property.areaSqm} م²
              </span>
            </div>
            <div className="hidden sm:flex items-center justify-between gap-2 text-[10px] text-[#6f827c]">
              <span className="truncate">
                {isMine ? 'عقار مكتبك' : property.officeName}
              </span>
              <span className="shrink-0">{CATEGORY_LABELS[property.category]}</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f3f6f5]">
      {/* Solid Emerald Header Bar (exact reference feel, compact mobile <= 15% cap) */}
      <header className="sticky top-0 z-30 b2-emerald-header text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-[60px] flex items-center justify-between gap-6">
          {/* Zone 1: Brand Emblem + Wordmark */}
          <button
            type="button"
            onClick={() => {
              setSelectedPropertyId(null);
              setCreatingNew(false);
              setActiveTab('listings');
            }}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60 rounded-lg"
            aria-label="العودة إلى الرئيسية في B2"
          >
            <B2Logo variant="light" size="md" />
          </button>

          {/* Zone 2: Clean White Single-Line Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-6" aria-label="التنقل الرئيسي">
            {desktopNavItems.map((tab) => {
              const active = activeTab === tab.id && !selectedProperty && !creatingNew;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSelectedPropertyId(null);
                    setCreatingNew(false);
                    setActiveTab(tab.id);
                  }}
                  className={`relative py-1.5 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active ? 'text-white' : 'text-white/80 hover:text-white'
                  }`}
                >
                  {tab.label}
                  {tab.id === 'favorites' && favoriteIds.length > 0 && (
                    <span className="mr-1.5 text-[11px] font-mono opacity-90">
                      ({favoriteIds.length})
                    </span>
                  )}
                  {active && (
                    <span className="absolute -bottom-0.5 left-0 right-0 h-0.5 rounded-full bg-white" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedPropertyId(null);
                setCreatingNew(false);
                setActiveTab('assistant');
              }}
              aria-label="المساعد الذكي"
              className={`md:hidden h-9 w-9 rounded-xl inline-flex items-center justify-center transition-colors ${
                activeTab === 'assistant'
                  ? 'bg-white text-[#0c6f53]'
                  : 'bg-white/16 hover:bg-white/24 text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedPropertyId(null);
                setCreatingNew(false);
                setActiveTab('scene3d');
              }}
              aria-label="المخطط ثلاثي الأبعاد"
              className="md:hidden h-9 w-9 rounded-xl bg-white/16 hover:bg-white/24 text-white inline-flex items-center justify-center transition-colors"
            >
              <Box className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedPropertyId(null);
                setCreatingNew(true);
              }}
              className="h-9 px-4 rounded-full bg-white text-[#0c6f53] text-xs font-bold hover:bg-[#e8f5f0] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة عقار</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Workspace */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 pt-4 pb-28 md:pb-10">
        {creatingNew ? (
          <Suspense
            fallback={
              <div className="b2-card rounded-2xl p-8 text-center text-xs font-semibold text-[#5b6d67] animate-pulse">
                جاري تحميل نموذج إضافة العقار...
              </div>
            }
          >
            <NewPropertyPage
              office={office}
              onCancel={() => setCreatingNew(false)}
              onCreate={async (listing) => {
                await onCreateProperty(listing);
                setCreatingNew(false);
                setActiveTab('listings');
              }}
            />
          </Suspense>
        ) : selectedProperty ? (
          <Suspense
            fallback={
              <div className="b2-card rounded-2xl p-8 text-center text-xs font-semibold text-[#5b6d67] animate-pulse">
                جاري تحميل تفاصيل العقار...
              </div>
            }
          >
            <PropertyDetailPage
              property={selectedProperty}
              currentOffice={office}
              currency={currency}
              isFavorite={favoriteIds.includes(selectedProperty.id)}
              onToggleFavorite={(e) => toggleFavorite(e, selectedProperty.id)}
              onBack={() => setSelectedPropertyId(null)}
              onToggleVisibility={onToggleVisibility}
              onChangeStatus={onChangeStatus}
              onDelete={onDeleteProperty}
            />
          </Suspense>
        ) : activeTab === 'assistant' ? (
          <Suspense
            fallback={
              <div className="b2-card rounded-2xl p-8 text-center text-xs font-semibold text-[#5b6d67] animate-pulse">
                جاري فتح المساعد الذكي...
              </div>
            }
          >
            <SmartAssistantPage
              office={office}
              scopedProperties={scopedProperties}
              currency={currency}
              onOpenProperty={openProperty}
            />
          </Suspense>
        ) : activeTab === 'scene3d' ? (
          <div className="space-y-4">
            <div className="b2-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-[#10201b]">
                  المخطط المعماري لمحافظة {gov.nameAr}
                </h1>
                <p className="text-xs text-[#5b6d67] mt-1">
                  يعرض {formatArabicPropertyCount(scopedProperties.length)} ضمن نطاق المحافظة المثبتة · اضغط على أي مجسم لفتح التفاصيل الكاملة.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#0c6f53] inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-[#a16f37]" />
                نطاق {gov.nameAr} المقفل
              </span>
            </div>

            <Suspense
              fallback={
                <div className="h-[520px] sm:h-[620px] rounded-2xl bg-[#eef2f0] animate-pulse flex items-center justify-center text-xs font-semibold text-[#5b6d67]">
                  جاري تحميل المخطط المعماري ثلاثي الأبعاد...
                </div>
              }
            >
              <PropertyScene3D
                properties={scopedProperties}
                selectedId={selectedPropertyId}
                onSelectProperty={openProperty}
                mode="district"
                heightClassName="h-[520px] sm:h-[620px]"
              />
            </Suspense>
          </div>
        ) : activeTab === 'favorites' ? (
          <div className="space-y-4">
            <div className="b2-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-[#10201b]">العقارات المفضلة</h1>
                <p className="text-xs text-[#5b6d67] mt-1">
                  {favoriteProperties.length > 0
                    ? `محفوظ لدينا ${formatArabicPropertyCount(favoriteProperties.length)} في محافظة ${gov.nameAr}`
                    : 'اضغط على أيقونة القلب في أي بطاقة عقار لحفظها والرجوع إليها بسرعة.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('listings')}
                className="h-9 px-4 rounded-xl bg-[#e8f5f0] text-[#0c6f53] text-xs font-bold hover:bg-[#d8efe6] transition-colors"
              >
                استعراض جميع العروض
              </button>
            </div>

            {favoriteProperties.length === 0 ? (
              <div className="b2-card rounded-2xl p-12 text-center space-y-2">
                <Heart className="w-9 h-9 text-[#9ab0a7] mx-auto mb-1" />
                <p className="text-base font-bold text-[#10201b]">قائمة المفضلة فارغة حالياً</p>
                <p className="text-xs text-[#5b6d67]">
                  احفظ العروض التي تهم عملاءك داخل {gov.nameAr} للوصول إليها فوراً.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                {favoriteProperties.map(renderPropertyCard)}
              </div>
            )}
          </div>
        ) : activeTab === 'account' ? (
          <div className="max-w-4xl mx-auto space-y-5">
            {/* Office Identity & Locked Governorate */}
            <section className="b2-card-strong rounded-2xl p-5 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-[#5b6d67] mb-1">
                    {isPreview ? 'وضع معاينة محلية' : 'حساب موثق'} · رخصة{' '}
                    <span className="font-mono" dir="ltr">
                      {office.licenseNumber}
                    </span>
                  </p>
                  <h1 className="text-2xl font-bold text-[#10201b]">{office.officeName}</h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('assistant')}
                    className="h-10 px-3.5 rounded-xl bg-[#e8f5f0] hover:bg-[#d8efe6] text-xs font-bold text-[#0c6f53] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Sparkles className="w-4 h-4" />
                    المساعد الذكي
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('scene3d')}
                    className="h-10 px-3.5 rounded-xl bg-[#e8f5f0] hover:bg-[#d8efe6] text-xs font-bold text-[#0c6f53] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Box className="w-4 h-4" />
                    المخطط 3D
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="h-10 px-4 rounded-xl bg-white hover:bg-[#f8faf9] border border-[#dce4e1] text-xs font-semibold text-[#2d3e38] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4" />
                    خروج
                  </button>
                </div>
              </div>

              {/* Permanent Governorate Lock Box */}
              <div className="rounded-xl bg-[#fbf4ea] border border-[#ebd7bb] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Lock className="w-5 h-5 text-[#a16f37] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-[#10201b]">
                      المحافظة المثبتة بشكل دائم: {gov.nameAr}
                    </p>
                    <p className="text-xs text-[#5b6d67] mt-0.5">
                      لا يمكن للمكتب تعديل هذه المحافظة. للتغيير في الحالات القصوى يرجى التواصل مع إدارة المنصة.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono text-[#7c582d]">{gov.code.toUpperCase()}</span>
              </div>
            </section>

            {/* Editable Profile Details */}
            <section className="b2-card rounded-2xl p-5 sm:p-7">
              <h2 className="text-lg font-bold text-[#10201b] mb-4">بيانات المكتب القابلة للتحديث</h2>
              <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="off-name" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                    اسم المكتب
                  </label>
                  <input
                    id="off-name"
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                  />
                </div>
                <div>
                  <label htmlFor="off-phone" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                    الهاتف
                  </label>
                  <input
                    id="off-phone"
                    type="tel"
                    dir="ltr"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm tabular-nums text-right focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                  />
                </div>
                <div>
                  <label htmlFor="off-district" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                    المنطقة
                  </label>
                  <input
                    id="off-district"
                    type="text"
                    value={editDistrict}
                    onChange={(e) => setEditDistrict(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                  />
                </div>
                <div className="sm:col-span-3 flex items-center gap-3">
                  <button
                    type="submit"
                    className="h-11 px-6 rounded-xl bg-[#118A68] text-white text-sm font-bold hover:bg-[#0c6f53] transition-colors"
                  >
                    حفظ التعديلات
                  </button>
                  {profileSaved && (
                    <span className="text-xs font-semibold text-[#118A68]">
                      تم تحديث بيانات المكتب بنجاح.
                    </span>
                  )}
                </div>
              </form>
            </section>
          </div>
        ) : activeTab === 'office' ? (
          <div className="max-w-4xl mx-auto space-y-5">
            {/* Office Identity & Locked Governorate */}
            <section className="b2-card-strong rounded-2xl p-5 sm:p-7 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="text-xs text-[#5b6d67] mb-1">
                    {isPreview ? 'وضع معاينة محلية' : 'حساب موثق'} · رخصة{' '}
                    <span className="font-mono" dir="ltr">
                      {office.licenseNumber}
                    </span>
                  </p>
                  <h1 className="text-2xl font-bold text-[#10201b]">{office.officeName}</h1>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('scene3d')}
                    className="h-10 px-3.5 rounded-xl bg-[#e8f5f0] hover:bg-[#d8efe6] text-xs font-bold text-[#0c6f53] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Box className="w-4 h-4" />
                    المخطط 3D
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="h-10 px-4 rounded-xl bg-white hover:bg-[#f8faf9] border border-[#dce4e1] text-xs font-semibold text-[#2d3e38] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4" />
                    خروج
                  </button>
                </div>
              </div>

              {/* Permanent Governorate Lock Box */}
              <div className="rounded-xl bg-[#fbf4ea] border border-[#ebd7bb] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Lock className="w-5 h-5 text-[#a16f37] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-[#10201b]">
                      المحافظة المثبتة بشكل دائم: {gov.nameAr}
                    </p>
                    <p className="text-xs text-[#5b6d67] mt-0.5">
                      لا يمكن للمكتب تعديل هذه المحافظة. للتغيير في الحالات القصوى يرجى التواصل مع إدارة المنصة.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono text-[#7c582d]">{gov.code.toUpperCase()}</span>
              </div>

              {/* Compact KPI strip */}
              <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#e3e9e7]">
                <div>
                  <p className="text-xs text-[#5b6d67]">عقارات مكتبي</p>
                  <p className="text-2xl font-bold text-[#10201b] tabular-nums mt-0.5">
                    {myProperties.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#5b6d67]">مشتركة بالشبكة</p>
                  <p className="text-2xl font-bold text-[#118A68] tabular-nums mt-0.5">
                    {myProperties.filter((p) => p.visibility === 'network').length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#5b6d67]">إجمالي {gov.nameAr}</p>
                  <p className="text-2xl font-bold text-[#10201b] tabular-nums mt-0.5">
                    {scopedProperties.length}
                  </p>
                </div>
              </div>
            </section>

            {/* Office's own listings quick access */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-[#10201b]">
                  عروض مكتبك ({myProperties.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setCreatingNew(true)}
                  className="text-xs font-bold text-[#118A68] hover:underline"
                >
                  + إضافة عرض جديد
                </button>
              </div>
              {myProperties.length === 0 ? (
                <div className="b2-card rounded-2xl p-8 text-center text-sm text-[#5b6d67]">
                  لم تقم بإضافة عقارات بعد ضمن محافظة {gov.nameAr}.
                </div>
              ) : (
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                  {myProperties.map(renderPropertyCard)}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* Default Tab: Reference-Inspired Search + Filter Strip + Sidebar + 2/3-Col Card Grid */
          <div className="space-y-4">
            {/* Search & Segmented Filter Band (Clean White Card echoing the reference) */}
            <section className="b2-card rounded-2xl p-3.5 sm:p-4 space-y-3">
              {/* Wide Rounded Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 text-[#6f827c] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <label htmlFor="prop-search" className="sr-only">
                  ابحث بالعنوان، المنطقة، أو الرقم التسلسلي
                </label>
                <input
                  id="prop-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث بالعنوان، الحي، أو الرقم التسلسلي..."
                  className="w-full h-11 pr-10 pl-4 rounded-xl bg-[#f3f6f5] border border-[#dce4e1] text-sm text-[#10201b] placeholder:text-[#6f827c] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                />
              </div>

              {/* Filter Chips / Interactive Controls Row (matching reference pill-button style!) */}
              <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  {/* Transaction Type Buttons: الكل / بيع / إيجار */}
                  {([
                    ['all', 'الكل'],
                    ['sale', 'بيع'],
                    ['rent', 'إيجار'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTxType(key)}
                      className={`h-8 sm:h-9 px-3.5 sm:px-4 rounded-full text-xs font-bold transition-colors whitespace-nowrap ${
                        txType === key
                          ? 'bg-[#118A68] text-white shadow-xs'
                          : 'bg-white border border-[#dce4e1] text-[#2d3e38] hover:border-[#118A68]/50 hover:text-[#118A68]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}

                  {/* Locked Governorate Display matching reference dropdown silhouette */}
                  <span
                    title="المحافظة مثبتة بشكل دائم على مستوى الحساب"
                    className="h-8 sm:h-9 px-3 rounded-full bg-[#fbf4ea] border border-[#ebd7bb] text-xs font-bold text-[#7c582d] inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5 text-[#a16f37]" />
                    <span>{gov.nameAr}</span>
                  </span>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    {/* Scope Filter Select */}
                    <select
                      aria-label="تصفية حسب النطاق"
                      value={scope}
                      onChange={(e) => setScope(e.target.value as 'all' | 'mine' | 'network')}
                      className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-white border border-[#dce4e1] text-[11px] sm:text-xs font-semibold text-[#2d3e38] focus:outline-none focus:border-[#118A68]"
                    >
                      <option value="all">كل العروض</option>
                      <option value="mine">عقارات مكتبي</option>
                      <option value="network">شبكة المكاتب</option>
                    </select>

                    {/* Category Filter Select */}
                    <select
                      aria-label="تصفية حسب الفئة"
                      value={category}
                      onChange={(e) => setCategory(e.target.value as 'all' | PropertyCategory)}
                      className="h-8 sm:h-9 px-2.5 sm:px-3 rounded-full bg-white border border-[#dce4e1] text-[11px] sm:text-xs font-semibold text-[#2d3e38] focus:outline-none focus:border-[#118A68]"
                    >
                      <option value="all">كل الفئات</option>
                      {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Currency Switcher: IQD / USD */}
                  <div
                    className="inline-flex items-center p-0.5 rounded-full bg-[#eef2f0] border border-[#dce4e1] shrink-0"
                    role="group"
                    aria-label="اختيار العملة"
                  >
                    <button
                      type="button"
                      onClick={() => setCurrency('iqd')}
                      className={`h-7 px-2.5 sm:px-3 rounded-full text-[11px] font-bold transition-colors whitespace-nowrap ${
                        currency === 'iqd'
                          ? 'bg-white text-[#118A68] shadow-xs'
                          : 'text-[#5b6d67] hover:text-[#10201b]'
                      }`}
                    >
                      د.ع
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrency('usd')}
                      className={`h-7 px-2.5 sm:px-3 rounded-full text-[11px] font-bold transition-colors whitespace-nowrap ${
                        currency === 'usd'
                          ? 'bg-white text-[#118A68] shadow-xs'
                          : 'text-[#5b6d67] hover:text-[#10201b]'
                      }`}
                    >
                      $
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* Desktop Split: Main Property Grid (Start / Right in RTL) + Map & Stats Sidebar (End / Left in RTL) */}
            <div className="flex flex-col lg:flex-row gap-4 sm:gap-5 items-start">
              {/* Primary Feed Column */}
              <div className="flex-1 w-full space-y-3 min-w-0">
                <div className="flex items-center justify-between px-1">
                  <div className="text-xs sm:text-sm font-bold text-[#10201b]">
                    <span>عروض {gov.nameAr}</span>
                    <span className="text-[#5b6d67] font-medium mr-2">
                      · {formatArabicPropertyCount(filteredProperties.length)}
                    </span>
                  </div>
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-[#5b6d67]">
                    <ShieldCheck className="w-4 h-4 text-[#118A68]" />
                    {isPreview ? 'معاينة محلية' : 'تزامن لحظي'}
                  </span>
                </div>

                {filteredProperties.length === 0 ? (
                  <div className="b2-card rounded-2xl p-10 text-center space-y-2">
                    <p className="text-base font-bold text-[#10201b]">لا توجد نتائج مطابقة</p>
                    <p className="text-xs text-[#5b6d67]">
                      جرّب تعديل خيارات التصفية أو البحث برقم تسلسلي آخر ضمن محافظة {gov.nameAr}.
                    </p>
                  </div>
                ) : (
                  <div
                    className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4"
                    data-testid="property-grid"
                  >
                    {filteredProperties.map(renderPropertyCard)}
                  </div>
                )}

                {/* Quiet contact footer */}
                <div className="hidden sm:flex items-center justify-between text-xs text-[#5b6d67] pt-3 px-1">
                  <span>{office.officeName} · شبكة B2 المغلقة لمحافظة {gov.nameAr}</span>
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#118A68]" />
                    <span dir="ltr">{office.phone}</span>
                  </span>
                </div>
              </div>

              {/* Reference-Inspired Desktop Left Sidebar: Mini Map + Stats + Smart Assistant */}
              <aside className="hidden lg:flex flex-col gap-4 w-[280px] shrink-0 sticky top-[76px]">
                <GovernorateMapCard
                  governorate={office.governorate}
                  onOpen3D={() => setActiveTab('scene3d')}
                />

                {/* Clean Summary Stats Card */}
                <div className="b2-card rounded-2xl p-4 space-y-3">
                  <h3 className="text-xs font-bold text-[#10201b]">ملخص شبكة {gov.nameAr}</h3>
                  <div className="divide-y divide-[#edf1ef] text-xs">
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-[#5b6d67]">إجمالي عروض المحافظة</span>
                      <span className="font-bold text-[#10201b] tabular-nums">
                        {scopedProperties.length}
                      </span>
                    </div>
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-[#5b6d67]">عقارات مكتبي</span>
                      <span className="font-bold text-[#118A68] tabular-nums">
                        {myProperties.length}
                      </span>
                    </div>
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-[#5b6d67] inline-flex items-center gap-1">
                        <Globe className="w-3.5 h-3.5 text-[#6f827c]" />
                        عروض الشبكة المغلقة
                      </span>
                      <span className="font-bold text-[#10201b] tabular-nums">
                        {networkCount}
                      </span>
                    </div>
                    <div className="pt-2 flex items-center justify-between">
                      <span className="text-[#5b6d67]">المفضلة المحفوظة</span>
                      <span className="font-bold text-[#10201b] tabular-nums">
                        {favoriteProperties.length}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Smart Assistant Quick Card */}
                <div className="b2-card rounded-2xl p-4 space-y-2.5 bg-gradient-to-br from-[#e8f5f0] to-white border-[#cce5da]">
                  <div className="flex items-center gap-2 text-[#0c6f53]">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <h3 className="text-xs font-bold">المساعد الذكي B2</h3>
                  </div>
                  <p className="text-[11px] text-[#455a53] leading-relaxed">
                    اسأل باللهجة العراقية أو الكردية أو التركمانية للبحث داخل {gov.nameAr} فوراً.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('assistant')}
                    className="w-full h-9 rounded-xl bg-[#118A68] hover:bg-[#0c6f53] text-white text-xs font-bold transition-colors"
                  >
                    فتح المساعد الذكي
                  </button>
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>

      {/* Interactive iOS-Style Liquid Glass Floating Pill Bottom Navigation Bar */}
      <FloatingGlassDock
        ariaLabel="التنقل السفلي للجوال"
        items={[
          {
            id: 'home',
            label: 'الرئيسية',
            icon: Home,
            active: activeTab === 'listings' && !selectedProperty && !creatingNew,
            onClick: () => {
              setSelectedPropertyId(null);
              setCreatingNew(false);
              setActiveTab('listings');
            },
          },
          {
            id: 'favorites',
            label: 'المفضلة',
            icon: Heart,
            active: activeTab === 'favorites' && !selectedProperty && !creatingNew,
            onClick: () => {
              setSelectedPropertyId(null);
              setCreatingNew(false);
              setActiveTab('favorites');
            },
          },
          {
            id: 'add',
            label: 'إضافة عقار',
            icon: PlusCircle,
            active: creatingNew,
            onClick: () => {
              setSelectedPropertyId(null);
              setCreatingNew(true);
            },
          },
          {
            id: 'office',
            label: 'عقاري',
            icon: Building2,
            active: activeTab === 'office' && !selectedProperty && !creatingNew,
            onClick: () => {
              setSelectedPropertyId(null);
              setCreatingNew(false);
              setActiveTab('office');
            },
          },
          {
            id: 'account',
            label: 'حسابي',
            icon: User,
            active: activeTab === 'account' && !selectedProperty && !creatingNew,
            onClick: () => {
              setSelectedPropertyId(null);
              setCreatingNew(false);
              setActiveTab('account');
            },
          },
        ]}
      />
    </div>
  );
}
