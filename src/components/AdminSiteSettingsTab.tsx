import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { RotateCcw } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth, DEFAULT_SETTINGS } from '../contexts/AuthContext';
import { COLOR_PRESETS, HERO_IMAGE } from '../lib/constants';
import { ImageUploader } from './ImageUploader';
import { Field, btnPrimaryCls, btnSecondaryCls, inputCls, useToast } from './ui';

export function AdminSiteSettingsTab() {
  const { settings } = useAuth();
  const { notify } = useToast();

  const [siteName, setSiteName] = useState(settings.siteName || 'Affiliate Hub');
  const [siteLogos, setSiteLogos] = useState<string[]>(settings.siteLogo ? [settings.siteLogo] : []);
  const [brandColor, setBrandColor] = useState(settings.brandColor || '#0d6e64');
  const [heroEyebrow, setHeroEyebrow] = useState(settings.heroEyebrow || '');
  const [heroTitle, setHeroTitle] = useState(settings.heroTitle || '');
  const [heroSubtitle, setHeroSubtitle] = useState(settings.heroSubtitle || '');
  const [heroImages, setHeroImages] = useState<string[]>(settings.heroImage ? [settings.heroImage] : [HERO_IMAGE]);
  const [footerText, setFooterText] = useState(settings.footerText || '');
  const [supportWhatsapp, setSupportWhatsapp] = useState(settings.supportWhatsapp || '');
  const [supportEmail, setSupportEmail] = useState(settings.supportEmail || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSiteName(settings.siteName || 'Affiliate Hub');
    setSiteLogos(settings.siteLogo ? [settings.siteLogo] : []);
    setBrandColor(settings.brandColor || '#0d6e64');
    setHeroEyebrow(settings.heroEyebrow || DEFAULT_SETTINGS.heroEyebrow || '');
    setHeroTitle(settings.heroTitle || DEFAULT_SETTINGS.heroTitle || '');
    setHeroSubtitle(settings.heroSubtitle || DEFAULT_SETTINGS.heroSubtitle || '');
    setHeroImages(settings.heroImage ? [settings.heroImage] : [HERO_IMAGE]);
    setFooterText(settings.footerText || DEFAULT_SETTINGS.footerText || '');
    setSupportWhatsapp(settings.supportWhatsapp || '');
    setSupportEmail(settings.supportEmail || '');
  }, [settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteName.trim()) {
      notify('يرجى إدخال اسم الموقع', 'error');
      return;
    }
    setSaving(true);
    try {
      await setDoc(
        doc(db, 'settings', 'main'),
        {
          siteName: siteName.trim().slice(0, 80),
          siteLogo: siteLogos[0] || '',
          brandColor: /^#[0-9a-fA-F]{6}$/.test(brandColor) ? brandColor : '#0d6e64',
          heroEyebrow: heroEyebrow.trim().slice(0, 120),
          heroTitle: heroTitle.trim().slice(0, 180),
          heroSubtitle: heroSubtitle.trim().slice(0, 500),
          heroImage: heroImages[0] || HERO_IMAGE,
          footerText: footerText.trim().slice(0, 200),
          supportWhatsapp: supportWhatsapp.replace(/\D/g, '').slice(0, 18),
          supportEmail: supportEmail.trim().slice(0, 140),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      notify('تم حفظ إعدادات وهوية الموقع وتطبيقها فوراً على كامل المنصة');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'settings/main');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#111c1a]">إعدادات وهوية الموقع</h1>
        <p className="text-sm text-[#4b5d59] mt-1">
          تحكم كامل في اسم المنصة، الشعار، الألوان، نصوص الصفحة الرئيسية، وصورة الواجهة. أي تعديل يظهر فوراً لجميع المستخدمين.
        </p>
      </div>

      <section className="bg-white border border-[#e4ded0] rounded-2xl p-6 space-y-5">
        <h2 className="text-lg font-bold text-[#111c1a]">الهوية الأساسية</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <Field label="اسم الموقع / المنصة">
            <input
              type="text"
              required
              maxLength={80}
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              className={inputCls}
              placeholder="Affiliate Hub"
            />
          </Field>

          <Field label="اللون الرئيسي للمنصة">
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setBrandColor(c)}
                  aria-label={c}
                  className={`w-8 h-8 rounded-lg border-2 transition-transform ${
                    brandColor.toLowerCase() === c.toLowerCase() ? 'border-[#111c1a] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input
                type="color"
                value={brandColor}
                onChange={(e) => setBrandColor(e.target.value)}
                className="w-9 h-9 rounded-lg border border-[#e4ded0] cursor-pointer p-0.5 bg-white"
              />
            </div>
          </Field>
        </div>

        <Field label="شعار الموقع (اللوجو)" hint="يُضغط تلقائياً إلى 512px بصيغة WebP ويظهر في الشريط الجانبي والصفحة الرئيسية.">
          <ImageUploader images={siteLogos} onChange={setSiteLogos} max={1} maxDim={512} label="رفع شعار الموقع" />
        </Field>
      </section>

      <section className="bg-white border border-[#e4ded0] rounded-2xl p-6 space-y-5">
        <h2 className="text-lg font-bold text-[#111c1a]">محتوى الصفحة الرئيسية</h2>

        <Field label="العنوان الصغير أعلى العنوان الرئيسي">
          <input
            type="text"
            maxLength={120}
            value={heroEyebrow}
            onChange={(e) => setHeroEyebrow(e.target.value)}
            className={inputCls}
          />
        </Field>

        <Field label="العنوان الرئيسي للواجهة">
          <input
            type="text"
            maxLength={180}
            value={heroTitle}
            onChange={(e) => setHeroTitle(e.target.value)}
            className={inputCls}
          />
        </Field>

        <Field label="الوصف أسفل العنوان الرئيسي">
          <textarea
            rows={3}
            maxLength={500}
            value={heroSubtitle}
            onChange={(e) => setHeroSubtitle(e.target.value)}
            className={inputCls}
          />
        </Field>

        <Field label="صورة الواجهة الرئيسية (Hero)">
          <div className="space-y-2">
            <ImageUploader images={heroImages} onChange={setHeroImages} max={1} maxDim={1080} label="تغيير صورة الواجهة" />
            <button
              type="button"
              onClick={() => setHeroImages([HERO_IMAGE])}
              className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الصورة الافتراضية</span>
            </button>
          </div>
        </Field>
      </section>

      <section className="bg-white border border-[#e4ded0] rounded-2xl p-6 space-y-5">
        <h2 className="text-lg font-bold text-[#111c1a]">التذييل ومعلومات الدعم</h2>

        <Field label="نص تذييل الصفحة (Footer)">
          <input
            type="text"
            maxLength={200}
            value={footerText}
            onChange={(e) => setFooterText(e.target.value)}
            className={inputCls}
          />
        </Field>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="واتساب الدعم الفني (أرقام دولية بدون +)" hint="مثال: 201012345678">
            <input
              type="tel"
              dir="ltr"
              value={supportWhatsapp}
              onChange={(e) => setSupportWhatsapp(e.target.value)}
              className={inputCls}
              placeholder="201012345678"
            />
          </Field>
          <Field label="بريد الدعم الفني">
            <input
              type="email"
              dir="ltr"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className={inputCls}
              placeholder="support@example.com"
            />
          </Field>
        </div>
      </section>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className={`${btnPrimaryCls} px-8 py-3 text-base`}>
          {saving ? 'جارٍ الحفظ...' : 'حفظ كل إعدادات الموقع'}
        </button>
      </div>
    </form>
  );
}
