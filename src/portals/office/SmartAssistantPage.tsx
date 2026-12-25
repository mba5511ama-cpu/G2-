import React, { useState, useRef, useEffect } from 'react';
import { Lock, Send, AlertCircle, RotateCcw } from 'lucide-react';
import {
  GOVERNORATE_MAP,
  TX_TYPE_LABELS,
  type AssistantMessage,
  type OfficeAccount,
  type PropertyListing,
  type SupportedDialect,
} from '../../types/b2';
import {
  formatDialectLabel,
  formatIqdNumber,
  formatUsdPrice,
  getPropertySerialCode,
} from '../../utils/b2Rules';
import { PropertyImage } from '../../components/PropertyImage';
import type { CurrencyMode } from './OfficePortal';

interface SmartAssistantPageProps {
  office: OfficeAccount;
  scopedProperties: PropertyListing[];
  currency: CurrencyMode;
  onOpenProperty: (id: string) => void;
}

const DIALECT_PROMPTS: Record<'iraqi' | 'kurdish' | 'turkmen', { label: string; text: string }> = {
  iraqi: {
    label: 'العراقية',
    text: 'أريد عقار زين للبيع لو للإيجار مناسب لشركة أو عائلة، شكد أرخص عرض موجود هسه؟',
  },
  kurdish: {
    label: 'کوردی',
    text: 'دەمەوێت خانوو یان شوقەیەکی گونجاو ببینم لەناو پارێزگای ئێمەدا، باشترین هەڵبژاردن چییە؟',
  },
  turkmen: {
    label: 'Türkmençe',
    text: 'İlimizde ofis ya da modern bir daire arıyorum, uygun satılık ve kiralık seçenekler var mı?',
  },
};

