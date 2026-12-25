import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import {
  createPropertyServer,
  deletePropertyServer,
  getOfficeBySession,
  listScopedPropertiesServer,
  loginOfficeAccount,
  registerOfficeAccount,
  updateOfficeProfileServer,
  updatePropertyServer,
  verifySessionToken,
  type SessionPayload,
} from './server/authStore.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared Gemini API client (server-only, never exposed to client bundle)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface AssistantPropertyInput {
  id: string;
  title: string;
  district: string;
  governorate: string;
  txType: 'sale' | 'rent';
  category: string;
  priceUsd: number;
  areaSqm: number;
  bedrooms: number;
  floors: number;
  visibility: string;
  status: string;
  officeName: string;
  features: string[];
  description: string;
}

const GOVERNORATE_NAMES: Record<string, string> = {
  baghdad: 'بغداد',
  erbil: 'أربيل',
  kirkuk: 'كركوك',
  sulaymaniyah: 'السليمانية',
  basra: 'البصرة',
  najaf: 'النجف',
  karbala: 'كربلاء',
  ninawa: 'نينوى',
  duhok: 'دهوك',
};

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Lightweight zero-dependency gzip compression for JSON API responses > 1KB
app.use('/api', (req, res, next) => {
  const accept = req.headers['accept-encoding'];
  if (!accept || !String(accept).includes('gzip')) return next();
  const origJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    const raw = JSON.stringify(body);
    if (raw.length < 1024) {
      return origJson(body);
    }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    const zipped = zlib.gzipSync(Buffer.from(raw, 'utf8'));
    return res.send(zipped);
  }) as typeof res.json;
  next();
});

// Strong caching for optimized property images in both dev and prod
app.use('/src/assets/images', (_req, res, next) => {
  res.setHeader(
    'Cache-Control',
    isProd ? 'public, max-age=604800, stale-while-revalidate=86400' : 'public, max-age=3600'
  );
  next();
});

// Lightweight in-memory rate limit for auth attempts (max 20 attempts per 5 minutes per IP)
const authAttempts = new Map<string, number[]>();
function isAuthRateLimited(req: express.Request): boolean {
  const ip = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim() || req.ip || 'local';
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const recent = (authAttempts.get(ip) ?? []).filter((ts) => now - ts < windowMs);
  if (recent.length >= 20) {
    authAttempts.set(ip, recent);
    return true;
  }
  recent.push(now);
  authAttempts.set(ip, recent);
  return false;
}

function extractSession(req: express.Request): SessionPayload | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return verifySessionToken(token);
}

