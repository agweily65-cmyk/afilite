import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Copy, FileDown } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { GOVERNORATES, ORDER_FLOW, ORDER_STATUS_LABELS, ROLE_LABELS, formatEGP } from '../lib/constants';
import { copyToClipboard, exportOrderPdf, formatOrderCopyText } from '../lib/utils';
import type { CommissionStatus, Order, OrderStatus, ShippingRate } from '../types';
import { DashboardShell, type DashTab } from '../components/DashboardShell';
import { OrderPipeline, getOrderTone } from '../components/OrderPipeline';
import { EmptyState, StatusText, btnPrimaryCls, btnSecondaryCls, inputCls, useToast } from '../components/ui';

const TABS: DashTab[] = [
  { id: 'orders', label: 'الطلبات' },
  { id: 'zones', label: 'المناطق' },
  { id: 'account', label: 'الحساب' },
];

export function ShippingDashboard() {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const [tab, setTab] = useState('orders');

  const [orders, setOrders] = useState<Order[]>([]);
  const [rates, setRates] = useState<Map<number, ShippingRate>>(new Map());
  const [filter, setFilter] = useState<'active' | 'delivered' | 'returned' | 'all'>('active');
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [feeDraft, setFeeDraft] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      onSnapshot(
        query(collection(db, 'orders'), where('shippingId', '==', user.uid), limit(200)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
          list.sort((a, b) => String(b.placedAt || '').localeCompare(String(a.placedAt || '')));
          setOrders(list);
          const td: Record<string, string> = {};
          list.forEach((o) => { td[o.orderNo] = o.trackingNo || ''; });
          setTrackingDraft(td);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'orders'),
      ),
      onSnapshot(
        query(collection(db, 'shippingRates'), where('companyId', '==', user.uid), limit(50)),
        (snap) => {
          const map = new Map<number, ShippingRate>();
          const fd: Record<number, string> = {};
          snap.docs.forEach((d) => {
            const r = d.data() as ShippingRate;
            const idx = GOVERNORATES.indexOf(r.governorate);
            const resolvedIdx = idx >= 0 ? idx : r.govIndex;
            map.set(resolvedIdx, { ...r, id: d.id, govIndex: resolvedIdx });
            fd[resolvedIdx] = String(r.price);
          });
          setRates(map);
          setFeeDraft(fd);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'shippingRates'),
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (filter === 'active') return o.status === 'new' || o.status === 'received' || o.status === 'shipping';
      if (filter === 'delivered') return o.status === 'delivered';
      if (filter === 'returned') return o.status === 'returned';
      return true;
    });
  }, [orders, filter]);

  const updateOrder = async (order: Order, nextStatus?: OrderStatus) => {
    const newTracking = (trackingDraft[order.orderNo] ?? order.trackingNo ?? '').trim();
    const nowIso = new Date().toISOString();
    const nextHistory = nextStatus ? [...(order.history || []), { status: nextStatus, at: nowIso }] : order.history || [];

    try {
      const batch = writeBatch(db);
      const patch: Record<string, unknown> = { trackingNo: newTracking, updatedAt: serverTimestamp() };
      if (nextStatus) {
        patch.status = nextStatus;
        patch.history = nextHistory;
      }
      batch.update(doc(db, 'orders', order.orderNo), patch);
      batch.update(doc(db, 'merchantOrders', order.orderNo), patch);
      batch.update(doc(db, 'tracking', order.orderNo), patch);
      await batch.commit();

      if (nextStatus) {
        const commTarget: CommissionStatus =
          nextStatus === 'delivered' ? 'earned' : nextStatus === 'returned' || nextStatus === 'cancelled' ? 'cancelled' : 'pending';
        void updateDoc(doc(db, 'commissions', order.orderNo), {
          status: commTarget,
          history: [{ status: commTarget, at: nowIso }],
          updatedAt: serverTimestamp(),
        }).catch(() => {});
      }

      notify(nextStatus ? `تم تحديث حالة الطلب إلى ${ORDER_STATUS_LABELS[nextStatus]}` : 'تم حفظ رقم التتبع');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `orders/${order.orderNo}`);
    }
  };

  const saveRate = async (govIndex: number, governorate: string, enable: boolean) => {
    if (!user || !profile) return;
    const id = `${user.uid}_${govIndex}`;
    try {
      if (!enable) {
        await deleteDoc(doc(db, 'shippingRates', id));
        notify(`تم إيقاف تغطية ${governorate}`);
        return;
      }
      const price = Math.max(0, Number(feeDraft[govIndex] ?? rates.get(govIndex)?.price ?? 50) || 0);
      await setDoc(doc(db, 'shippingRates', id), {
        companyId: user.uid,
        companyName: profile.storeName || profile.name,
        governorate,
        govIndex,
        price,
        updatedAt: serverTimestamp(),
      });
      notify(`تم حفظ سعر ${governorate}`);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `shippingRates/${id}`);
    }
  };

  return (
    <DashboardShell title="لوحة شركة الشحن" tabs={TABS} activeTab={tab} onTabChange={setTab}>
      {tab === 'orders' ? (
        <div className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-[#ebe6da] rounded-xl w-fit">
            {([['active', 'قيد التنفيذ'], ['delivered', 'تم التسليم'], ['returned', 'مرتجع'], ['all', 'الكل']] as const).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${filter === k ? 'bg-white text-[#111c1a] shadow-sm' : 'text-[#4b5d59]'}`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <EmptyState title="لا توجد طلبات مسندة" />
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((o) => (
                <div key={o.orderNo} className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num text-xs font-bold text-[#0d6e64]">{o.orderNo}</span>
                        <StatusText label={ORDER_STATUS_LABELS[o.status]} tone={getOrderTone(o.status)} />
                      </div>
                      <h3 className="font-bold text-[#111c1a]">{o.productName} × {o.qty}</h3>
                      <p className="text-xs text-[#4b5d59]">{o.customerName} · <span className="font-mono-num">{o.customerPhone}</span></p>
                      <p className="text-xs text-[#4b5d59]">{o.governorate} — {o.address}</p>
                    </div>
                    <div className="text-left space-y-1">
                      <span className="text-xs text-[#6e7f7b] block">المطلوب تحصيله</span>
                      <span className="text-base font-bold text-[#111c1a] tabular-nums">
                        {o.paymentMethod === 'online' ? 'مدفوع إلكترونياً' : formatEGP(o.total)}
                      </span>
                    </div>
                  </div>
                  <OrderPipeline status={o.status} history={o.history} />
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#efeae0]">
                    <div className="flex gap-2">
                      <input type="text" value={trackingDraft[o.orderNo] ?? ''} onChange={(e) => setTrackingDraft({ ...trackingDraft, [o.orderNo]: e.target.value })} className={`${inputCls} w-44 py-1.5 text-xs font-mono-num`} placeholder="رقم التتبع" />
                      <button type="button" onClick={() => void updateOrder(o)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>حفظ</button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {ORDER_FLOW[o.status].next ? (
                        <button type="button" onClick={() => void updateOrder(o, ORDER_FLOW[o.status].next!)} className={`${btnPrimaryCls} py-1.5 px-3 text-xs`}>
                          {ORDER_STATUS_LABELS[ORDER_FLOW[o.status].next!]}
                        </button>
                      ) : null}
                      {ORDER_FLOW[o.status].alt ? (
                        <button type="button" onClick={() => void updateOrder(o, ORDER_FLOW[o.status].alt!)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
                          {ORDER_STATUS_LABELS[ORDER_FLOW[o.status].alt!]}
                        </button>
                      ) : null}
                      <button type="button" onClick={async () => { await copyToClipboard(formatOrderCopyText(o, true)); notify('تم النسخ'); }} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ</span>
                      </button>
                      <button type="button" onClick={() => void exportOrderPdf(o, true)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
                        <FileDown className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'zones' ? (
        <div className="space-y-4">
          <p className="text-sm text-[#4b5d59]">حدد المحافظات الـ 27 التي تغطيها شركتك وسعر التوصيل لكل محافظة.</p>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {GOVERNORATES.map((gov, idx) => {
              const active = rates.has(idx);
              return (
                <div key={gov} className="bg-white border border-[#e4ded0] rounded-2xl p-4 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-sm">{gov}</p>
                    <StatusText label={active ? 'مفعّلة' : 'موقوفة'} tone={active ? 'success' : 'neutral'} />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input type="number" min={0} value={feeDraft[idx] ?? ''} onChange={(e) => setFeeDraft({ ...feeDraft, [idx]: e.target.value })} className={`${inputCls} w-20 py-1.5 text-xs tabular-nums`} placeholder="السعر" />
                    <button type="button" onClick={() => void saveRate(idx, gov, true)} className={`${btnPrimaryCls} py-1.5 px-2.5 text-xs`}>حفظ</button>
                    {active ? (
                      <button type="button" onClick={() => void saveRate(idx, gov, false)} className={`${btnSecondaryCls} py-1.5 px-2.5 text-xs`}>إيقاف</button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === 'account' && profile ? (
        <div className="max-w-lg bg-white border border-[#e4ded0] rounded-2xl p-6 space-y-3">
          <h2 className="text-lg font-bold">{profile.storeName}</h2>
          <p className="text-sm text-[#4b5d59]">{profile.name} · {ROLE_LABELS[profile.role]}</p>
          <p className="text-xs text-[#6e7f7b]">المحافظات المغطاة: <strong className="text-[#111c1a] tabular-nums">{rates.size} / 27</strong></p>
        </div>
      ) : null}
    </DashboardShell>
  );
}
