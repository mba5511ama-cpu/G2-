import React, { lazy, Suspense, useState } from 'react';
import {
  ArrowRight,
  BedDouble,
  Bath,
  Maximize2,
  Layers,
  MapPin,
  Lock,
  Globe,
  Phone,
  Trash2,
  Building2,
  Check,
  Heart,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  GOVERNORATE_MAP,
  STATUS_LABELS,
  TX_TYPE_LABELS,
  type ListingStatus,
  type ListingVisibility,
  type OfficeAccount,
  type PropertyListing,
} from '../../types/b2';
import { formatIqdNumber, formatUsdPrice, getPropertySerialCode } from '../../utils/b2Rules';
import { PropertyImage } from '../../components/PropertyImage';
import type { CurrencyMode } from './OfficePortal';

const PropertyScene3D = lazy(() =>
  import('../../components/three/PropertyScene3D').then((m) => ({ default: m.PropertyScene3D }))
);

interface PropertyDetailPageProps {
  property: PropertyListing;
  currentOffice: OfficeAccount;
  currency: CurrencyMode;
  isFavorite: boolean;
  onToggleFavorite: (e: React.MouseEvent) => void;
  onBack: () => void;
  onToggleVisibility: (id: string, next: ListingVisibility) => Promise<void>;
  onChangeStatus: (id: string, next: ListingStatus) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function PropertyDetailPage({
  property,
  currentOffice,
  currency,
  isFavorite,
  onToggleFavorite,
  onBack,
  onToggleVisibility,
  onChangeStatus,
  onDelete,
}: PropertyDetailPageProps) {
  const isOwner =
    property.officeId === currentOffice.id || property.ownerUid === currentOffice.ownerUid;
  const gov = GOVERNORATE_MAP[property.governorate];
  const serial = getPropertySerialCode(property);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleVisibilityToggle = async () => {
    setBusy(true);
    setFeedback(null);
    const next: ListingVisibility = property.visibility === 'network' ? 'private' : 'network';
    try {
      await onToggleVisibility(property.id, next);
      setFeedback(
        next === 'network'
          ? 'تمت مشاركة العقار مع المكاتب المعتمدة في محافظتك.'
          : 'أصبح العقار خاصاً بمكتبك فقط.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (next: ListingStatus) => {
    setBusy(true);
    setFeedback(null);
    try {
      await onChangeStatus(property.id, next);
      setFeedback(`تم تحديث حالة العقار إلى: ${STATUS_LABELS[next]}`);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      await onDelete(property.id);
      onBack();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Full-page back bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="b2-card h-10 px-4 rounded-xl inline-flex items-center gap-2 text-sm font-semibold text-[#10201b] hover:text-[#118A68] hover:border-[#118A68]/40 transition-colors whitespace-nowrap"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى القائمة</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleFavorite}
            className={`h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              isFavorite
                ? 'bg-[#118A68] border-[#118A68] text-white'
                : 'bg-white border-[#dce4e1] text-[#2d3e38] hover:border-[#118A68]/50 hover:text-[#118A68]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            <span>{isFavorite ? 'محفوظ في المفضلة' : 'حفظ بالمفضلة'}</span>
          </button>
          <div className="hidden sm:flex text-xs font-semibold text-[#7c582d] bg-[#fbf4ea] border border-[#ebd7bb] h-10 px-3 rounded-xl items-center gap-1.5 whitespace-nowrap">
            <Lock className="w-3.5 h-3.5 text-[#a16f37]" />
            <span>محافظة {gov.nameAr}</span>
          </div>
        </div>
      </div>

      {/* Hero Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-3xl overflow-hidden shadow-[0_12px_36px_rgba(15,23,42,0.08)]">
          <PropertyImage
            src={property.imageUrl}
            alt={property.title}
            aspectClassName="aspect-[4/3] lg:h-full"
            className="w-full h-full"
            priority
          />
        </div>

        <div className="lg:col-span-5 b2-glass-strong rounded-3xl p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5b6d67] mb-2">
              <div className="flex items-center gap-2">
                <span>{TX_TYPE_LABELS[property.txType]}</span>
                <span aria-hidden="true">·</span>
                <span>{CATEGORY_LABELS[property.category]}</span>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#118A68]">{STATUS_LABELS[property.status]}</span>
              </div>
              <span className="font-mono text-[#6a7c76]" dir="ltr">
                {serial}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-[#10201b] leading-snug mb-3">
              {property.title}
            </h1>

            <div className="mb-4 space-y-1">
              <p className="text-2xl sm:text-3xl font-bold text-[#118A68] tabular-nums">
                {currency === 'iqd' ? (
                  <>
                    <span dir="ltr">{formatIqdNumber(property.priceUsd)}</span>{' '}
                    <span className="text-base font-bold">د.ع</span>
                  </>
                ) : (
                  <span dir="ltr">{formatUsdPrice(property.priceUsd, 'sale')}</span>
                )}
                {property.txType === 'rent' && (
                  <span className="text-base font-medium text-[#5b6d67]"> / شهرياً</span>
                )}
              </p>
              <p className="text-xs text-[#5b6d67] tabular-nums">
                يعادل تقريباً:{' '}
                <span dir="ltr" className="font-semibold text-[#2d3e38]">
                  {currency === 'iqd'
                    ? formatUsdPrice(property.priceUsd, 'sale')
                    : `${formatIqdNumber(property.priceUsd)} د.ع`}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 text-sm text-slate-600 mb-5">
              <MapPin className="w-4 h-4 text-b2-bronze shrink-0" />
              <span>
                {gov.nameAr} — {property.district}
              </span>
            </div>

            {/* Clean inline spec row */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-3 pt-4 border-t border-slate-200/80 text-sm">
              <div className="flex items-center gap-2 text-slate-700">
                <Maximize2 className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="tabular-nums font-semibold">{property.areaSqm} م²</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Layers className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="tabular-nums font-semibold">{property.floors} طابق</span>
              </div>
              {property.bedrooms > 0 && (
                <div className="flex items-center gap-2 text-slate-700">
                  <BedDouble className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="tabular-nums font-semibold">{property.bedrooms} غرف</span>
                </div>
              )}
              {property.bathrooms > 0 && (
                <div className="flex items-center gap-2 text-slate-700">
                  <Bath className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="tabular-nums font-semibold">{property.bathrooms} حمام</span>
                </div>
              )}
            </div>
          </div>

          {/* Office Attribution & Visibility */}
          <div className="pt-4 border-t border-slate-200/80 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <Building2 className="w-4 h-4 text-b2-petrol" />
                {property.officeName}
              </span>
              <span className="inline-flex items-center gap-1">
                {property.visibility === 'network' ? (
                  <>
                    <Globe className="w-3.5 h-3.5 text-b2-petrol" />
                    مشترك بالشبكة
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-b2-bronze" />
                    خاص بالمكتب
                  </>
                )}
              </span>
            </div>

            {!isOwner && (
              <a
                href={`tel:${currentOffice.phone.replace(/\s/g, '')}`}
                className="w-full h-11 rounded-xl bg-b2-petrol text-white text-sm font-semibold hover:bg-b2-petrol-dark transition-colors inline-flex items-center justify-center gap-2"
              >
                <Phone className="w-4 h-4" />
                التنسيق المباشر مع المكتب المالك
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div className="b2-glass rounded-2xl px-4 py-3 text-sm text-b2-petrol font-medium flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Owner Management Controls */}
      {isOwner && (
        <section className="b2-glass rounded-3xl p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">إدارة العقار وخصوصية المشاركة</h2>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={handleVisibilityToggle}
              className="h-11 px-4 rounded-xl bg-b2-petrol text-white text-xs sm:text-sm font-semibold hover:bg-b2-petrol-dark transition-colors inline-flex items-center gap-2 disabled:opacity-60"
            >
              {property.visibility === 'network' ? (
                <>
                  <Lock className="w-4 h-4" />
                  تحويل إلى خاص بمكتبي فقط
                </>
              ) : (
                <>
                  <Globe className="w-4 h-4" />
                  مشاركة مع مكاتب {gov.nameAr}
                </>
              )}
            </button>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70">
              {(['available', 'reserved', 'closed'] as ListingStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  disabled={busy}
                  onClick={() => handleStatusChange(st)}
                  className={`h-9 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                    property.status === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {STATUS_LABELS[st]}
                </button>
              ))}
            </div>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="h-11 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 text-xs sm:text-sm font-semibold transition-colors inline-flex items-center gap-1.5 mr-auto"
              >
                <Trash2 className="w-4 h-4" />
                حذف العقار
              </button>
            ) : (
              <div className="flex items-center gap-2 mr-auto">
                <span className="text-xs text-red-700 font-medium">تأكيد الحذف؟</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleDelete}
                  className="h-9 px-3 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                >
                  نعم، احذف
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-9 px-3 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                >
                  إلغاء
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Description & Features */}
      <section className="b2-glass rounded-3xl p-6 sm:p-7 space-y-4">
        <h2 className="text-lg font-bold text-slate-900">التفاصيل والمواصفات المعمارية</h2>
        <p className="text-sm sm:text-[15px] text-slate-700 leading-relaxed max-w-3xl">
          {property.description}
        </p>

        {property.features.length > 0 && (
          <div className="pt-3 border-t border-slate-200/70">
            <h3 className="text-xs font-semibold text-slate-500 mb-2">أبرز المميزات</h3>
            <p className="text-sm text-slate-800 leading-relaxed">
              {property.features.join('  ·  ')}
            </p>
          </div>
        )}
      </section>

      {/* Embedded Interactive 3D Architectural Massing Viewer */}
      <section className="b2-glass rounded-3xl p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-slate-900">المجسم المعماري ثلاثي الأبعاد</h2>
          <span className="text-xs text-slate-500">
            {CATEGORY_LABELS[property.category]} · {property.floors} طابق · عرض تفاعلي
          </span>
        </div>
        <Suspense
          fallback={
            <div className="h-[340px] sm:h-[420px] rounded-2xl bg-[#eef2f0] animate-pulse flex items-center justify-center text-xs font-semibold text-[#5b6d67]">
              جاري تحميل المجسم ثلاثي الأبعاد...
            </div>
          }
        >
          <PropertyScene3D properties={[property]} mode="single" heightClassName="h-[340px] sm:h-[420px]" />
        </Suspense>
      </section>
    </div>
  );
}
