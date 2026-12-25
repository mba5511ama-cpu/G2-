import React, { useEffect, useState } from 'react';
import {
  Building2,
  Database,
  Lock,
  LogOut,
  Shield,
  Copy,
  Check,
  Download,
  History,
  AlertCircle,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  GOVERNORATES,
  GOVERNORATE_MAP,
  OFFICE_STATUS_LABELS,
  STATUS_LABELS,
  TX_TYPE_LABELS,
  type AuditLogEntry,
  type GovernorateCode,
  type ListingStatus,
  type OfficeAccount,
  type OfficeStatus,
  type PropertyListing,
} from '../../types/b2';
import { formatUsdPrice, validateGovernorateChange } from '../../utils/b2Rules';
import { B2Logo } from '../../components/B2Logo';

type AdminTab = 'offices' | 'properties' | 'supabase' | 'audit';

interface AdminPortalProps {
  adminEmail: string;
  isPreview: boolean;
  offices: OfficeAccount[];
  properties: PropertyListing[];
  auditLogs: AuditLogEntry[];
  onChangeOfficeStatus: (officeId: string, status: OfficeStatus) => Promise<void>;
  onOverrideGovernorate: (params: {
    officeId: string;
    nextGovernorate: GovernorateCode;
    reason: string;
  }) => Promise<void>;
  onModerateProperty: (propertyId: string, status: ListingStatus) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function AdminPortal({
  adminEmail,
  isPreview,
  offices,
  properties,
  auditLogs,
  onChangeOfficeStatus,
  onOverrideGovernorate,
  onModerateProperty,
  onSignOut,
}: AdminPortalProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('offices');
  const [selectedOfficeId, setSelectedOfficeId] = useState<string | null>(null);
  const [targetGov, setTargetGov] = useState<GovernorateCode>('baghdad');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [overrideSuccess, setOverrideSuccess] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [sqlText, setSqlText] = useState<string>('');
  const [sqlLoading, setSqlLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (activeTab !== 'supabase' || sqlText) return;
    setSqlLoading(true);
    fetch('/api/supabase-schema')
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error('تعذر جلب ملف SQL'))))
      .then((text) => setSqlText(text))
      .catch(() => setSqlText('-- تعذر تحميل ملف /supabase/schema.sql من الخادم'))
      .finally(() => setSqlLoading(false));
  }, [activeTab, sqlText]);

  const selectedOffice = offices.find((o) => o.id === selectedOfficeId) ?? null;

  const handleOpenOverride = (office: OfficeAccount) => {
    setSelectedOfficeId(office.id);
    setTargetGov(office.governorate);
    setOverrideReason('');
    setOverrideError(null);
    setOverrideSuccess(null);
  };

  const handleSubmitOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOffice) return;
    setOverrideError(null);
    setOverrideSuccess(null);

    const check = validateGovernorateChange({
      actorRole: 'admin',
      currentGovernorate: selectedOffice.governorate,
      nextGovernorate: targetGov,
      governorateLocked: selectedOffice.governorateLocked,
      reason: overrideReason,
    });
    if (!check.valid) {
      setOverrideError(check.error || 'تعذر تنفيذ التعديل.');
      return;
    }

    setSaving(true);
    try {
      await onOverrideGovernorate({
        officeId: selectedOffice.id,
        nextGovernorate: targetGov,
        reason: overrideReason.trim(),
      });
      setOverrideSuccess(
        `تم تعديل المحافظة المثبتة لمكتب «${selectedOffice.officeName}» إلى ${GOVERNORATE_MAP[targetGov].nameAr} وتوثيق العملية في سجل التدقيق.`
      );
      setOverrideReason('');
    } catch (err) {
      setOverrideError(err instanceof Error ? err.message : 'فشل التعديل الإداري.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopySql = async () => {
    if (!sqlText) return;
    await navigator.clipboard.writeText(sqlText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadSql = () => {
    if (!sqlText) return;
    const blob = new Blob([sqlText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'b2-supabase-schema-rls.sql';
    a.click();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'offices', label: 'المكاتب', icon: <Building2 className="w-4 h-4" /> },
    { id: 'properties', label: 'العقارات', icon: <Shield className="w-4 h-4" /> },
    { id: 'supabase', label: 'مخطط Supabase', icon: <Database className="w-4 h-4" /> },
    { id: 'audit', label: 'سجل التدقيق', icon: <History className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Physically Separated Admin Portal Top Bar (deep forest emerald vs bright emerald office bar) */}
      <header className="sticky top-0 z-30 bg-[#093529] text-white border-b border-[#114a3a]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-[60px] flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5 shrink-0">
            <B2Logo variant="light" size="sm" />
            <span className="text-xs font-semibold text-emerald-200 border-r border-white/20 pr-2.5">
              لوحة الإدارة
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6" aria-label="أقسام الإدارة">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === tab.id ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-amber-400" />
                )}
              </button>
            ))}
          </nav>

          <button
            type="button"
            onClick={onSignOut}
            className="h-9 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-20 md:pb-10 space-y-6">
        {/* Top Metrics Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="b2-glass rounded-2xl p-4">
            <p className="text-xs text-slate-500">المكاتب المسجلة</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{offices.length}</p>
          </div>
          <div className="b2-glass rounded-2xl p-4">
            <p className="text-xs text-slate-500">مكاتب نشطة</p>
            <p className="text-2xl font-bold text-b2-petrol tabular-nums mt-1">
              {offices.filter((o) => o.status === 'active').length}
            </p>
          </div>
          <div className="b2-glass rounded-2xl p-4">
            <p className="text-xs text-slate-500">إجمالي العقارات</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{properties.length}</p>
          </div>
          <div className="b2-glass rounded-2xl p-4">
            <p className="text-xs text-slate-500">حساب المشرف</p>
            <p className={`text-sm font-semibold text-slate-800 truncate mt-1.5 ${isPreview ? '' : 'font-mono text-xs'}`} dir={isPreview ? 'rtl' : 'ltr'}>
              {isPreview ? 'معاينة إدارية' : adminEmail}
            </p>
          </div>
        </div>

        {/* Tab: Offices Management & Emergency Governorate Override */}
        {activeTab === 'offices' && (
          <div className="space-y-5">
            {selectedOffice && (
              <section className="b2-glass-strong rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      تعديل استثنائي للمحافظة المثبتة — {selectedOffice.officeName}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      المحافظة الحالية:{' '}
                      <strong>{GOVERNORATE_MAP[selectedOffice.governorate].nameAr}</strong> · يُوثَّق كل تغيير تلقائياً في سجل التدقيق.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedOfficeId(null)}
                    className="text-xs font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5"
                  >
                    إغلاق
                  </button>
                </div>

                {overrideError && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{overrideError}</span>
                  </div>
                )}
                {overrideSuccess && (
                  <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{overrideSuccess}</span>
                  </div>
                )}

                <form onSubmit={handleSubmitOverride} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-3">
                    <label htmlFor="adm-gov" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      المحافظة الجديدة
                    </label>
                    <select
                      id="adm-gov"
                      value={targetGov}
                      onChange={(e) => setTargetGov(e.target.value as GovernorateCode)}
                      className="w-full h-11 px-3 rounded-xl bg-white border border-slate-200 text-sm"
                    >
                      {GOVERNORATES.map((g) => (
                        <option key={g.code} value={g.code}>
                          {g.nameAr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-6">
                    <label htmlFor="adm-reason" className="block text-xs font-semibold text-slate-700 mb-1.5">
                      سبب التدخل الإداري (إلزامي لسجل التدقيق)
                    </label>
                    <input
                      id="adm-reason"
                      type="text"
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="مثال: انتقال رسمي للمقر بموجب كتاب مجاز"
                      className="w-full h-11 px-3.5 rounded-xl bg-white border border-slate-200 text-sm"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full h-11 rounded-xl bg-b2-petrol text-white text-sm font-semibold hover:bg-b2-petrol-dark transition-colors disabled:opacity-60"
                    >
                      {saving ? 'جاري التحديث...' : 'تأكيد تغيير المحافظة'}
                    </button>
                  </div>
                </form>
              </section>
            )}

            <section className="b2-glass rounded-3xl overflow-hidden">
              <div className="p-5 border-b border-slate-200/70">
                <h2 className="text-base font-bold text-slate-900">إدارة حسابات المكاتب العقارية</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead className="bg-slate-100/70 text-xs text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-semibold">المكتب</th>
                      <th className="py-3 px-4 font-semibold">الرخصة</th>
                      <th className="py-3 px-4 font-semibold">المحافظة المثبتة</th>
                      <th className="py-3 px-4 font-semibold">الحالة</th>
                      <th className="py-3 px-4 font-semibold">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60">
                    {offices.map((office) => (
                      <tr key={office.id} className="hover:bg-white/60 transition-colors">
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-slate-900">{office.officeName}</p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            <span dir="ltr" className="inline-block">{office.phone}</span>
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-xs text-slate-700">
                          {office.licenseNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 text-slate-800 font-medium">
                            <Lock className="w-3.5 h-3.5 text-b2-bronze" />
                            {GOVERNORATE_MAP[office.governorate].nameAr}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="text-xs font-semibold text-slate-700">
                            {OFFICE_STATUS_LABELS[office.status]}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenOverride(office)}
                              className="h-8 px-3 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
                            >
                              تغيير المحافظة
                            </button>
                            {office.status !== 'active' ? (
                              <button
                                type="button"
                                onClick={() => void onChangeOfficeStatus(office.id, 'active')}
                                className="h-8 px-3 rounded-lg bg-b2-petrol text-white text-xs font-semibold hover:bg-b2-petrol-dark whitespace-nowrap"
                              >
                                تفعيل
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void onChangeOfficeStatus(office.id, 'suspended')}
                                className="h-8 px-3 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-red-50 hover:text-red-700 whitespace-nowrap"
                              >
                                إيقاف
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* Tab: Cross-Governorate Properties Monitoring */}
        {activeTab === 'properties' && (
          <section className="b2-glass rounded-3xl overflow-hidden">
            <div className="p-5 border-b border-slate-200/70">
              <h2 className="text-base font-bold text-slate-900">مراقبة العقارات عبر جميع المحافظات</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead className="bg-slate-100/70 text-xs text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">العقار</th>
                    <th className="py-3 px-4 font-semibold">المحافظة</th>
                    <th className="py-3 px-4 font-semibold">المكتب</th>
                    <th className="py-3 px-4 font-semibold">السعر</th>
                    <th className="py-3 px-4 font-semibold">الحالة</th>
                    <th className="py-3 px-4 font-semibold">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60">
                  {properties.map((p) => (
                    <tr key={p.id} className="hover:bg-white/60">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{p.title}</p>
                        <p className="text-xs text-slate-500">
                          {TX_TYPE_LABELS[p.txType]} · {CATEGORY_LABELS[p.category]} · {p.visibility === 'network' ? 'مشترك' : 'خاص'}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-slate-700">{GOVERNORATE_MAP[p.governorate].nameAr}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{p.officeName}</td>
                      <td className="py-3 px-4 font-semibold text-b2-petrol tabular-nums">
                        <span dir="ltr" className="inline-block">{formatUsdPrice(p.priceUsd, 'sale')}</span>
                        {p.txType === 'rent' && (
                          <span className="text-xs font-medium text-slate-500"> / شهرياً</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold text-slate-700">
                        {STATUS_LABELS[p.status]}
                      </td>
                      <td className="py-3 px-4">
                        <select
                          aria-label={`تغيير حالة ${p.title}`}
                          value={p.status}
                          onChange={(e) => void onModerateProperty(p.id, e.target.value as ListingStatus)}
                          className="h-8 px-2 rounded-lg bg-white border border-slate-200 text-xs"
                        >
                          {(['available', 'reserved', 'closed', 'archived'] as ListingStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Tab: Supabase PostgreSQL Schema & RLS Viewer */}
        {activeTab === 'supabase' && (
          <section className="b2-glass rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  مخطط Supabase PostgreSQL وسياسات RLS الكاملة
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  يتضمن الجداول الأساسية، وقفل المحافظة عبر Trigger، وسياسات عزل المكاتب، وتفعيل Realtime.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopySql()}
                  className="h-10 px-4 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'تم النسخ' : 'نسخ SQL'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSql}
                  className="h-10 px-4 rounded-xl bg-b2-petrol text-white text-xs font-semibold hover:bg-b2-petrol-dark inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  تحميل الملف
                </button>
              </div>
            </div>

            <pre
              dir="ltr"
              className="rounded-2xl bg-slate-950 text-slate-100 p-4 sm:p-5 text-xs font-mono leading-relaxed overflow-x-auto max-h-[540px]"
            >
              {sqlLoading ? 'Loading /supabase/schema.sql...' : sqlText}
            </pre>
          </section>
        )}

        {/* Tab: Immutable Audit Logs */}
        {activeTab === 'audit' && (
          <section className="b2-glass rounded-3xl overflow-hidden">
            <div className="p-5 border-b border-slate-200/70">
              <h2 className="text-base font-bold text-slate-900">سجل التدقيق الإداري</h2>
            </div>
            <div className="divide-y divide-slate-200/60">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-4 sm:px-5 flex flex-wrap items-start justify-between gap-2 text-sm">
                  <div>
                    <p className="font-bold text-slate-900">
                      {log.action}{' '}
                      {log.targetOfficeName ? `— ${log.targetOfficeName}` : ''}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">{log.reason}</p>
                    {log.previousGovernorate && log.newGovernorate && log.previousGovernorate !== log.newGovernorate && (
                      <p className="text-xs text-b2-petrol font-medium mt-1">
                        {GOVERNORATE_MAP[log.previousGovernorate].nameAr} ←{' '}
                        {GOVERNORATE_MAP[log.newGovernorate].nameAr}
                      </p>
                    )}
                  </div>
                  <span className="text-xs font-mono text-slate-400">
                    {new Date(log.createdAt).toLocaleDateString('ar-IQ')}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#093529] text-white border-t border-[#114a3a] h-16 grid grid-cols-4 items-center"
        aria-label="تنقل لوحة الإدارة"
      >
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
              activeTab === tab.id ? 'text-amber-400' : 'text-slate-400'
            }`}
          >
            {tab.icon}
            <span className="whitespace-nowrap">{tab.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
