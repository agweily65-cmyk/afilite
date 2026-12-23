import React, { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { COLOR_PRESETS, COUNTRIES, isValidWhatsappDigits, normalizeWhatsappPhone } from '../lib/constants';
import { compressImageFile, parseVideoItem } from '../lib/utils';
import type { Profile, ShipMode, VideoItem } from '../types';
import { ImageUploader } from './ImageUploader';
import { Field, SafeImage, btnPrimaryCls, btnSecondaryCls, inputCls, useToast } from './ui';

export function StoreSettingsEditor({
  profile,
  isAdminEdit = false,
  onSaved,
}: {
  profile: Profile;
  isAdminEdit?: boolean;
  onSaved?: () => void;
}) {
  const { notify } = useToast();
  const [name, setName] = useState(profile.name || '');
  const [storeName, setStoreName] = useState(profile.storeName || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [color, setColor] = useState(profile.color || '#0d6e64');
  const [logo, setLogo] = useState(profile.logo || '');
  const [banner, setBanner] = useState(profile.banner || '');
  const [about, setAbout] = useState(profile.about || '');
  const [policies, setPolicies] = useState(profile.policies || '');
  const [gallery, setGallery] = useState<string[]>(Array.isArray(profile.gallery) ? profile.gallery.filter((g) => typeof g === 'string') : []);
  const [videos, setVideos] = useState<VideoItem[]>(Array.isArray(profile.videos) ? profile.videos : []);
  const [videoDraft, setVideoDraft] = useState('');
  const [shipMode, setShipMode] = useState<ShipMode>(profile.shipMode || 'platform');
  const [shipFee, setShipFee] = useState(String(profile.shipFee ?? 0));
  const [waCountry, setWaCountry] = useState(profile.waCountry || 'EG');
  const [whatsapp, setWhatsapp] = useState(profile.whatsapp || '');
  const [waEnabled, setWaEnabled] = useState(profile.waEnabled !== false);
  const [waForm, setWaForm] = useState(Boolean(profile.waForm));
  const [saving, setSaving] = useState(false);

  const isMarketer = profile.role === 'marketer';
  const isPrivate = isMarketer && profile.storeMode === 'private';

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      // §10: Logo max 512px WebP quality 0.75
      const dataUrl = await compressImageFile(file, 512, 0.75);
      setLogo(dataUrl);
    } catch {
      notify('تعذر ضغط اللوجو', 'error');
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 1280, 0.78);
      setBanner(dataUrl);
    } catch {
      notify('تعذر رفع صورة البنر', 'error');
    }
  };

  const addVideo = () => {
    const clean = videoDraft.trim();
    if (!clean || videos.length >= 4) return;
    const parsed = parseVideoItem(clean);
    setVideos([...videos, { url: clean, kind: parsed.kind }]);
    setVideoDraft('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !storeName.trim()) {
      notify('الاسم واسم المتجر مطلوبان', 'error');
      return;
    }

    let finalWhatsapp = '';
    if (isMarketer && whatsapp.trim()) {
      const intl = normalizeWhatsappPhone(whatsapp, waCountry);
      if (!isValidWhatsappDigits(intl)) {
        notify('رقم واتساب يجب أن يكون من 8 إلى 15 رقماً', 'error');
        return;
      }
      finalWhatsapp = intl;
    }

    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        name: name.trim().slice(0, 100),
        storeName: (profile.role === 'shipping' ? name : storeName).trim().slice(0, 120),
        bio: bio.trim().slice(0, 600),
        color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#0d6e64',
        logo,
        updatedAt: serverTimestamp(),
      };
      if (isMarketer || isAdminEdit) {
        payload.banner = banner;
        payload.about = about.slice(0, 4000);
        payload.policies = policies.slice(0, 8000);
        payload.gallery = gallery.slice(0, 10);
        payload.videos = videos.slice(0, 4);
        payload.shipMode = shipMode;
        payload.shipFee = Math.max(0, Number(shipFee) || 0);
      }
      if (isMarketer) {
        payload.waCountry = waCountry;
        payload.whatsapp = finalWhatsapp;
        payload.waEnabled = waEnabled;
        if (isPrivate || isAdminEdit) {
          payload.waForm = waForm;
        }
      }
      await updateDoc(doc(db, 'profiles', profile.uid), payload);
      notify('تم حفظ إعدادات المتجر بنجاح');
      onSaved?.();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `profiles/${profile.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-4">
        <h3 className="text-base font-bold text-[#111c1a]">البيانات الأساسية والهوية</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="الاسم">
            <input type="text" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </Field>
          {profile.role !== 'shipping' ? (
            <Field label="اسم المتجر">
              <input type="text" required maxLength={120} value={storeName} onChange={(e) => setStoreName(e.target.value)} className={inputCls} />
            </Field>
          ) : null}
        </div>
        <Field label="نبذة مختصرة">
          <textarea rows={2} maxLength={600} value={bio} onChange={(e) => setBio(e.target.value)} className={inputCls} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
          <div className="space-y-2">
            <span className="block text-sm font-medium text-[#111c1a]">اللون الأساسي للمتجر</span>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  className={`w-8 h-8 rounded-full border-2 transition-transform ${
                    color === preset ? 'border-[#111c1a] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: preset }}
                  aria-label={preset}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-9 h-8 p-0 border border-[#e4ded0] rounded cursor-pointer"
                aria-label="اختيار لون مخصص"
              />
            </div>
          </div>
          <div className="space-y-2">
            <span className="block text-sm font-medium text-[#111c1a]">لوجو المتجر (حتى 512px WebP)</span>
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-xl border border-[#e4ded0] overflow-hidden bg-[#efeae0] shrink-0">
                <SafeImage src={logo} alt="لوجو المتجر" className="w-full h-full object-cover" />
              </div>
              <label className={btnSecondaryCls}>
                <span>رفع صورة</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
              </label>
              {logo ? (
                <button type="button" onClick={() => setLogo('')} className="text-xs text-[#b91c1c] font-medium">
                  إزالة
                </button>
              ) : null}
            </div>
          </div>
        </div>
        {isMarketer || isAdminEdit ? (
          <div className="space-y-2 pt-2 border-t border-[#efeae0]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="block text-sm font-medium text-[#111c1a]">
                بنر المتجر (صورة الغلاف العريضة)
              </span>
              <span className="text-xs text-[#6e7f7b]">يُفضّل مقاس أفقي مثل 1200×400</span>
            </div>
            {banner ? (
              <div className="w-full aspect-[3/1] max-h-52 rounded-xl border border-[#e4ded0] overflow-hidden bg-[#efeae0]">
                <SafeImage src={banner} alt="بنر المتجر" className="w-full h-full object-cover" />
              </div>
            ) : (
              <div className="w-full h-24 rounded-xl border border-dashed border-[#d6cec0] bg-[#fbfaf6] flex items-center justify-center text-xs text-[#6e7f7b]">
                لا يوجد بنر حالياً
              </div>
            )}
            <div className="flex items-center gap-3">
              <label className={btnSecondaryCls}>
                <span>{banner ? 'تغيير البنر' : 'رفع بنر'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={handleBannerUpload} />
              </label>
              {banner ? (
                <button type="button" onClick={() => setBanner('')} className="text-xs text-[#b91c1c] font-medium">
                  إزالة البنر
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      {isMarketer ? (
        <div className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[#111c1a]">أيقونة الواتساب أسفل المتجر</h3>
              <p className="text-xs text-[#6e7f7b]">
                أضف رقم واتساب ليظهر زر عائم أسفل متجرك لتواصل العملاء معك، ويمكنك إظهاره أو إخفاؤه في أي وقت.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-[#111c1a] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={waEnabled}
                onChange={(e) => setWaEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#0d6e64]"
              />
              <span>{waEnabled ? 'ظاهر للعملاء' : 'مخفي'}</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Field label="الدولة">
              <select value={waCountry} onChange={(e) => setWaCountry(e.target.value)} className={inputCls}>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} (+{c.dial})
                  </option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <Field label="رقم واتساب (8 إلى 15 رقماً)">
                <input
                  type="tel"
                  dir="ltr"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  className={`${inputCls} text-left font-mono-num`}
                  placeholder="01012345678"
                />
              </Field>
            </div>
          </div>
          {isPrivate ? (
            <label className="inline-flex items-center gap-2 text-sm text-[#111c1a] cursor-pointer">
              <input type="checkbox" checked={waForm} onChange={(e) => setWaForm(e.target.checked)} className="w-4 h-4 accent-[#0d6e64]" />
              <span>تفعيل نموذج طلب قبل واتساب</span>
            </label>
          ) : null}
        </div>
      ) : null}

      {isMarketer ? (
        <>
          <div className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#111c1a]">إعدادات الشحن</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="طريقة حساب الشحن">
                <select value={shipMode} onChange={(e) => setShipMode(e.target.value as ShipMode)} className={inputCls}>
                  <option value="platform">أسعار المنصة وشركات الشحن (platform)</option>
                  <option value="fixed">سعر ثابت (fixed)</option>
                  <option value="free">شحن مجاني (free)</option>
                </select>
              </Field>
              {shipMode === 'fixed' ? (
                <Field label="قيمة الشحن الثابت (ج.م)">
                  <input type="number" min={0} step="0.01" value={shipFee} onChange={(e) => setShipFee(e.target.value)} className={`${inputCls} tabular-nums`} />
                </Field>
              ) : null}
            </div>
          </div>

          <div className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-[#111c1a]">صفحات المتجر</h3>
            <Field label="صفحة من نحن (حتى 4000 حرف)">
              <textarea rows={4} maxLength={4000} value={about} onChange={(e) => setAbout(e.target.value)} className={inputCls} />
            </Field>
            <Field label="صفحة السياسات (حتى 8000 حرف)" hint="الفقرة التي يقل سطرها الأول عن 50 حرفاً يُعرض سطرها الأول كعنوان.">
              <textarea rows={6} maxLength={8000} value={policies} onChange={(e) => setPolicies(e.target.value)} className={inputCls} />
            </Field>
          </div>

          <div className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-5">
            <h3 className="text-base font-bold text-[#111c1a]">معرض الصور والفيديوهات</h3>
            <ImageUploader images={gallery} onChange={setGallery} max={10} label="صور المعرض (حتى 10)" />
            <div className="space-y-2">
              <span className="text-sm font-medium text-[#111c1a]">فيديوهات المعرض (حتى 4 روابط)</span>
              <div className="flex gap-2">
                <input
                  type="url"
                  dir="ltr"
                  value={videoDraft}
                  onChange={(e) => setVideoDraft(e.target.value)}
                  className={`${inputCls} flex-1 text-left`}
                  placeholder="YouTube, Shorts, Vimeo, TikTok, Instagram, Facebook, MP4..."
                />
                <button type="button" onClick={addVideo} className={btnSecondaryCls}>
                  <Plus className="w-4 h-4" />
                  <span>إضافة</span>
                </button>
              </div>
              {videos.map((v, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 text-xs bg-[#fbfaf6] border border-[#e4ded0] rounded-lg px-3 py-2">
                  <span className="truncate font-mono-num" dir="ltr">{v.url}</span>
                  <button type="button" onClick={() => setVideos(videos.filter((_, i) => i !== idx))} className="text-[#b91c1c]">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className={btnPrimaryCls}>
          {saving ? 'جارٍ الحفظ...' : 'حفظ التغييرات'}
        </button>
      </div>
    </form>
  );
}
