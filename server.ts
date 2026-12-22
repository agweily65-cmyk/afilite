import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { Request, Response } from 'express';
import { z } from 'zod';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const SIGNING_SECRET =
  process.env.OTP_SECRET && process.env.OTP_SECRET.trim().length > 0
    ? process.env.OTP_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

interface OtpRecord {
  email: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

interface PaymentSession {
  sessionId: string;
  orderNo: string;
  amount: number;
  status: 'pending' | 'verified';
  signature: string;
  createdAt: number;
}

const otpStore = new Map<string, OtpRecord>();
const paymentSessions = new Map<string, PaymentSession>();

function hashCode(email: string, code: string): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${email.toLowerCase()}:${code}`)
    .digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function pruneExpired() {
  const now = Date.now();
  for (const [k, v] of otpStore.entries()) {
    if (v.expiresAt < now) otpStore.delete(k);
  }
  for (const [k, v] of paymentSessions.entries()) {
    if (now - v.createdAt > 60 * 60 * 1000) paymentSessions.delete(k);
  }
}

setInterval(pruneExpired, 5 * 60 * 1000).unref();

const sendOtpSchema = z.object({
  email: z.string().trim().email().max(180),
});

const verifyOtpSchema = z.object({
  email: z.string().trim().email().max(180),
  code: z.string().trim().regex(/^\d{6}$/),
});

const initiatePaymentSchema = z.object({
  orderNo: z.string().trim().regex(/^[A-Za-z0-9_-]{4,40}$/),
  amount: z.number().positive().max(10_000_000),
});

const verifyPaymentSchema = z.object({
  sessionId: z.string().trim().min(10).max(120),
  orderNo: z.string().trim().regex(/^[A-Za-z0-9_-]{4,40}$/),
  signature: z.string().trim().regex(/^[a-f0-9]{64}$/),
});

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/otp/send', async (req: Request, res: Response) => {
  const parsed = sendOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'البريد الإلكتروني غير صالح' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const existing = otpStore.get(email);
  const now = Date.now();
  if (existing && now - existing.lastSentAt < 20_000) {
    res.status(429).json({ error: 'يرجى الانتظار قليلاً قبل إعادة إرسال الكود' });
    return;
  }

  const code = String(crypto.randomInt(100000, 999999));
  const record: OtpRecord = {
    email,
    codeHash: hashCode(email, code),
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
    lastSentAt: now,
  };
  otpStore.set(email, record);

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim() || 'onboarding@resend.dev';

  if (resendKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject: 'رمز تأكيد البريد الإلكتروني - Affiliate Hub',
          text: `رمز التأكيد الخاص بك هو: ${code}\nهذا الرمز صالح لمدة 10 دقائق فقط.`,
        }),
      });
      if (!response.ok) {
        otpStore.delete(email);
        res.status(502).json({ error: 'تعذر إرسال البريد الإلكتروني في الوقت الحالي' });
        return;
      }
      res.json({ sent: true, mode: 'email', expiresInSeconds: OTP_TTL_MS / 1000 });
      return;
    } catch {
      otpStore.delete(email);
      res.status(502).json({ error: 'تعذر الاتصال بخدمة البريد الإلكتروني' });
      return;
    }
  }

  // Fallback for preview when no SMTP/Resend provider key is configured
  const isProduction = process.env.NODE_ENV === 'production';
  res.json({
    sent: true,
    mode: isProduction ? 'unconfigured' : 'preview',
    expiresInSeconds: OTP_TTL_MS / 1000,
    ...(!isProduction ? { previewCode: code } : {}),
  });
});

app.post('/api/otp/verify', (req: Request, res: Response) => {
  const parsed = verifyOtpSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'الكود يجب أن يتكون من 6 أرقام' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  const record = otpStore.get(email);
  if (!record) {
    res.status(400).json({ error: 'لا يوجد كود نشط لهذا البريد، اطلب كوداً جديداً' });
    return;
  }

  if (Date.now() > record.expiresAt) {
    otpStore.delete(email);
    res.status(400).json({ error: 'انتهت صلاحية الكود، اطلب كوداً جديداً' });
    return;
  }

  if (record.attempts >= OTP_MAX_ATTEMPTS) {
    otpStore.delete(email);
    res.status(429).json({ error: 'تجاوزت الحد الأقصى للمحاولات، اطلب كوداً جديداً' });
    return;
  }

  record.attempts += 1;
  const candidateHash = hashCode(email, parsed.data.code);
  if (!safeEqualHex(record.codeHash, candidateHash)) {
    res.status(400).json({ error: 'كود التأكيد غير صحيح' });
    return;
  }

  otpStore.delete(email);
  const verificationToken = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`verified:${email}:${Math.floor(Date.now() / (15 * 60 * 1000))}`)
    .digest('hex');

  res.json({ verified: true, email, verificationToken });
});

app.post('/api/payment/initiate', (req: Request, res: Response) => {
  const parsed = initiatePaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات الدفع غير صالحة' });
    return;
  }

  const sessionId = `pay_${crypto.randomBytes(12).toString('hex')}`;
  const signature = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${sessionId}:${parsed.data.orderNo}:${parsed.data.amount}`)
    .digest('hex');

  paymentSessions.set(sessionId, {
    sessionId,
    orderNo: parsed.data.orderNo,
    amount: parsed.data.amount,
    status: 'pending',
    signature,
    createdAt: Date.now(),
  });

  res.json({
    sessionId,
    orderNo: parsed.data.orderNo,
    amount: parsed.data.amount,
    signature,
    mode: process.env.PAYMOB_API_KEY ? 'live' : 'sandbox',
  });
});

app.post('/api/payment/verify', (req: Request, res: Response) => {
  const parsed = verifyPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات تأكيد الدفع غير صالحة' });
    return;
  }

  const session = paymentSessions.get(parsed.data.sessionId);
  if (!session || session.orderNo !== parsed.data.orderNo) {
    res.status(404).json({ error: 'جلسة الدفع غير موجودة' });
    return;
  }

  if (!safeEqualHex(session.signature, parsed.data.signature)) {
    res.status(403).json({ error: 'توقيع الدفع غير صالح' });
    return;
  }

  session.status = 'verified';
  res.json({
    verified: true,
    orderNo: session.orderNo,
    amount: session.amount,
    reference: `TXN-${session.sessionId.slice(4, 12).toUpperCase()}`,
  });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, isProd ? '.' : 'dist');
  const useDist = isProd && fs.existsSync(path.join(distDir, 'index.html'));

  if (!useDist) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Affiliate Hub listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
