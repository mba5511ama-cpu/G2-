import React, { useState } from 'react';
import {
  Building2,
  Lock,
  Phone,
  Eye,
  EyeOff,
  ArrowLeft,
  AlertCircle,
  ShieldCheck,
  UserPlus,
  LogIn,
} from 'lucide-react';
import { GOVERNORATES, type GovernorateCode } from '../types/b2';
import { validatePhonePasswordInput } from '../utils/b2Rules';
import { B2Logo } from './B2Logo';

export interface PhoneSignUpPayload {
  phone: string;
  password: string;
  officeName: string;
  licenseNumber: string;
  district: string;
  governorate: GovernorateCode;
}

interface AuthGateProps {
  onPhoneSignIn: (phone: string, password: string) => Promise<void>;
  onPhoneSignUp: (payload: PhoneSignUpPayload) => Promise<void>;
  onGoogleAdminSignIn: () => Promise<void>;
  onPreviewOffice: (governorate: GovernorateCode) => void;
  onPreviewAdmin: () => void;
  authLoading: boolean;
  authError: string | null;
  onClearError: () => void;
  needsOnboarding: boolean;
  onboardingIdentity: string;
  onCompleteOnboarding: (data: {
    officeName: string;
    licenseNumber: string;
    phone: string;
    district: string;
    governorate: GovernorateCode;
  }) => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function AuthGate({
  onPhoneSignIn,
  onPhoneSignUp,
  onGoogleAdminSignIn,
  onPreviewOffice,
  onPreviewAdmin,
  authLoading,
  authError,
  onClearError,
  needsOnboarding,
  onboardingIdentity,
  onCompleteOnboarding,
  onSignOut,
}: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Registration / onboarding fields
  const [officeName, setOfficeName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [district, setDistrict] = useState('');
  const [governorate, setGovernorate] = useState<GovernorateCode>('baghdad');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeError = formError || authError;

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setFormError(null);
    onClearError();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    onClearError();

    const check = validatePhonePasswordInput({
      phone,
      password,
      isRegister: false,
    });
    if (!check.valid || !check.normalizedPhone) {
      setFormError(check.error || 'يرجى التحقق من رقم الهاتف وكلمة المرور.');
      return;
    }

    setSubmitting(true);
    try {
      await onPhoneSignIn(check.normalizedPhone, password);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    onClearError();

    const credCheck = validatePhonePasswordInput({
      phone,
      password,
      confirmPassword,
      isRegister: true,
    });
    if (!credCheck.valid || !credCheck.normalizedPhone) {
      setFormError(credCheck.error || 'يرجى التحقق من رقم الهاتف وكلمة المرور.');
      return;
    }
    if (officeName.trim().length < 2) {
      setFormError('يرجى إدخال اسم المكتب العقاري (حرفان على الأقل).');
      return;
    }
    if (licenseNumber.trim().length < 3) {
      setFormError('يرجى إدخال رقم إجازة الدلالية (3 أحرف على الأقل).');
      return;
    }

    setSubmitting(true);
    try {
      await onPhoneSignUp({
        phone: credCheck.normalizedPhone,
        password,
        officeName: officeName.trim(),
        licenseNumber: licenseNumber.trim(),
        district: district.trim(),
        governorate,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    onClearError();
    if (officeName.trim().length < 2) {
      setFormError('يرجى إدخال اسم المكتب العقاري (حرفان على الأقل).');
      return;
    }
    if (licenseNumber.trim().length < 3) {
      setFormError('يرجى إدخال رقم إجازة الدلالية.');
      return;
    }
    if (phone.trim().length < 7) {
      setFormError('يرجى إدخال رقم هاتف صحيح للتواصل بين المكاتب.');
      return;
    }
    setSubmitting(true);
    try {
      await onCompleteOnboarding({
        officeName: officeName.trim(),
        licenseNumber: licenseNumber.trim(),
        phone: phone.trim(),
        district: district.trim(),
        governorate,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المكتب.');
    } finally {
      setSubmitting(false);
    }
  };

  if (needsOnboarding) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 bg-[#f3f6f5]">
        <div className="b2-card-strong w-full max-w-xl rounded-3xl p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold text-[#10201b]">استكمال تسجيل المكتب</h1>
              <p className="text-xs text-[#5b6d67] mt-1 font-mono" dir="ltr">
                {onboardingIdentity}
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="text-xs font-semibold text-[#5b6d67] hover:text-[#10201b] whitespace-nowrap px-3 py-2"
            >
              خروج
            </button>
          </div>

          <div className="rounded-xl bg-[#fbf4ea] border border-[#ebd7bb] p-4 mb-6 flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#a16f37] shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-[#10201b] leading-relaxed">
              تُثبَّت المحافظة المختارة أدناه بشكل دائم في قاعدة البيانات ولا يمكن للمكتب تعديلها لاحقاً؛ يتم التغيير فقط عبر لوحة الإدارة في الحالات القصوى.
            </p>
          </div>

          {activeError && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 mb-4 text-xs text-red-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{activeError}</span>
            </div>
          )}

          <form onSubmit={handleOnboardingSubmit} className="space-y-4">
            <div>
              <label htmlFor="onb-office-name" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                اسم المكتب العقاري
              </label>
              <input
                id="onb-office-name"
                type="text"
                value={officeName}
                onChange={(e) => setOfficeName(e.target.value)}
                placeholder="مثال: مكتب دجلة للعقارات"
                className="w-full h-11 px-3.5 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="onb-license" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                  رقم رخصة الدلالية
                </label>
                <input
                  id="onb-license"
                  type="text"
                  dir="ltr"
                  value={licenseNumber}
                  onChange={(e) => setLicenseNumber(e.target.value)}
                  placeholder="IQ-BG-1024"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm font-mono text-right focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                  required
                />
              </div>
              <div>
                <label htmlFor="onb-phone" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                  هاتف المكتب
                </label>
                <input
                  id="onb-phone"
                  type="tel"
                  dir="ltr"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0770 123 4567"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm tabular-nums text-right focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="onb-gov" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                  المحافظة (اختيار نهائي ودائم)
                </label>
                <select
                  id="onb-gov"
                  value={governorate}
                  onChange={(e) => setGovernorate(e.target.value as GovernorateCode)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                >
                  {GOVERNORATES.map((g) => (
                    <option key={g.code} value={g.code}>
                      {g.nameAr} — {g.nameKu}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="onb-district" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                  الحي أو المنطقة
                </label>
                <input
                  id="onb-district"
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="المنصور"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full h-12 rounded-xl bg-[#118A68] text-white font-bold text-sm hover:bg-[#0c6f53] transition-colors disabled:opacity-60 mt-2"
            >
              {submitting ? 'جاري التثبيت والإنشاء...' : 'اعتماد المكتب وتثبيت المحافظة نهائياً'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6 lg:p-10 bg-[#f3f6f5]">
      <div className="w-full max-w-lg">
        {/* Login & Sign-Up Panel (Phone Number + Password) */}
        <div className="b2-card-strong rounded-3xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            {/* Brand Header */}
            <div className="flex items-center justify-between mb-6">
              <B2Logo variant="emerald" size="lg" />
              <span className="text-xs font-semibold text-[#5b6d67]">شبكة عقارية مغلقة للمكاتب</span>
            </div>

            {/* Segmented Switch: تسجيل الدخول / إنشاء حساب */}
            <div
              className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#eef2f0] border border-[#dce4e1] mb-6"
              role="tablist"
              aria-label="نوع العملية"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`h-10 rounded-xl text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-1.5 ${
                  mode === 'login'
                    ? 'bg-white text-[#118A68] shadow-xs'
                    : 'text-[#5b6d67] hover:text-[#10201b]'
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>تسجيل الدخول</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`h-10 rounded-xl text-xs sm:text-sm font-bold transition-all inline-flex items-center justify-center gap-1.5 ${
                  mode === 'register'
                    ? 'bg-white text-[#118A68] shadow-xs'
                    : 'text-[#5b6d67] hover:text-[#10201b]'
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>إنشاء حساب مكتب</span>
              </button>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-[#10201b] leading-snug mb-1.5">
              {mode === 'login' ? 'دخول مكتب العقارات' : 'إنشاء حساب مكتب جديد'}
            </h1>
            <p className="text-xs sm:text-sm text-[#5b6d67] leading-relaxed mb-5">
              {mode === 'login'
                ? 'أدخل رقم الهاتف العراقي وكلمة المرور للوصول إلى عقارات مكتبك.'
                : 'سجّل برقم هاتفك وكلمة مرور مع تثبيت المحافظة بشكل دائم لحساب مكتبك.'}
            </p>

            {activeError && (
              <div className="rounded-xl bg-red-50 border border-red-200 p-3 mb-4 text-xs text-red-800 flex items-start gap-2 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{activeError}</span>
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="auth-phone" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                    رقم الهاتف العراقي
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-[#6f827c] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0770 123 4567"
                      className="w-full h-11 pr-10 pl-3.5 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm tabular-nums text-right focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-semibold text-[#2d3e38] mb-1.5">
                    كلمة المرور
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-11 pr-3.5 pl-10 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm text-right focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6f827c] hover:text-[#10201b]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || authLoading}
                  className="w-full h-12 rounded-xl bg-[#118A68] text-white text-sm font-bold hover:bg-[#0c6f53] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" />
                  <span>{submitting || authLoading ? 'جاري التحقق...' : 'تسجيل الدخول'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-phone" className="block text-xs font-semibold text-[#2d3e38] mb-1">
                      رقم الهاتف العراقي
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      dir="ltr"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0770 123 4567"
                      className="w-full h-10 px-3 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm tabular-nums text-right focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-office" className="block text-xs font-semibold text-[#2d3e38] mb-1">
                      اسم المكتب العقاري
                    </label>
                    <input
                      id="reg-office"
                      type="text"
                      value={officeName}
                      onChange={(e) => setOfficeName(e.target.value)}
                      placeholder="مثال: مكتب دجلة"
                      className="w-full h-10 px-3 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-pass" className="block text-xs font-semibold text-[#2d3e38] mb-1">
                      كلمة المرور
                    </label>
                    <div className="relative">
                      <input
                        id="reg-pass"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        dir="ltr"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••"
                        className="w-full h-10 pr-3 pl-9 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm text-right focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#6f827c] hover:text-[#10201b]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="reg-confirm" className="block text-xs font-semibold text-[#2d3e38] mb-1">
                      تأكيد كلمة المرور
                    </label>
                    <input
                      id="reg-confirm"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      dir="ltr"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="أعد كتابة كلمة المرور"
                      className="w-full h-10 px-3 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm text-right focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reg-license" className="block text-xs font-semibold text-[#2d3e38] mb-1">
                      رقم رخصة الدلالية
                    </label>
                    <input
                      id="reg-license"
                      type="text"
                      dir="ltr"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder="IQ-BG-1024"
                      className="w-full h-10 px-3 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm font-mono text-right focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-district" className="block text-xs font-semibold text-[#2d3e38] mb-1">
                      الحي أو المنطقة
                    </label>
                    <input
                      id="reg-district"
                      type="text"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      placeholder="المنصور"
                      className="w-full h-10 px-3 rounded-xl bg-[#f8faf9] border border-[#dce4e1] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#118A68]/25 focus:border-[#118A68]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="reg-gov" className="block text-xs font-semibold text-[#2d3e38] mb-1">
                    المحافظة (تُثبَّت نهائياً عند الإنشاء)
                  </label>
                  <select
                    id="reg-gov"
                    value={governorate}
                    onChange={(e) => setGovernorate(e.target.value as GovernorateCode)}
                    className="w-full h-10 px-3 rounded-xl bg-[#fbf4ea] border border-[#ebd7bb] text-sm font-semibold text-[#7c582d] focus:outline-none focus:ring-2 focus:ring-[#a16f37]/25"
                  >
                    {GOVERNORATES.map((g) => (
                      <option key={g.code} value={g.code}>
                        {g.nameAr} — {g.nameKu}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={submitting || authLoading}
                  className="w-full h-11 rounded-xl bg-[#118A68] text-white text-sm font-bold hover:bg-[#0c6f53] transition-colors flex items-center justify-center gap-2 disabled:opacity-60 mt-1"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{submitting || authLoading ? 'جاري إنشاء الحساب...' : 'إنشاء الحساب وتثبيت المحافظة'}</span>
                </button>
              </form>
            )}
          </div>

          {/* Secondary Preview & Admin Access */}
          <div className="mt-6 pt-5 border-t border-[#e3e9e7] space-y-2.5">
            <p className="text-[11px] font-semibold text-[#5b6d67]">
              معاينة تفاعلية سريعة للبوابات المنفصلة
            </p>

            <div className="grid grid-cols-3 gap-2">
              {([
                ['baghdad', 'مكتب بغداد'],
                ['erbil', 'مكتب أربيل'],
                ['kirkuk', 'مكتب كركوك'],
              ] as [GovernorateCode, string][]).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => onPreviewOffice(code)}
                  className="h-10 px-2 rounded-xl bg-[#f8faf9] hover:bg-[#e8f5f0] border border-[#dce4e1] text-xs font-semibold text-[#10201b] hover:text-[#0c6f53] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0 text-[#118A68]" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onPreviewAdmin}
                className="h-10 px-2 rounded-xl bg-[#093529]/6 hover:bg-[#093529]/12 border border-[#dce4e1] text-[11px] font-semibold text-[#10201b] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 text-[#a16f37] shrink-0" />
                <span>معاينة الإدارة</span>
                <ArrowLeft className="w-3 h-3 shrink-0" />
              </button>
              <button
                type="button"
                onClick={onGoogleAdminSignIn}
                disabled={authLoading}
                className="h-10 px-2 rounded-xl bg-white hover:bg-[#f8faf9] border border-[#dce4e1] text-[11px] font-semibold text-[#2d3e38] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#118A68] shrink-0" />
                <span>دخول الإدارة (Google)</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
