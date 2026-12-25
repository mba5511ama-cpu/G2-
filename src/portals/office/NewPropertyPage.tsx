import React, { useState } from 'react';
import { ArrowRight, Lock, AlertCircle } from 'lucide-react';
import {
  CATEGORY_LABELS,
  GOVERNORATE_MAP,
  type ListingTxType,
  type ListingVisibility,
  type OfficeAccount,
  type PropertyCategory,
  type PropertyListing,
} from '../../types/b2';
import { validateListingInput } from '../../utils/b2Rules';
import { PROPERTY_IMAGES } from '../../data/seedData';

interface NewPropertyPageProps {
  office: OfficeAccount;
  onCancel: () => void;
  onCreate: (listing: Omit<PropertyListing, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
}

const IMAGE_PRESETS: Array<{ label: string; url: string }> = [
  { label: 'فيلا حديثة', url: PROPERTY_IMAGES.baghdadVilla },
  { label: 'برج سكني', url: PROPERTY_IMAGES.erbilTower },
  { label: 'مبنى إداري', url: PROPERTY_IMAGES.kirkukOffice },
  { label: 'منزل حجري', url: PROPERTY_IMAGES.sulaymaniyahVilla },
  { label: 'مجمع تجاري', url: PROPERTY_IMAGES.basraCommercial },
  { label: 'تصميم داخلي', url: PROPERTY_IMAGES.penthouseInterior },
];

export function NewPropertyPage({ office, onCancel, onCreate }: NewPropertyPageProps) {
  const gov = GOVERNORATE_MAP[office.governorate];
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [txType, setTxType] = useState<ListingTxType>('sale');
  const [category, setCategory] = useState<PropertyCategory>('villa');
  const [district, setDistrict] = useState('');
  const [priceUsd, setPriceUsd] = useState('');
  const [areaSqm, setAreaSqm] = useState('');
  const [bedrooms, setBedrooms] = useState('4');
  const [bathrooms, setBathrooms] = useState('3');
  const [floors, setFloors] = useState('2');
  const [visibility, setVisibility] = useState<ListingVisibility>('network');
  const [featuresText, setFeaturesText] = useState('كراج خاص، مولد مركزي، عزل حراري');
  const [imageUrl, setImageUrl] = useState(IMAGE_PRESETS[0].url);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = {
      title: title.trim(),
      description: description.trim(),
      district: district.trim(),
      priceUsd: Number(priceUsd),
      areaSqm: Number(areaSqm),
      bedrooms: Number.parseInt(bedrooms || '0', 10),
      bathrooms: Number.parseInt(bathrooms || '0', 10),
      floors: Number.parseInt(floors || '1', 10),
      txType,
      category,
    };

    const check = validateListingInput(parsed);
    if (!check.valid) {
      setError(check.error || 'يرجى التحقق من البيانات المدخلة.');
      return;
    }

    const features = featuresText
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    setSaving(true);
    try {
      await onCreate({
        officeId: office.id,
        ownerUid: office.ownerUid,
        officeName: office.officeName,
        governorate: office.governorate, // Locked to office governorate
        ...parsed,
        visibility,
        status: 'available',
        imageUrl,
        features,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حفظ العقار.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-10">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onCancel}
          className="b2-glass h-11 px-4 rounded-xl inline-flex items-center gap-2 text-sm font-semibold text-slate-800 hover:text-b2-petrol transition-colors"
        >
          <ArrowRight className="w-4 h-4" />
          إلغاء والعودة
        </button>
      </div>

      <div className="b2-glass-strong rounded-3xl p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">إضافة عقار جديد</h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            يُربط العقار تلقائياً بمحافظة مكتبك المثبتة ({gov.nameAr}) مع إمكانية اختيار الخصوصية.
          </p>
        </div>

        {/* Locked Governorate indicator */}
        <div className="rounded-2xl bg-slate-100/90 border border-slate-200 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Lock className="w-4 h-4 text-b2-bronze shrink-0" />
            <span>المحافظة المثبتة: {gov.nameAr}</span>
          </div>
          <span className="text-xs text-slate-500">مقفلة على مستوى الحساب</span>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs sm:text-sm text-red-800 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="np-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
              عنوان العرض
            </label>
            <input
              id="np-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: فيلا معمارية حديثة في المنصور"
              className="w-full h-11 px-3.5 rounded-xl bg-white/90 border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-b2-petrol/30 focus:border-b2-petrol"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="np-tx" className="block text-xs font-semibold text-slate-700 mb-1.5">
                نوع العملية
              </label>
              <select
                id="np-tx"
                value={txType}
                onChange={(e) => setTxType(e.target.value as ListingTxType)}
                className="w-full h-11 px-3 rounded-xl bg-white/90 border border-slate-200 text-sm"
              >
                <option value="sale">للبيع</option>
                <option value="rent">للإيجار</option>
              </select>
            </div>
            <div>
              <label htmlFor="np-cat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                فئة العقار
              </label>
              <select
                id="np-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value as PropertyCategory)}
                className="w-full h-11 px-3 rounded-xl bg-white/90 border border-slate-200 text-sm"
              >
                {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="np-vis" className="block text-xs font-semibold text-slate-700 mb-1.5">
                الخصوصية
              </label>
              <select
                id="np-vis"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as ListingVisibility)}
                className="w-full h-11 px-3 rounded-xl bg-white/90 border border-slate-200 text-sm"
              >
                <option value="network">مشترك مع مكاتب {gov.nameAr}</option>
                <option value="private">خاص بمكتبي فقط</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="np-district" className="block text-xs font-semibold text-slate-700 mb-1.5">
                الحي أو المنطقة
              </label>
              <input
                id="np-district"
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="المنصور / الجادرية"
                className="w-full h-11 px-3.5 rounded-xl bg-white/90 border border-slate-200 text-sm"
                required
              />
            </div>
            <div>
              <label htmlFor="np-price" className="block text-xs font-semibold text-slate-700 mb-1.5">
                السعر بالدولار ($)
              </label>
              <input
                id="np-price"
                type="number"
                min={1}
                value={priceUsd}
                onChange={(e) => setPriceUsd(e.target.value)}
                placeholder="450000"
                className="w-full h-11 px-3.5 rounded-xl bg-white/90 border border-slate-200 text-sm tabular-nums"
                required
              />
            </div>
            <div>
              <label htmlFor="np-area" className="block text-xs font-semibold text-slate-700 mb-1.5">
                المساحة (م²)
              </label>
              <input
                id="np-area"
                type="number"
                min={1}
                value={areaSqm}
                onChange={(e) => setAreaSqm(e.target.value)}
                placeholder="350"
                className="w-full h-11 px-3.5 rounded-xl bg-white/90 border border-slate-200 text-sm tabular-nums"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label htmlFor="np-beds" className="block text-xs font-semibold text-slate-700 mb-1.5">
                غرف النوم
              </label>
              <input
                id="np-beds"
                type="number"
                min={0}
                max={40}
                value={bedrooms}
                onChange={(e) => setBedrooms(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-white/90 border border-slate-200 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="np-baths" className="block text-xs font-semibold text-slate-700 mb-1.5">
                الحمامات
              </label>
              <input
                id="np-baths"
                type="number"
                min={0}
                max={40}
                value={bathrooms}
                onChange={(e) => setBathrooms(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-white/90 border border-slate-200 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="np-floors" className="block text-xs font-semibold text-slate-700 mb-1.5">
                الطوابق
              </label>
              <input
                id="np-floors"
                type="number"
                min={1}
                max={120}
                value={floors}
                onChange={(e) => setFloors(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-white/90 border border-slate-200 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="np-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              الوصف التفصيلي
            </label>
            <textarea
              id="np-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="اكتب وصفاً دقيقاً لحالة البناء، الواجهة، والخدمات المتاحة..."
              className="w-full p-3.5 rounded-xl bg-white/90 border border-slate-200 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-b2-petrol/30 focus:border-b2-petrol"
              required
            />
          </div>

          <div>
            <label htmlFor="np-features" className="block text-xs font-semibold text-slate-700 mb-1.5">
              المميزات (مفصولة بفاصلة)
            </label>
            <input
              id="np-features"
              type="text"
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-white/90 border border-slate-200 text-sm"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-700 mb-2">اختر صورة العرض المعمارية</p>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {IMAGE_PRESETS.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => setImageUrl(preset.url)}
                  className={`rounded-xl overflow-hidden border-2 transition-all ${
                    imageUrl === preset.url
                      ? 'border-b2-petrol ring-2 ring-b2-petrol/20'
                      : 'border-transparent opacity-80 hover:opacity-100'
                  }`}
                >
                  <img
                    src={preset.url}
                    alt={preset.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-14 object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-b2-petrol text-white font-semibold text-sm hover:bg-b2-petrol-dark transition-colors disabled:opacity-60"
          >
            {saving ? 'جاري النشر...' : 'حفظ ونشر العقار'}
          </button>
        </form>
      </div>
    </div>
  );
}
