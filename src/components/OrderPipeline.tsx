import { Check } from 'lucide-react';
import type { OrderStatus } from '../types';
import { ORDER_PIPELINE, ORDER_STATUS_LABELS, formatDateAr } from '../lib/constants';

export function getOrderTone(status: OrderStatus): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case 'delivered':
      return 'success';
    case 'shipping':
      return 'info';
    case 'received':
      return 'warning';
    case 'cancelled':
    case 'returned':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function OrderPipeline({
  status,
  history = [],
}: {
  status: OrderStatus;
  history?: { status: OrderStatus; at: string }[];
}) {
  const dateMap = new Map<OrderStatus, string>();
  history.forEach((h) => {
    if (!dateMap.has(h.status)) dateMap.set(h.status, h.at);
  });

  if (status === 'cancelled' || status === 'returned') {
    const dt = dateMap.get(status);
    return (
      <div className="py-3 px-4 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-sm font-semibold text-[#991b1b]">
        {status === 'cancelled' ? 'تم إلغاء هذا الطلب' : 'تم إرجاع هذا الطلب'}
        {dt ? <span className="mr-2 font-normal text-xs text-[#b91c1c]">({formatDateAr(dt)})</span> : null}
      </div>
    );
  }

  const activeIdx = ORDER_PIPELINE.indexOf(status);

  return (
    <div className="grid grid-cols-4 gap-2 py-2">
      {ORDER_PIPELINE.map((step, idx) => {
        const done = idx <= activeIdx;
        const stepDate = dateMap.get(step);
        return (
          <div key={step} className="flex flex-col items-center text-center gap-1.5 relative">
            {idx < ORDER_PIPELINE.length - 1 ? (
              <div
                className={`absolute top-3.5 left-[-50%] w-full h-[2px] z-0 ${
                  idx < activeIdx ? 'brand-bg' : 'bg-[#e4ded0]'
                }`}
              />
            ) : null}
            <div
              className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border transition-colors ${
                done ? 'brand-bg border-transparent text-white' : 'bg-white border-[#e4ded0] text-[#6e7f7b]'
              }`}
            >
              {done ? <Check className="w-3.5 h-3.5" /> : idx + 1}
            </div>
            <span className={`text-xs font-semibold ${done ? 'text-[#111c1a]' : 'text-[#6e7f7b]'}`}>
              {ORDER_STATUS_LABELS[step]}
            </span>
            <span className="text-[11px] text-[#6e7f7b] tabular-nums">
              {stepDate ? formatDateAr(stepDate) : '—'}
            </span>
          </div>
        );
      })}
    </div>
  );
}
