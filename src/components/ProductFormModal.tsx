import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { CATEGORIES, formatEGP } from '../lib/constants';
import { calculatePrivateSalePrice, calculateSalePrice, parseVideoItem } from '../lib/utils';
import type { VideoItem } from '../types';
import { ImageUploader } from './ImageUploader';
import { Field, Modal, btnPrimaryCls, btnSecondaryCls, inputCls } from './ui';

export interface ProductFormValues {
  name: string;
  category: string;
  description: string;
  price: number;
  commission: number;
  stock: number;
  sizes: string[];
  colors: string[];
  images: string[];
  gallery: string[];
  videos: VideoItem[];
  status?: 'active' | 'hidden';
}

export function ProductFormModal({
  open,
  onClose,
  title,
  mode,
  feePercent = 10,
  initial,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  mode: 'merchant' | 'private';
  feePercent?: number;
  initial?: Partial<ProductFormValues>;
  onSubmit: (values: ProductFormValues) => Promise<void>;
}) {
  const [name, setName] = useState(initial?.name || '');
  const [category, setCategory] = useState(initial?.category || CATEGORIES[0]);
  const [description, setDescription] = useState(initial?.description || '');
  const [price, setPrice] = useState(initial?.price !== undefined ? String(initial.price) : '');
  const [commission, setCommission] = useState(
    initial?.commission !== undefined ? String(initial.commission) : '30',
  );
  const [stock, setStock] = useState(initial?.stock !== undefined ? String(initial.stock) : '20');
  const [sizesInput, setSizesInput] = useState((initial?.sizes || []).join('، '));
  const [colorsInput, setColorsInput] = useState((initial?.colors || []).join('، '));
  const [images, setImages] = useState<string[]>(initial?.images || []);
  const [gallery, setGallery] = useState<string[]>(initial?.gallery || []);
  const [videos, setVideos] = useState<VideoItem[]>(initial?.videos || []);
  const [videoDraft, setVideoDraft] = useState('');
  const [status, setStatus] = useState<'active' | 'hidden'>(initial?.status || 'active');
  const [saving, setSaving] = useState(false);

  const numericPrice = Number(price) || 0;
  const numericComm = Number(commission) || 0;
  const salePrice =
    mode === 'merchant'
      ? calculateSalePrice(numericPrice, numericComm, feePercent)
      : calculatePrivateSalePrice(numericPrice);
  const platformFee = Math.max(0, Math.round((numericPrice * feePercent) / 100));

  const addVideo = () => {
    const clean = videoDraft.trim();
    if (!clean || videos.length >= 4) return;
    const parsed = parseVideoItem(clean);
    setVideos([...videos, { url: clean, kind: parsed.kind }]);
    setVideoDraft('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || numericPrice <= 0) return;

    const sizes = sizesInput.split(/[,،]/).map((s) => s.trim()).filter(Boolean).slice(0, 20);
    const colors = colorsInput.split(/[,،]/).map((s) => s.trim()).filter(Boolean).slice(0, 20);

    setSaving(true);
    try {
      await onSubmit({
        name: name.trim().slice(0, 160),
        category,
        description: description.trim().slice(0, 3000),
        price: numericPrice,
        commission: mode === 'merchant' ? Math.max(0, numericComm) : 0,
        stock: Math.max(0, Math.floor(Number(stock) || 0)),
        sizes,
        colors,
        images: images.slice(0, 10),
        gallery: gallery.slice(0, 10),
        videos: videos.slice(0, 4),
        ...(mode === 'private' ? { status } : {}),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth="max-w-2xl">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="اسم المنتج">
            <input type="text" required maxLength={160} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
          </Field>
          <Field label="التصنيف">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="الوصف">
          <textarea rows={3} maxLength={3000} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label={mode === 'merchant' ? 'سعر التاجر (ج.م)' : 'سعر البيع (ج.م)'}>
            <input type="number" required min={1} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className={`${inputCls} tabular-nums`} />
          </Field>
          {mode === 'merchant' ? (
            <Field label="عمولة المسوّق (ج.م)">
              <input type="number" required min={0} step="0.01" value={commission} onChange={(e) => setCommission(e.target.value)} className={`${inputCls} tabular-nums`} />
            </Field>
          ) : (
            <Field label="الحالة">
              <select value={status} onChange={(e) => setStatus(e.target.value as 'active' | 'hidden')} className={inputCls}>
                <option value="active">ظاهر</option>
                <option value="hidden">مخفي</option>
              </select>
            </Field>
          )}
          <Field label="المخزون المتاح">
            <input type="number" required min={0} step="1" value={stock} onChange={(e) => setStock(e.target.value)} className={`${inputCls} tabular-nums`} />
          </Field>
        </div>

        {numericPrice > 0 ? (
          <div className="p-3.5 rounded-xl bg-[#efeae0] flex flex-wrap items-center justify-between gap-3 text-sm">
            {mode === 'merchant' ? (
              <span>
                رسوم المنصة ({feePercent}%): <strong className="tabular-nums">{formatEGP(platformFee)}</strong>
              </span>
            ) : (
              <span>منتج متجر خاص — بدون عمولة أو رسوم منصة</span>
            )}
            <span>
              سعر البيع النهائي (مقرّب لأعلى): <strong className="text-[#0d6e64] tabular-nums">{formatEGP(salePrice)}</strong>
            </span>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="المقاسات (مفصولة بفاصلة)" hint="مثال: S، M، L، XL">
            <input type="text" value={sizesInput} onChange={(e) => setSizesInput(e.target.value)} className={inputCls} placeholder="S، M، L" />
          </Field>
          <Field label="الألوان (مفصولة بفاصلة)" hint="مثال: أسود، أبيض، بيج">
            <input type="text" value={colorsInput} onChange={(e) => setColorsInput(e.target.value)} className={inputCls} placeholder="أسود، أبيض" />
          </Field>
        </div>

        <ImageUploader images={images} onChange={setImages} max={10} label="صور المنتج (حتى 10)" />
        <ImageUploader images={gallery} onChange={setGallery} max={10} label="صور إضافية (اختياري)" />

        <div className="space-y-2">
          <span className="text-sm font-medium text-[#111c1a]">فيديوهات المنتج (حتى 4 روابط)</span>
          <div className="flex gap-2">
            <input
              type="url"
              dir="ltr"
              value={videoDraft}
              onChange={(e) => setVideoDraft(e.target.value)}
              className={`${inputCls} flex-1 text-left`}
              placeholder="YouTube, Shorts, Vimeo, TikTok, MP4..."
            />
            <button type="button" onClick={addVideo} className={btnSecondaryCls}>
              <Plus className="w-4 h-4" />
              <span>إضافة</span>
            </button>
          </div>
          {videos.map((v, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-xs bg-[#fbfaf6] border border-[#e4ded0] rounded-lg px-3 py-2">
              <span className="truncate font-mono-num" dir="ltr">{v.url}</span>
              <button type="button" onClick={() => setVideos(videos.filter((_, idx) => idx !== i))} className="text-[#b91c1c]">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#efeae0]">
          <button type="button" onClick={onClose} className={btnSecondaryCls}>إلغاء</button>
          <button type="submit" disabled={saving} className={btnPrimaryCls}>
            {saving ? 'جارٍ الحفظ...' : 'حفظ المنتج'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
