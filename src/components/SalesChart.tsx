import { useMemo, useState } from 'react';
import { formatEGP, toDateObj } from '../lib/constants';
import type { Order } from '../types';

export function SalesChart({ orders }: { orders: Order[] }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const days = useMemo(() => {
    const result: { key: string; label: string; total: number; count: number }[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 13; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
        day: 'numeric',
        month: 'short',
      }).format(d);
      result.push({ key, label, total: 0, count: 0 });
    }

    const byKey = new Map(result.map((r) => [r.key, r]));
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const d = toDateObj(o.placedAt || o.createdAt);
      if (!d) continue;
      const key = d.toISOString().slice(0, 10);
      const bucket = byKey.get(key);
      if (bucket) {
        bucket.total += Number(o.total || 0);
        bucket.count += 1;
      }
    }
    return result;
  }, [orders]);

  const maxVal = Math.max(100, ...days.map((d) => d.total));
  const total14 = days.reduce((acc, d) => acc + d.total, 0);

  return (
    <div className="bg-white border border-[#e4ded0] rounded-2xl p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-5">
        <div>
          <h3 className="text-base font-bold text-[#111c1a]">مبيعات آخر 14 يوماً</h3>
          <p className="text-xs text-[#6e7f7b] mt-0.5">إجمالي الطلبات غير الملغاة حسب تاريخ الإنشاء</p>
        </div>
        <span className="text-sm font-bold text-[#0d6e64] tabular-nums">{formatEGP(total14)}</span>
      </div>

      <div className="relative h-48 flex items-end gap-1.5 sm:gap-2 pt-8">
        {days.map((day, idx) => {
          const heightPct = day.total > 0 ? Math.max(6, Math.round((day.total / maxVal) * 100)) : 2;
          const active = hoverIdx === idx;
          return (
            <div
              key={day.key}
              className="flex-1 h-full flex flex-col justify-end items-center relative"
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
            >
              {active ? (
                <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 px-2.5 py-1 rounded-lg bg-[#111c1a] text-white text-[11px] whitespace-nowrap pointer-events-none shadow">
                  <div className="font-semibold tabular-nums">{formatEGP(day.total)}</div>
                  <div className="text-white/75 text-center">{day.label} · {day.count} طلب</div>
                </div>
              ) : null}
              <div
                className={`w-full rounded-t-md transition-all duration-150 ${
                  day.total > 0
                    ? active
                      ? 'brand-bg'
                      : 'bg-[#0d6e64]/80'
                    : 'bg-[#ebe6da]'
                }`}
                style={{ height: `${heightPct}%` }}
              />
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between text-[11px] text-[#6e7f7b] tabular-nums">
        <span>{days[0]?.label}</span>
        <span>{days[6]?.label}</span>
        <span>{days[13]?.label}</span>
      </div>
    </div>
  );
}
