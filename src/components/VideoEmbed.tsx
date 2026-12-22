import { ExternalLink } from 'lucide-react';
import { parseVideoItem } from '../lib/utils';
import type { VideoItem } from '../types';

export function VideoEmbed({ video }: { video: VideoItem }) {
  const parsed = parseVideoItem(video.url);

  if (parsed.kind === 'video' && parsed.embedUrl) {
    return (
      <div className="rounded-2xl overflow-hidden border border-[#e4ded0] bg-black aspect-video">
        <video src={parsed.embedUrl} controls className="w-full h-full object-contain" />
      </div>
    );
  }

  if (parsed.embedUrl) {
    return (
      <div
        className={`rounded-2xl overflow-hidden border border-[#e4ded0] bg-black mx-auto w-full ${
          parsed.vertical ? 'max-w-[300px] aspect-[9/16]' : 'aspect-video'
        }`}
      >
        <iframe
          src={parsed.embedUrl}
          title="فيديو"
          className="w-full h-full border-0"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  const labelMap: Record<string, string> = {
    tiktok: 'مشاهدة على تيك توك',
    instagram: 'مشاهدة على إنستجرام',
    facebook: 'مشاهدة على فيسبوك',
    link: 'فتح رابط الفيديو',
  };

  return (
    <a
      href={video.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-[#e4ded0] bg-white hover:bg-[#f6f4ee] text-sm font-semibold text-[#0d6e64] transition-colors"
    >
      <span>{labelMap[parsed.kind || 'link'] || 'فتح الفيديو'}</span>
      <ExternalLink className="w-4 h-4 shrink-0" />
    </a>
  );
}