export function SmartAssistantPage({
  office,
  scopedProperties,
  currency,
  onOpenProperty,
}: SmartAssistantPageProps) {
  const gov = GOVERNORATE_MAP[office.governorate];
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      dialect: 'standard',
      text: `أهلاً بكم في المساعد الذكي لمنصة B2. أعمل حصرياً ضمن نطاق محافظتكم المثبتة (${gov.nameAr})، وأفهم استفساراتكم باللهجة العراقية والتركمانية والكردية.`,
      timestamp: new Date().toISOString(),
    },
  ]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const sendQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || sending) return;

    const userMsg: AssistantMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          governorate: office.governorate,
          officeName: office.officeName,
          properties: scopedProperties,
        }),
      });

      const data = (await response.json()) as {
        reply?: string;
        detectedDialect?: SupportedDialect;
        matchedPropertyIds?: string[];
        error?: string;
      };

      if (!response.ok || data.error) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'assistant',
            isError: true,
            text: data.error || 'تعذر الاتصال بخدمة المساعد الذكي حالياً.',
            timestamp: new Date().toISOString(),
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply || 'تم تنفيذ البحث ضمن محافظتك.',
          dialect: data.detectedDialect,
          matchedIds: data.matchedPropertyIds || [],
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          isError: true,
          text: 'تعذر الوصول إلى الخادم. يرجى التحقق من الاتصال والمحاولة مرة أخرى.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuery(input);
  };

  const propertyMap = new Map(scopedProperties.map((p) => [p.id, p]));

  return (
    <div className="max-w-4xl mx-auto flex flex-col min-h-[calc(100vh-170px)] pb-6 space-y-4">
      {/* Header Context */}
      <div className="b2-glass rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">المساعد الذكي العقاري</h1>
          <p className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-b2-bronze shrink-0" />
            <span>
              مقيد تلقائياً بمحافظة {gov.nameAr} ({gov.nameKu} · {gov.nameTk}) · {scopedProperties.length}{' '}
              {scopedProperties.length <= 10 && scopedProperties.length >= 3 ? 'عقارات' : 'عقار'} ضمن النطاق
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setMessages([
              {
                id: 'welcome-reset',
                role: 'assistant',
                dialect: 'standard',
                text: `تم بدء محادثة جديدة ضمن نطاق محافظة ${gov.nameAr}. اسألني بالعراقية أو التركمانية أو الكردية.`,
                timestamp: new Date().toISOString(),
              },
            ])
          }
          className="h-9 px-3 rounded-xl bg-white/80 hover:bg-white border border-slate-200 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          محادثة جديدة
        </button>
      </div>

      {/* Quick Dialect Prompts */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500 ml-1">جرّب لهجة:</span>
        {Object.entries(DIALECT_PROMPTS).map(([key, item]) => (
          <button
            key={key}
            type="button"
            disabled={sending}
            onClick={() => void sendQuery(item.text)}
            className="b2-glass-subtle h-10 px-3.5 rounded-xl text-xs font-semibold text-slate-800 hover:bg-white hover:text-b2-petrol transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Messages Thread */}
      <div className="b2-glass flex-1 rounded-3xl p-4 sm:p-6 space-y-5 overflow-y-auto max-h-[56vh]">
        {messages.map((msg) => {
          const matched = (msg.matchedIds || [])
            .map((id) => propertyMap.get(id))
            .filter((p): p is PropertyListing => Boolean(p));

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-start' : 'items-end'}`}
            >
              <div
                className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-b2-petrol text-white'
                    : msg.isError
                    ? 'bg-red-50 border border-red-200 text-red-800'
                    : 'bg-white/90 border border-slate-200/70 text-slate-800'
                }`}
              >
                {msg.isError && (
                  <div className="flex items-center gap-1.5 font-semibold mb-1 text-xs">
                    <AlertCircle className="w-4 h-4" />
                    <span>تنبيه الخدمة</span>
                  </div>
                )}
                {msg.role === 'assistant' && msg.dialect && !msg.isError && (
                  <div className="text-[11px] text-slate-500 mb-1">
                    {formatDialectLabel(msg.dialect)} · نطاق {gov.nameAr}
                  </div>
                )}
                <p>{msg.text}</p>
              </div>

              {matched.length > 0 && (
                <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                  {matched.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onOpenProperty(p.id)}
                      className="b2-glass-strong rounded-2xl p-2.5 flex items-center gap-3 text-right hover:border-b2-petrol/40 transition-colors"
                    >
                      <div className="w-20 h-16 rounded-xl overflow-hidden shrink-0">
                        <PropertyImage src={p.imageUrl} alt={p.title} aspectClassName="w-full h-full" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#10201b] truncate">{p.title}</p>
                        <p className="text-[11px] text-[#5b6d67] truncate mt-0.5">
                          {p.district} · {TX_TYPE_LABELS[p.txType]} ·{' '}
                          <span className="font-mono" dir="ltr">
                            {getPropertySerialCode(p)}
                          </span>
                        </p>
                        <p className="text-xs font-bold text-[#118A68] tabular-nums mt-1">
                          {currency === 'iqd' ? (
                            <>
                              <span dir="ltr">{formatIqdNumber(p.priceUsd)}</span> د.ع
                              {p.txType === 'rent' ? ' / شهرياً' : ''}
                            </>
                          ) : (
                            <span dir="ltr">{formatUsdPrice(p.priceUsd, 'sale')}</span>
                          )}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {sending && (
          <div className="flex justify-end">
            <div className="bg-white/90 border border-slate-200 rounded-2xl px-4 py-3 text-xs text-slate-600">
              جاري البحث ضمن عقارات {gov.nameAr}...
            </div>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Input Composer */}
      <form onSubmit={handleSubmit} className="b2-glass-strong rounded-2xl p-2 flex items-center gap-2">
        <label htmlFor="assistant-input" className="sr-only">
          اكتب طلبك العقاري
        </label>
        <input
          id="assistant-input"
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="اكتب طلبك بالعراقية أو التركمانية أو الكردية..."
          className="flex-1 h-11 px-3.5 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          disabled={sending}
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="h-11 px-5 rounded-xl bg-b2-petrol text-white text-sm font-semibold hover:bg-b2-petrol-dark transition-colors inline-flex items-center gap-2 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Send className="w-4 h-4" />
          <span>إرسال</span>
        </button>
      </form>
    </div>
  );
}
