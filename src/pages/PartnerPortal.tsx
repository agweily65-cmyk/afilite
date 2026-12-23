import React, { useEffect, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import {
  Store,
  Megaphone,
  Truck,
  ArrowRight,
  LogOut,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Ban,
  Mail,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { db, getAuthErrorMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  COUNTRIES,
  HERO_IMAGE,
  ROLE_LABELS,
  formatPhoneForStorage,
  validateEmail,
  validatePhoneByCountry,
} from '../lib/constants';
import type { UserRole } from '../types';
import { buildWhatsappUrl } from '../lib/utils';
import { EmailAuthModal } from '../components/EmailAuthModal';
import { Field, SafeImage, btnPrimaryCls, btnSecondaryCls, inputCls, useToast } from '../components/ui';

const ROLE_CARDS: { role: Exclude<UserRole, 'admin'>; title: string; desc: string; points: string[]; icon: typeof Store }[] = [
  {
    role: 'merchant',
    title: 'تاجر',
    desc: 'اعرض منتجاتك أمام شبكة المسوّقين وضاعف مبيعاتك.',
    points: ['رفع المنتجات وتحديد عمولة المسوّق', 'متابعة الطلبات وحساب صافي الأرباح', 'إدارة التعديلات وسحب المستحقات'],
    icon: Store,
  },
  {
    role: 'marketer',
    title: 'مسوّق',
    desc: 'امتلك متجرك الخاص برابط مباشر وابدأ البيع فوراً.',
    points: ['متجر أفلييت بمنتجات التجار المعتمدة', 'إمكانية التحول لمتجر خاص بمنتجاتك', 'حرية تعديل السعر والعمولة وتخصيص الهوية'],
    icon: Megaphone,
  },
  {
    role: 'shipping',
    title: 'شركة شحن',
    desc: 'اربط مناطق تغطيتك واستلم الطلبات لتوصيلها بسرعة.',
    points: ['تحديد المحافظات المغطاة وسعر كل محافظة', 'تحديث مراحل التوصيل ورقم التتبع', 'كشف واضح بالمبالغ المطلوب تحصيلها'],
    icon: Truck,
  },
];

export function PartnerLanding() {
  const { signInWithGoogle, settings } = useAuth();
  const { notify } = useToast();
  const [loading, setLoading] = useState(false);
  const [authModal, setAuthModal] = useState<{ open: boolean; mode: 'login' | 'signup' }>({
    open: false,
    mode: 'login',
  });

  const siteName = settings.siteName || 'Affiliate Hub';
  const siteLogo = settings.siteLogo || '';
  const heroEyebrow = settings.heroEyebrow || 'سوق التسويق بالعمولة العربي';
  const heroTitle = settings.heroTitle || 'منصة واحدة تجمع التجار والمسوّقين وشركات الشحن';
  const heroSubtitle =
    settings.heroSubtitle ||
    'ابدأ كمسوّق بمتجر جاهز باسمك، أو كتاجر يعرض منتجاته لآلاف العملاء، أو كشركة شحن تدير التوصيل عبر محافظات مصر الـ 27 بدقة ووضوح.';
  const heroImg = settings.heroImage || HERO_IMAGE;
  const footerText = settings.footerText || `${siteName} — سوق التسويق بالعمولة`;

  const handleGoogleLogin = async () => {
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      console.error('Google sign-in failed:', err);
      notify(getAuthErrorMessage(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f4ee] flex flex-col">
      <header className="w-full border-b border-[#e4ded0] bg-white">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a href="#/dash" className="flex items-center gap-2.5 min-w-0 shrink-0">
            {siteLogo ? (
              <SafeImage src={siteLogo} alt={siteName} className="w-9 h-9 rounded-xl object-cover border border-[#e4ded0]" />
            ) : null}
            <span className="font-display text-xl font-extrabold tracking-tight brand-text whitespace-nowrap">
              {siteName}
            </span>
          </a>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4b5d59]">
            <a href="#roles" className="hover:text-[#111c1a] whitespace-nowrap shrink-0">الأدوار</a>
            <a href="#how" className="hover:text-[#111c1a] whitespace-nowrap shrink-0">كيف تعمل المنصة</a>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAuthModal({ open: true, mode: 'login' })}
              className={btnPrimaryCls}
            >
              تسجيل الدخول
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-5 py-10 md:py-16 space-y-16">
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
          <div className="flex flex-col justify-center space-y-6">
            <p className="text-xs font-semibold brand-text">{heroEyebrow}</p>
            <h1 className="text-3xl sm:text-5xl font-extrabold text-[#111c1a] leading-[1.2]">
              {heroTitle}
            </h1>
            <p className="text-base text-[#4b5d59] leading-relaxed max-w-xl">
              {heroSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setAuthModal({ open: true, mode: 'login' })}
                className={`${btnPrimaryCls} px-6 py-3 text-base`}
              >
                <Mail className="w-4 h-4" />
                <span>الدخول بالبريد وكلمة المرور</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleLogin}
                className={`${btnSecondaryCls} px-6 py-3 text-base font-semibold`}
              >
                {loading ? 'جارٍ تسجيل الدخول...' : 'الدخول بحساب Google'}
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6e7f7b]">
              <button
                type="button"
                onClick={() => setAuthModal({ open: true, mode: 'signup' })}
                className="font-bold brand-text hover:underline"
              >
                ليس لديك حساب؟ إنشاء حساب جديد
              </button>
              <span>· العميل يطلب مباشرة بدون حساب.</span>
            </div>
          </div>
          <div className="rounded-2xl overflow-hidden border border-[#e4ded0] bg-[#ebe6da] min-h-[300px]">
            <SafeImage src={heroImg} alt={siteName} eager className="w-full h-full object-cover" />
          </div>
        </section>

        <section id="roles" className="space-y-6">
          <div>
            <h2 className="text-2xl font-bold text-[#111c1a]">اختر دورك في المنصة</h2>
            <p className="text-sm text-[#4b5d59] mt-1">ثلاثة مسارات واضحة للشركاء مع لوحة تحكم مخصصة لكل طرف.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {ROLE_CARDS.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.role} className="bg-white border border-[#e4ded0] rounded-2xl p-6 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="w-10 h-10 rounded-xl bg-[#e7f3f1] text-[#0d6e64] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-lg font-bold text-[#111c1a]">{card.title}</h3>
                    <p className="text-sm text-[#4b5d59] leading-relaxed">{card.desc}</p>
                    <ul className="space-y-2 pt-2 text-sm text-[#111c1a]">
                      {card.points.map((pt, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#0d6e64] shrink-0 mt-0.5" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAuthModal({ open: true, mode: 'signup' })}
                    className={`${btnSecondaryCls} w-full`}
                  >
                    ابدأ كـ {card.title}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section id="how" className="border-t border-[#e4ded0] pt-10 grid grid-cols-1 sm:grid-cols-3 gap-8">
          <div>
            <p className="text-sm font-bold text-[#0d6e64] tabular-nums">01</p>
            <h3 className="mt-1 text-base font-bold text-[#111c1a]">سجّل واختر دورك</h3>
            <p className="mt-1 text-sm text-[#4b5d59] leading-relaxed">أكمل بياناتك وأكّد بريدك الإلكتروني برمز صالح لمدة 10 دقائق ثم انتظر تفعيل الإدارة.</p>
          </div>
          <div>
            <p className="text-sm font-bold text-[#0d6e64] tabular-nums">02</p>
            <h3 className="mt-1 text-base font-bold text-[#111c1a]">أدر متجرك أو منتجاتك</h3>
            <p className="mt-1 text-sm text-[#4b5d59] leading-relaxed">اختر منتجات الكتالوج أو أضف منتجاتك الخاصة وشارك رابط متجرك مع عملائك مباشرة.</p>
          </div>
          <div>
            <p className="text-sm font-bold text-[#0d6e64] tabular-nums">03</p>
            <h3 className="mt-1 text-base font-bold text-[#111c1a]">تتبع الطلبات والأرباح</h3>
            <p className="mt-1 text-sm text-[#4b5d59] leading-relaxed">كل طلب يتحرك بشفافية من الإنشاء حتى التسليم مع توزيع تلقائي للعمولات والأرباح.</p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e4ded0] bg-white py-5">
        <div className="max-w-6xl mx-auto px-5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#6e7f7b]">
          <span>{footerText}</span>
          <div className="flex flex-wrap items-center gap-4">
            {settings.supportWhatsapp ? (
              <a
                href={buildWhatsappUrl(settings.supportWhatsapp, `مرحباً، أحتاج دعماً في ${siteName}`)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold brand-text hover:underline"
              >
                واتساب الدعم
              </a>
            ) : null}
            {settings.supportEmail ? (
              <a href={`mailto:${settings.supportEmail}`} className="hover:text-[#111c1a]" dir="ltr">
                {settings.supportEmail}
              </a>
            ) : null}
            <span>العملة المعتمدة: الجنيه المصري (ج.م)</span>
          </div>
        </div>
      </footer>

      <EmailAuthModal
        open={authModal.open}
        initialMode={authModal.mode}
        onClose={() => setAuthModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}

export function PartnerRegistration() {
  const { user, emailVerified, refreshUser, settings, signOut } = useAuth();
  const { notify } = useToast();
  const [step, setStep] = useState<'role' | 'form' | 'otp'>('role');
  const [role, setRole] = useState<Exclude<UserRole, 'admin'>>('marketer');
  const [name, setName] = useState(user?.displayName || '');
  const [storeName, setStoreName] = useState('');
  const [countryCode, setCountryCode] = useState('EG');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(user?.email || '');
  const [otpCode, setOtpCode] = useState('');
  const [previewOtp, setPreviewOtp] = useState('');
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingLink, setVerifyingLink] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const selectedCountry = COUNTRIES.find((c) => c.code === countryCode) || COUNTRIES[0];
  const isSameVerifiedEmail = Boolean(
    emailVerified && user?.email && user.email.toLowerCase() === email.trim().toLowerCase(),
  );

  // Cooldown timer for resending Firebase verification email
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  // Automatically check verification when returning from inbox tab
  useEffect(() => {
    if (!user || emailVerified) return;
    const onFocus = () => {
      void refreshUser().then((ok) => {
        if (ok) notify('تم تأكيد بريدك الإلكتروني بنجاح!');
      });
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [user, emailVerified, refreshUser, notify]);

  const handleResendVerificationLink = async () => {
    if (!user || resendCooldown > 0) return;
    setSending(true);
    try {
      await sendEmailVerification(user);
      setResendCooldown(60);
      notify('تم إرسال رابط التأكيد إلى بريدك الإلكتروني — افحص صندوق الوارد والرسائل غير المرغوب فيها');
    } catch (err) {
      notify(getAuthErrorMessage(err), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleCheckVerified = async () => {
    setVerifyingLink(true);
    try {
      const ok = await refreshUser();
      if (ok) {
        notify('تم تأكيد بريدك الإلكتروني بنجاح! يمكنك الآن إكمال التسجيل.');
      } else {
        notify('لم يتم تأكيد البريد بعد. اضغط على الرابط المرسل لبريدك ثم حاول مجدداً.', 'info');
      }
    } catch {
      notify('تعذر التحقق من حالة البريد حالياً. حاول مرة أخرى.', 'error');
    } finally {
      setVerifyingLink(false);
    }
  };

  const savePartnerProfile = async (verifiedFlag: boolean) => {
    if (!user) return;
    const storedPhone = formatPhoneForStorage(phone, countryCode);
    const finalStoreName = role === 'shipping' ? name.trim() : storeName.trim();
    const batch = writeBatch(db);
    batch.set(doc(db, 'partnerContacts', user.uid), {
      uid: user.uid,
      userId: user.uid,
      name: name.trim(),
      phone: storedPhone,
      countryCode,
      email: email.trim().toLowerCase(),
      emailVerified: verifiedFlag,
      role,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'profiles', user.uid), {
      uid: user.uid,
      userId: user.uid,
      role,
      status: 'pending',
      name: name.trim(),
      storeName: finalStoreName,
      bio: '',
      color: settings.brandColor || '#0d6e64',
      logo: '',
      visits: 0,
      clicks: 0,
      storeMode: 'affiliate',
      subUntil: '',
      about: '',
      policies: '',
      gallery: [],
      videos: [],
      shipMode: 'platform',
      shipFee: 0,
      whatsapp: '',
      waCountry: countryCode,
      waForm: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (name.trim().length < 2) {
      notify('يرجى إدخال الاسم الكامل', 'error');
      return;
    }
    if (role !== 'shipping' && storeName.trim().length < 2) {
      notify('يرجى إدخال اسم المتجر', 'error');
      return;
    }
    if (!validatePhoneByCountry(phone, countryCode)) {
      notify(`رقم الهاتف غير صحيح لدولة ${selectedCountry.name}`, 'error');
      return;
    }
    if (!validateEmail(email)) {
      notify('صيغة البريد الإلكتروني غير صحيحة', 'error');
      return;
    }

    setSending(true);
    try {
      // If email is already verified via Google/Firebase Auth, complete registration directly.
      if (isSameVerifiedEmail) {
        await savePartnerProfile(true);
        notify('تم إرسال طلب التسجيل بنجاح وهو الآن قيد المراجعة');
        return;
      }

      let res: Response | null = null;
      try {
        res = await fetch('/api/otp/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim() }),
        });
      } catch {
        res = null;
      }

      const contentType = res?.headers.get('content-type') || '';
      const isJsonApi = Boolean(res && contentType.includes('application/json'));

      if (!isJsonApi) {
        // Real verification enforced: without OTP server API (e.g. static Cloudflare hosting),
        // require the user to verify and use their Firebase account email directly.
        notify(
          `لتفعيل تأكيد البريد الحقيقي، يرجى استخدام بريد حسابك المؤكد (${user?.email || ''}) أو تسجيل الدخول بالبريد الجديد وتأكيده.`,
          'error',
        );
        return;
      }

      const data = await res!.json();
      if (!res!.ok) {
        notify(data.error || 'تعذر إرسال كود التأكيد', 'error');
        return;
      }
      setPreviewOtp(data.previewCode || '');
      setStep('otp');
      notify('تم إرسال كود التأكيد (صالح لمدة 10 دقائق)');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `profiles/${user.uid}`);
    } finally {
      setSending(false);
    }
  };

  const handleVerifyAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!/^\d{6}$/.test(otpCode.trim())) {
      notify('يرجى إدخال الكود المكون من 6 أرقام', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: otpCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok || !data.verified) {
        notify(data.error || 'كود التأكيد غير صحيح', 'error');
        return;
      }

      await savePartnerProfile(true);
      notify('تم إرسال طلب التسجيل بنجاح وهو الآن قيد المراجعة');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `profiles/${user.uid}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f4ee] py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#111c1a]">إكمال تسجيل الشريك</h1>
            <p className="text-sm text-[#4b5d59] mt-0.5">أنشئ ملفك في {settings.siteName || 'Affiliate Hub'} لتفعيل حسابك من الإدارة.</p>
          </div>
          <button type="button" onClick={() => void signOut()} className={btnSecondaryCls}>
            <LogOut className="w-4 h-4" />
            <span>خروج</span>
          </button>
        </div>

        {!emailVerified ? (
          <div className="bg-white border border-[#e4ded0] rounded-2xl p-6 md:p-8 max-w-lg mx-auto text-center space-y-5">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#e7f3f1] text-[#0d6e64] flex items-center justify-center">
              <Mail className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl font-extrabold text-[#111c1a]">تأكيد البريد الإلكتروني مطلوب</h2>
              <p className="text-sm text-[#4b5d59] leading-relaxed">
                أرسلنا رابط تأكيد حقيقي إلى بريدك الإلكتروني:
                <br />
                <strong dir="ltr" className="text-[#111c1a] font-mono">{user?.email}</strong>
              </p>
              <p className="text-xs text-[#6e7f7b]">
                افتح رسالة التأكيد واضغط على الرابط (افحص مجلد الرسائل غير المرغوب فيها Spam إن لم تجدها)، ثم اضغط «تحققت من بريدي».
              </p>
            </div>
            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                disabled={verifyingLink}
                onClick={() => void handleCheckVerified()}
                className={`${btnPrimaryCls} w-full py-3`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{verifyingLink ? 'جارٍ التحقق...' : 'تحققت من بريدي — متابعة'}</span>
              </button>
              <button
                type="button"
                disabled={sending || resendCooldown > 0}
                onClick={() => void handleResendVerificationLink()}
                className={`${btnSecondaryCls} w-full py-2.5 text-sm`}
              >
                {sending
                  ? 'جارٍ الإرسال...'
                  : resendCooldown > 0
                    ? `إعادة إرسال الرابط بعد ${resendCooldown} ثانية`
                    : 'إعادة إرسال رابط التأكيد'}
              </button>
            </div>
          </div>
        ) : null}

        {emailVerified && step === 'role' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {ROLE_CARDS.map((card) => {
                const Icon = card.icon;
                const active = role === card.role;
                return (
                  <button
                    key={card.role}
                    type="button"
                    onClick={() => setRole(card.role)}
                    className={`text-right p-5 rounded-2xl border transition-colors bg-white flex flex-col gap-3 ${
                      active ? 'border-[#0d6e64] ring-1 ring-[#0d6e64]' : 'border-[#e4ded0] hover:border-[#b7b0a0]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#e7f3f1] text-[#0d6e64] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-[#111c1a]">{card.title}</h3>
                      <p className="text-xs text-[#4b5d59] mt-1 leading-relaxed">{card.desc}</p>
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#111c1a]">
                      {card.points.map((p, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#0d6e64] shrink-0 mt-0.5" />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => setStep('form')} className={btnPrimaryCls}>
                متابعة كـ {ROLE_LABELS[role]}
              </button>
            </div>
          </div>
        ) : null}

        {emailVerified && step === 'form' ? (
          <form onSubmit={handleSendOtp} className="bg-white border border-[#e4ded0] rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-3">
              <h2 className="text-lg font-bold text-[#111c1a]">بيانات حساب {ROLE_LABELS[role]}</h2>
              <button type="button" onClick={() => setStep('role')} className="text-sm font-medium text-[#0d6e64] inline-flex items-center gap-1">
                <ArrowRight className="w-4 h-4" />
                <span>تغيير الدور</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="الاسم الكامل">
                <input type="text" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
              </Field>
              {role !== 'shipping' ? (
                <Field label="اسم المتجر">
                  <input type="text" required maxLength={120} value={storeName} onChange={(e) => setStoreName(e.target.value)} className={inputCls} />
                </Field>
              ) : (
                <div className="flex items-end pb-2 text-xs text-[#6e7f7b]">
                  سيتم استخدام اسمك كاسم شركة الشحن.
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="الدولة (18 دولة عربية)">
                <select value={countryCode} onChange={(e) => setCountryCode(e.target.value)} className={inputCls}>
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} (+{c.dial})
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="رقم الهاتف">
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={`${inputCls} text-left font-mono-num`}
                    placeholder={selectedCountry.placeholder}
                  />
                </Field>
              </div>
            </div>

            <Field
              label="البريد الإلكتروني"
              hint={
                isSameVerifiedEmail
                  ? 'هذا البريد مؤكد بالفعل عبر حسابك، يمكنك إكمال التسجيل مباشرة.'
                  : 'سيتم تأكيد بريدك الإلكتروني عند إرسال الطلب.'
              }
            >
              <input type="email" required dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className={`${inputCls} text-left`} />
            </Field>

            <div className="flex justify-end pt-2">
              <button type="submit" disabled={sending} className={btnPrimaryCls}>
                {sending
                  ? 'جارٍ الإرسال...'
                  : isSameVerifiedEmail
                    ? 'إرسال طلب التسجيل'
                    : 'متابعة وتأكيد البريد'}
              </button>
            </div>
          </form>
        ) : null}

        {emailVerified && step === 'otp' ? (
          <form onSubmit={handleVerifyAndRegister} className="bg-white border border-[#e4ded0] rounded-2xl p-6 space-y-5 max-w-md mx-auto">
            <div>
              <h2 className="text-lg font-bold text-[#111c1a]">تأكيد البريد الإلكتروني</h2>
              <p className="text-sm text-[#4b5d59] mt-1">
                أدخل رمز التحقق المرسل إلى <span dir="ltr" className="font-medium text-[#111c1a]">{email}</span>
              </p>
            </div>

            {previewOtp ? (
              <div className="p-3 rounded-xl bg-[#efeae0] text-xs text-[#111c1a] flex items-center justify-between gap-2">
                <span>رمز التحقق (وضع المعاينة):</span>
                <span className="font-mono-num font-bold text-base text-[#0d6e64] tracking-widest">{previewOtp}</span>
              </div>
            ) : null}

            <Field label="رمز التأكيد (6 أرقام)">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className={`${inputCls} text-center text-lg font-mono-num tracking-[0.4em]`}
                placeholder="000000"
              />
            </Field>

            <div className="flex items-center justify-between gap-2 pt-2">
              <button type="button" onClick={() => setStep('form')} className={btnSecondaryCls}>تعديل البيانات</button>
              <button type="submit" disabled={submitting} className={btnPrimaryCls}>
                {submitting ? 'جارٍ التحقق...' : 'تأكيد وإرسال الطلب'}
              </button>
            </div>
          </form>
        ) : null}
      </div>
    </div>
  );
}

export function StatusGateScreen({ status }: { status: 'pending' | 'rejected' | 'blocked' }) {
  const { signOut, profile } = useAuth();
  const config = {
    pending: {
      title: 'طلبك قيد المراجعة',
      desc: 'تم استلام بياناتك بنجاح، وتقوم الإدارة حالياً بمراجعة حسابك وتفعيله قريباً.',
      icon: Clock,
      color: 'text-[#b45309] bg-[#fffbeb]',
    },
    rejected: {
      title: 'لم تتم الموافقة',
      desc: 'نأسف، لم تتم الموافقة على طلب تفعيل هذا الحساب في الوقت الحالي.',
      icon: ShieldAlert,
      color: 'text-[#b91c1c] bg-[#fef2f2]',
    },
    blocked: {
      title: 'تم إيقاف متجرك مؤقتاً',
      desc: 'تم إيقاف هذا الحساب مؤقتاً من قِبل الإدارة. يرجى التواصل مع الدعم لمزيد من التفاصيل.',
      icon: Ban,
      color: 'text-[#b91c1c] bg-[#fef2f2]',
    },
  }[status];

  const Icon = config.icon;

  return (
    <div className="min-h-screen bg-[#f6f4ee] flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-[#e4ded0] rounded-2xl p-8 text-center space-y-4">
        <div className={`w-14 h-14 rounded-full mx-auto flex items-center justify-center ${config.color}`}>
          <Icon className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-bold text-[#111c1a]">{config.title}</h1>
        <p className="text-sm text-[#4b5d59] leading-relaxed">{config.desc}</p>
        {profile ? <p className="text-xs text-[#6e7f7b]">{profile.name} · {ROLE_LABELS[profile.role]}</p> : null}
        <div className="pt-3">
          <button type="button" onClick={() => void signOut()} className={btnSecondaryCls}>
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>
    </div>
  );
}