app.post('/api/auth/register', (req, res) => {
  if (isAuthRateLimited(req)) {
    return res.status(429).json({ error: 'محاولات متكررة كثيرة، يرجى الانتظار بضع دقائق.' });
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = registerOfficeAccount({
    phone: typeof body.phone === 'string' ? body.phone : '',
    password: typeof body.password === 'string' ? body.password : '',
    officeName: typeof body.officeName === 'string' ? body.officeName : '',
    licenseNumber: typeof body.licenseNumber === 'string' ? body.licenseNumber : '',
    district: typeof body.district === 'string' ? body.district : '',
    governorate: typeof body.governorate === 'string' ? body.governorate : '',
  });
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.status(201).json({ token: result.token, office: result.office });
});

app.post('/api/auth/login', (req, res) => {
  if (isAuthRateLimited(req)) {
    return res.status(429).json({ error: 'محاولات متكررة كثيرة، يرجى الانتظار بضع دقائق.' });
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = loginOfficeAccount({
    phone: typeof body.phone === 'string' ? body.phone : '',
    password: typeof body.password === 'string' ? body.password : '',
  });
  if (!result.ok) {
    return res.status(result.status).json({ error: result.error });
  }
  return res.json({ token: result.token, office: result.office });
});

app.get('/api/auth/me', (req, res) => {
  const session = extractSession(req);
  if (!session) return res.status(401).json({ error: 'غير مصرح.' });
  const office = getOfficeBySession(session);
  if (!office) return res.status(401).json({ error: 'الحساب غير موجود.' });
  return res.json({ office });
});

app.patch('/api/auth/office', (req, res) => {
  const session = extractSession(req);
  if (!session) return res.status(401).json({ error: 'غير مصرح.' });
  const body = (req.body ?? {}) as Record<string, unknown>;
  const result = updateOfficeProfileServer(session, body);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  return res.json({ office: result.office });
});

app.get('/api/office-properties', (req, res) => {
  const session = extractSession(req);
  if (!session) return res.status(401).json({ error: 'غير مصرح.' });
  return res.json({ properties: listScopedPropertiesServer(session) });
});

app.post('/api/office-properties', (req, res) => {
  const session = extractSession(req);
  if (!session) return res.status(401).json({ error: 'غير مصرح.' });
  const result = createPropertyServer(session, (req.body ?? {}) as Record<string, unknown>);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  return res.status(201).json({ property: result.property });
});

app.patch('/api/office-properties/:id', (req, res) => {
  const session = extractSession(req);
  if (!session) return res.status(401).json({ error: 'غير مصرح.' });
  const result = updatePropertyServer(session, req.params.id, (req.body ?? {}) as Record<string, unknown>);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  return res.json({ property: result.property });
});

app.delete('/api/office-properties/:id', (req, res) => {
  const session = extractSession(req);
  if (!session) return res.status(401).json({ error: 'غير مصرح.' });
  const result = deletePropertyServer(session, req.params.id);
  if (!result.ok) return res.status(result.status).json({ error: result.error });
  return res.json({ ok: true });
});

app.post('/api/assistant', async (req, res) => {
  try {
    const body = req.body as {
      query?: unknown;
      governorate?: unknown;
      officeName?: unknown;
      properties?: unknown;
      preferredDialect?: unknown;
    };

    const query = typeof body.query === 'string' ? body.query.trim() : '';
    const governorate = typeof body.governorate === 'string' ? body.governorate.trim() : '';
    const officeName = typeof body.officeName === 'string' ? body.officeName.trim() : 'المكتب';
    const rawProperties = Array.isArray(body.properties) ? body.properties : [];

    if (!query || query.length > 600) {
      return res.status(400).json({ error: 'يرجى كتابة سؤال واضح لا يتجاوز 600 حرف.' });
    }
    if (!governorate || !(governorate in GOVERNORATE_NAMES)) {
      return res.status(400).json({ error: 'المحافظة المثبتة غير صالحة.' });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: 'خدمة المساعد الذكي غير مهيأة حالياً (مفتاح الخدمة غير متوفر على الخادم).',
      });
    }

    // Enforce governorate scoping on the server regardless of client payload
    const scopedProperties: AssistantPropertyInput[] = rawProperties
      .filter(
        (item): item is AssistantPropertyInput =>
          Boolean(item) &&
          typeof item === 'object' &&
          (item as AssistantPropertyInput).governorate === governorate &&
          typeof (item as AssistantPropertyInput).id === 'string' &&
          typeof (item as AssistantPropertyInput).title === 'string'
      )
      .slice(0, 40)
      .map((p) => ({
        id: String(p.id).slice(0, 80),
        title: String(p.title).slice(0, 140),
        district: String(p.district || '').slice(0, 100),
        governorate: p.governorate,
        txType: p.txType === 'rent' ? 'rent' : 'sale',
        category: String(p.category || '').slice(0, 40),
        priceUsd: Number(p.priceUsd) || 0,
        areaSqm: Number(p.areaSqm) || 0,
        bedrooms: Number(p.bedrooms) || 0,
        floors: Number(p.floors) || 1,
        visibility: String(p.visibility || 'network'),
        status: String(p.status || 'available'),
        officeName: String(p.officeName || '').slice(0, 100),
        features: Array.isArray(p.features) ? p.features.slice(0, 8).map(String) : [],
        description: String(p.description || '').slice(0, 300),
      }));

    const govNameAr = GOVERNORATE_NAMES[governorate];
    const catalogJson = JSON.stringify(scopedProperties);

    const systemInstruction = [
      `أنت «المساعد الذكي» لمنصة «B2» العقارية المغلقة (B2B) المخصصة لمكاتب العقارات في العراق.`,
      `المكتب الحالي: ${officeName}.`,
      `المحافظة المثبتة بشكل دائم لهذا الحساب: ${govNameAr} (${governorate}).`,
      `قاعدة صارمة لا استثناء فيها: احصر جميع ترشيحاتك وإجاباتك داخل محافظة «${govNameAr}» فقط. إذا طلب المستخدم عقاراً في محافظة أخرى، وضّح بلباقة أن حساب المكتب مقيد بمحافظة ${govNameAr} ولا يمكن عرض عقارات خارجها إلا عبر إدارة المنصة.`,
      `دعم اللهجات: افهم ورد بنفس لغة أو لهجة المستخدم بسلاسة طبيعية ومهنية:`,
      `- إذا كتب باللهجة العراقية، أجب بعربية عراقية مهذبة وواضحة ومناسبة للتعامل بين المكاتب العقارية.`,
      `- إذا كتب بالتركمانية (Türkmençe أو تركيبات تركمانية عراقية)، أجب بالتركمانية العراقية/الحديثة المفهومة أو مزيج مهني واضح.`,
      `- إذا كتب بالكردية (سۆرانی أو كرمانجي/لاتيني)، أجب بالكردية الواضحة بنفس الأبجدية.`,
      `- إذا كتب بالعربية الفصحى، أجب بالعربية المهنية الموجزة.`,
      `استند فقط إلى قائمة العقارات المرفقة في الطلب، ولا تخترع أسعاراً أو عقارات غير موجودة.`,
      `اجعل الرد مختصراً ومنظماً ومفيداً للمكتب العقاري (2 إلى 4 جمل مركزة مع ذكر أبرز الخيارات المناسبة).`,
    ].join('\n');

    const userPrompt = `سؤال المكتب: ${query}\n\nقائمة العقارات المتاحة ضمن محافظة ${govNameAr} فقط:\n${catalogJson}`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: userPrompt,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: {
              type: 'string',
              description: 'Concise professional answer in the detected user dialect or language.',
            },
            detectedDialect: {
              type: 'string',
              enum: ['iraqi', 'kurdish', 'turkmen', 'standard'],
            },
            matchedPropertyIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'IDs of properties strictly from the provided governorate list matching the query.',
            },
          },
          required: ['reply', 'detectedDialect', 'matchedPropertyIds'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({ error: 'لم يرجع المساعد الذكي استجابة صالحة. يرجى المحاولة مجدداً.' });
    }

    const parsed = JSON.parse(rawText) as {
      reply?: string;
      detectedDialect?: 'iraqi' | 'kurdish' | 'turkmen' | 'standard';
      matchedPropertyIds?: string[];
    };

    const allowedIds = new Set(scopedProperties.map((p) => p.id));
    const safeMatchedIds = Array.isArray(parsed.matchedPropertyIds)
      ? parsed.matchedPropertyIds.filter((id) => typeof id === 'string' && allowedIds.has(id)).slice(0, 6)
      : [];

    return res.json({
      reply: typeof parsed.reply === 'string' ? parsed.reply : rawText,
      detectedDialect: parsed.detectedDialect ?? 'standard',
      matchedPropertyIds: safeMatchedIds,
      governorate,
    });
  } catch (error) {
    console.error('Assistant API error:', error);
    const msg = error instanceof Error ? error.message : 'خطأ غير متوقع في خدمة المساعد الذكي';
    return res.status(500).json({
      error: msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')
        ? 'يرجى التحقق من مفتاح API في لوحة الإعدادات والأسرار.'
        : 'تعذر إتمام الطلب عبر المساعد الذكي حالياً. يرجى المحاولة بعد قليل.',
    });
  }
});

// Expose downloadable Supabase SQL schema file
app.get('/api/supabase-schema', (_req, res) => {
  const schemaPath = path.resolve(__dirname, 'supabase', 'schema.sql');
  if (!fs.existsSync(schemaPath)) {
    return res.status(404).send('Schema file not found');
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  return res.sendFile(schemaPath);
});

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      '/assets',
      express.static(path.resolve(distDir, 'assets'), {
        immutable: true,
        maxAge: '365d',
      })
    );
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`B2 server listening on http://localhost:${PORT}`);
  });
}

startServer();
