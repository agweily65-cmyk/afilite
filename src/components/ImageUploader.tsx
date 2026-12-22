import { useRef, useState } from 'react';
import { ImagePlus, Trash2, Loader2 } from 'lucide-react';
import { compressImageFile } from '../lib/utils';
import { SafeImage, useToast } from './ui';

export function ImageUploader({
  images,
  onChange,
  max = 10,
  label = 'صور المنتج',
  maxDim = 1080,
}: {
  images: string[];
  onChange: (next: string[]) => void;
  max?: number;
  label?: string;
  maxDim?: number;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const { notify } = useToast();

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const remaining = max - images.length;
    if (remaining <= 0) {
      notify(`الحد الأقصى هو ${max} صور`, 'info');
      return;
    }
    setUploading(true);
    try {
      const selected = Array.from(files)
        .filter((f) => f.type.startsWith('image/'))
        .slice(0, remaining);
      // Parallel WebP compression (§10)
      const compressedList = await Promise.all(
        selected.map((file) => compressImageFile(file, maxDim, 0.75)),
      );
      if (compressedList.length > 0) {
        onChange([...images, ...compressedList].slice(0, max));
        notify(`تم ضغط وإضافة ${compressedList.length} صورة بنجاح`);
      }
    } catch {
      notify('تعذر ضغط إحدى الصور', 'error');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-[#111c1a]">{label}</span>
        <span className="text-xs text-[#6e7f7b] tabular-nums">
          {images.length} / {max}
        </span>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
        {images.map((src, idx) => (
          <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-[#e4ded0] bg-[#efeae0] group">
            <SafeImage src={src} alt={`صورة ${idx + 1}`} className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => onChange(images.filter((_, i) => i !== idx))}
              aria-label="حذف الصورة"
              className="absolute top-1 left-1 w-7 h-7 rounded-md bg-black/65 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        {images.length < max ? (
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="aspect-square rounded-xl border border-dashed border-[#c5beaf] bg-[#fbfaf6] hover:border-[#0d6e64] hover:bg-[#e7f3f1]/50 flex flex-col items-center justify-center gap-1 text-xs font-medium text-[#4b5d59] transition-colors"
          >
            {uploading ? (
              <Loader2 className="w-5 h-5 animate-spin brand-text" />
            ) : (
              <>
                <ImagePlus className="w-5 h-5" />
                <span>إضافة</span>
              </>
            )}
          </button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple={max > 1}
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
      <p className="text-[11px] text-[#6e7f7b]">ضغط تلقائي بصيغة WebP حتى {maxDim}px بالتوازي قبل الحفظ.</p>
    </div>
  );
}
