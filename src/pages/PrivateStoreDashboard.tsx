import { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Copy, MessageCircle, MessageSquare, Plus, AlertTriangle } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { ORDER_FLOW, ORDER_STATUS_LABELS, formatDateAr, formatEGP, formatNumber } from '../lib/constants';
import {
  buildWhatsappUrl,
  calculatePrivateSalePrice,
  copyToClipboard,
  getSubscriptionDaysLeft,
  isSubscriptionActive,
} from '../lib/utils';
import type { MerchantOrder, OrderMessage, OrderStatus, StoreProduct, WaOrder } from '../types';
import { DashboardShell, type DashTab } from '../components/DashboardShell';
import { ProductFormModal, type ProductFormValues } from '../components/ProductFormModal';
import { StoreSettingsEditor } from '../components/StoreSettingsEditor';
import { OrderPipeline, getOrderTone } from '../components/OrderPipeline';
import { OrderMessagesPanel } from '../components/OrderMessagesPanel';
import {
  ConfirmDialog,
  EmptyState,
  Modal,
  SafeImage,
  StatCell,
  StatusText,
  btnDangerCls,
  btnPrimaryCls,
  btnSecondaryCls,
  useToast,
} from '../components/ui';

const TABS: DashTab[] = [
  { id: 'overview', label: 'الرئيسية' },
  { id: 'products', label: 'منتجاتي' },
  { id: 'orders', label: 'الطلبات' },
  { id: 'store', label: 'المتجر' },
];

export function PrivateStoreDashboard() {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const [tab, setTab] = useState('overview');

  const [products, setProducts] = useState<StoreProduct[]>([]);
  const [orders, setOrders] = useState<MerchantOrder[]>([]);
  const [waOrders, setWaOrders] = useState<WaOrder[]>([]);
  const [msgCounts, setMsgCounts] = useState<Record<string, number>>({});

  const [prodFilter, setProdFilter] = useState<'all' | 'active' | 'hidden' | 'out'>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<StoreProduct | null>(null);
  const [deleteProdTarget, setDeleteProdTarget] = useState<StoreProduct | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ order: MerchantOrder; status: 'cancelled' | 'returned' } | null>(null);
  const [chatOrder, setChatOrder] = useState<MerchantOrder | null>(null);

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      onSnapshot(
        query(collection(db, 'storeProducts'), where('sellerId', '==', user.uid), limit(200)),
        (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreProduct, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'storeProducts'),
      ),
      onSnapshot(
        query(
          collection(db, 'merchantOrders'),
          where('merchantId', '==', user.uid),
          where('held', '==', false),
          limit(200),
        ),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MerchantOrder, 'id'>) }));
          list.sort((a, b) => String(b.placedAt || '').localeCompare(String(a.placedAt || '')));
          setOrders(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'merchantOrders'),
      ),
      onSnapshot(
        query(collection(db, 'waOrders'), where('sellerId', '==', user.uid), limit(30)),
        (snap) => setWaOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WaOrder, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'waOrders'),
      ),
      onSnapshot(
        query(collection(db, 'orderMessages'), where('marketerId', '==', user.uid), limit(300)),
        (snap) => {
          const counts: Record<string, number> = {};
          snap.docs.forEach((d) => {
            const msg = d.data() as OrderMessage;
            if (msg.orderNo) counts[msg.orderNo] = (counts[msg.orderNo] || 0) + 1;
          });
          setMsgCounts(counts);
        },
        () => {},
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const subDaysLeft = getSubscriptionDaysLeft(profile?.subUntil);
  const subActive = isSubscriptionActive(profile?.subUntil);

  const stats = useMemo(() => {
    const visibleProducts = products.filter((p) => p.status === 'active').length;
    const visits = profile?.visits || 0;
    const clicks = profile?.clicks || 0;
    const nonCancelled = orders.filter((o) => o.status !== 'cancelled').length;
    const deliveredSales = orders.filter((o) => o.status === 'delivered').reduce((s, o) => s + Number(o.merchantAmount || 0), 0);
    const conversion = visits > 0 ? (orders.length / visits) * 100 : 0;
    return { visibleProducts, visits, clicks, nonCancelled, deliveredSales, conversion };
  }, [products, orders, profile]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (prodFilter === 'active') return p.status === 'active';
      if (prodFilter === 'hidden') return p.status === 'hidden';
      if (prodFilter === 'out') return p.stock <= 0;
      return true;
    });
  }, [products, prodFilter]);

  const handleCreateProduct = async (values: ProductFormValues) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'storeProducts'), {
        sellerId: user.uid,
        name: values.name,
        category: values.category,
        description: values.description,
        price: values.price,
        salePrice: calculatePrivateSalePrice(values.price),
        stock: values.stock,
        sold: 0,
        sizes: values.sizes,
        colors: values.colors,
        images: values.images,
        gallery: values.gallery,
        videos: values.videos,
        status: values.status || 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('تمت إضافة المنتج لمتجرك');
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'storeProducts');
    }
  };

  const handleUpdateProduct = async (values: ProductFormValues) => {
    if (!editTarget) return;
    try {
      await updateDoc(doc(db, 'storeProducts', editTarget.id), {
        name: values.name,
        category: values.category,
        description: values.description,
        price: values.price,
        salePrice: calculatePrivateSalePrice(values.price),
        stock: values.stock,
        sizes: values.sizes,
        colors: values.colors,
        images: values.images,
        gallery: values.gallery,
        videos: values.videos,
        status: values.status || editTarget.status,
        updatedAt: serverTimestamp(),
      });
      notify('تم تحديث المنتج');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `storeProducts/${editTarget.id}`);
    }
  };

  const handleOrderTransition = async (order: MerchantOrder, nextStatus: OrderStatus) => {
    const nowIso = new Date().toISOString();
    const nextHistory = [...(order.history || []), { status: nextStatus, at: nowIso }];
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'merchantOrders', order.orderNo), { status: nextStatus, history: nextHistory, updatedAt: serverTimestamp() });
      batch.update(doc(db, 'tracking', order.orderNo), { status: nextStatus, history: nextHistory, updatedAt: serverTimestamp() });
      if (nextStatus === 'cancelled') {
        batch.update(doc(db, 'storeProducts', order.productId), {
          stock: increment(order.qty),
          sold: increment(-order.qty),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      // Best-effort update on full orders doc if allowed
      void updateDoc(doc(db, 'orders', order.orderNo), { status: nextStatus, history: nextHistory, updatedAt: serverTimestamp() }).catch(() => {});
      notify(`تم تغيير الحالة إلى ${ORDER_STATUS_LABELS[nextStatus]}`);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `merchantOrders/${order.orderNo}`);
    }
  };

  if (!profile) return null;

  return (
    <DashboardShell title="لوحة المتجر الخاص" tabs={TABS} activeTab={tab} onTabChange={setTab} showStoreLink>
      {tab === 'overview' ? (
        <div className="space-y-6">
          {!subActive || (subDaysLeft !== null && subDaysLeft <= 7) ? (
            <div className={`p-4 rounded-2xl border flex items-center gap-3 text-sm font-medium ${!subActive ? 'bg-[#fef2f2] border-[#fecaca] text-[#991b1b]' : 'bg-[#fffbeb] border-[#fde68a] text-[#92400e]'}`}>
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>
                {!subActive
                  ? 'انتهى اشتراك متجرك الخاص. تواصل مع الإدارة للتجديد.'
                  : `يتبقى ${subDaysLeft} أيام على انتهاء اشتراك متجرك (${formatDateAr(profile.subUntil)}).`}
              </span>
            </div>
          ) : null}

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <StatCell label="المنتجات الظاهرة" value={formatNumber(stats.visibleProducts)} />
            <StatCell label="الزيارات" value={formatNumber(stats.visits)} />
            <StatCell label="مشاهدات المنتجات" value={formatNumber(stats.clicks)} />
            <StatCell label="معدل التحويل" value={`${stats.conversion.toFixed(1)}%`} />
            <StatCell label="الطلبات غير الملغية" value={formatNumber(stats.nonCancelled)} />
            <StatCell label="المبيعات المسلّمة" value={formatEGP(stats.deliveredSales)} />
          </div>

          <div className="space-y-3">
            <h3 className="text-base font-bold text-[#111c1a]">آخر 6 طلبات</h3>
            {orders.length === 0 ? (
              <EmptyState title="لا توجد طلبات حتى الآن" />
            ) : (
              <div className="bg-white border border-[#e4ded0] rounded-2xl overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="border-b border-[#e4ded0] bg-[#fbfaf6] text-[#4b5d59]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">رقم الطلب</th>
                      <th className="py-3 px-4 font-semibold">العميل</th>
                      <th className="py-3 px-4 font-semibold">المنتج</th>
                      <th className="py-3 px-4 font-semibold">الإجمالي</th>
                      <th className="py-3 px-4 font-semibold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efeae0]">
                    {orders.slice(0, 6).map((o) => (
                      <tr key={o.orderNo}>
                        <td className="py-3 px-4 font-mono-num text-xs font-semibold">{o.orderNo}</td>
                        <td className="py-3 px-4">{o.customerName} · {o.governorate}</td>
                        <td className="py-3 px-4 max-w-xs truncate">{o.productName} × {o.qty}</td>
                        <td className="py-3 px-4 font-semibold tabular-nums">{formatEGP(o.total)}</td>
                        <td className="py-3 px-4"><StatusText label={ORDER_STATUS_LABELS[o.status]} tone={getOrderTone(o.status)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'products' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#ebe6da] rounded-xl">
              {([['all', 'الكل'], ['active', 'ظاهر'], ['hidden', 'مخفي'], ['out', 'نفد المخزون']] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setProdFilter(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${prodFilter === k ? 'bg-white text-[#111c1a] shadow-sm' : 'text-[#4b5d59]'}`}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setAddOpen(true)} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              <span>إضافة منتج</span>
            </button>
          </div>
          {filteredProducts.length === 0 ? (
            <EmptyState title="لا توجد منتجات" action={<button type="button" onClick={() => setAddOpen(true)} className={btnPrimaryCls}>إضافة منتج</button>} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProducts.map((p) => (
                <div key={p.id} className="bg-white border border-[#e4ded0] rounded-2xl overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] bg-[#efeae0]">
                    <SafeImage src={p.images?.[0]} alt={p.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#6e7f7b]">{p.category}</span>
                        <StatusText label={p.stock <= 0 ? 'نفد المخزون' : p.status === 'active' ? 'ظاهر' : 'مخفي'} tone={p.stock <= 0 ? 'danger' : p.status === 'active' ? 'success' : 'neutral'} />
                      </div>
                      <h3 className="font-bold text-[#111c1a] truncate">{p.name}</h3>
                      <p className="text-sm font-bold text-[#0d6e64] tabular-nums">{formatEGP(p.salePrice)} · <span className="text-xs font-normal text-[#4b5d59]">المخزون: {p.stock}</span></p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setEditTarget(p)} className={`${btnSecondaryCls} flex-1 py-1.5 text-xs`}>تعديل</button>
                      <button type="button" onClick={() => void updateDoc(doc(db, 'storeProducts', p.id), { status: p.status === 'active' ? 'hidden' : 'active', updatedAt: serverTimestamp() })} className={`${btnSecondaryCls} flex-1 py-1.5 text-xs`}>
                        {p.status === 'active' ? 'إخفاء' : 'إظهار'}
                      </button>
                      <button type="button" onClick={() => setDeleteProdTarget(p)} className={`${btnDangerCls} py-1.5 px-3 text-xs`}>حذف</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'orders' ? (
        <div className="space-y-8">
          <section className="space-y-4">
            <h2 className="text-xl font-bold text-[#111c1a]">الطلبات ({orders.length})</h2>
            {orders.length === 0 ? (
              <EmptyState title="لا توجد طلبات حتى الآن" />
            ) : (
              <div className="space-y-4">
                {orders.map((o) => (
                  <div key={o.orderNo} className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <span className="font-mono-num text-xs font-bold text-[#0d6e64]">{o.orderNo}</span>
                        <h3 className="font-bold text-[#111c1a]">{o.productName} × {o.qty}</h3>
                        <p className="text-xs text-[#4b5d59]">
                          {o.customerName} {o.customerPhone ? `· ${o.customerPhone}` : ''} · {o.governorate} {o.address ? `— ${o.address}` : ''}
                        </p>
                        <p className="text-sm font-bold text-[#111c1a] tabular-nums">{formatEGP(o.total)}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setChatOrder(o)}
                          className={`${(msgCounts[o.orderNo] || 0) > 0 ? btnPrimaryCls : btnSecondaryCls} py-1.5 px-3 text-xs`}
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>رسائل الإدارة ({msgCounts[o.orderNo] || 0})</span>
                        </button>
                        {ORDER_FLOW[o.status].next ? (
                          <button type="button" onClick={() => void handleOrderTransition(o, ORDER_FLOW[o.status].next!)} className={`${btnPrimaryCls} py-1.5 px-3 text-xs`}>
                            {ORDER_STATUS_LABELS[ORDER_FLOW[o.status].next!]}
                          </button>
                        ) : null}
                        {ORDER_FLOW[o.status].alt ? (
                          <button type="button" onClick={() => setConfirmAction({ order: o, status: ORDER_FLOW[o.status].alt as 'cancelled' | 'returned' })} className={`${btnDangerCls} py-1.5 px-3 text-xs`}>
                            {ORDER_STATUS_LABELS[ORDER_FLOW[o.status].alt!]}
                          </button>
                        ) : null}
                      </div>
                    </div>
                    <OrderPipeline status={o.status} history={o.history} />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 border-t border-[#e4ded0] pt-6">
            <h2 className="text-lg font-bold text-[#111c1a]">طلبات واتساب (آخر 30)</h2>
            {waOrders.length === 0 ? (
              <p className="text-sm text-[#6e7f7b]">لا توجد طلبات عبر نموذج واتساب.</p>
            ) : (
              <div className="bg-white border border-[#e4ded0] rounded-2xl divide-y divide-[#efeae0]">
                {waOrders.map((wo) => {
                  const summary = `طلب واتساب:\n${wo.productName} × ${wo.qty}\nالعميل: ${wo.customerName}\nالهاتف: ${wo.customerPhone}\nالمحافظة: ${wo.governorate} - ${wo.address}`;
                  return (
                    <div key={wo.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <div>
                        <p className="font-bold">{wo.productName} × {wo.qty}</p>
                        <p className="text-xs text-[#4b5d59]">{wo.customerName} · <span className="font-mono-num">{wo.customerPhone}</span> · {wo.governorate}</p>
                      </div>
                      <div className="flex gap-2">
                        <a href={buildWhatsappUrl(wo.customerPhoneIntl || wo.customerPhone, `مرحباً ${wo.customerName}، بخصوص طلبك لمنتج ${wo.productName}:`)} target="_blank" rel="noopener noreferrer" className={`${btnPrimaryCls} py-1.5 px-3 text-xs`}>
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>رد واتساب</span>
                        </a>
                        <button type="button" onClick={async () => { await copyToClipboard(summary); notify('تم النسخ'); }} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'store' ? <StoreSettingsEditor profile={profile} /> : null}

      <ProductFormModal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة منتج مباشر" mode="private" onSubmit={handleCreateProduct} />
      {editTarget ? (
        <ProductFormModal open={Boolean(editTarget)} onClose={() => setEditTarget(null)} title={`تعديل: ${editTarget.name}`} mode="private" initial={editTarget} onSubmit={handleUpdateProduct} />
      ) : null}
      <ConfirmDialog
        open={Boolean(deleteProdTarget)}
        title="حذف المنتج"
        message={`هل تريد حذف "${deleteProdTarget?.name || ''}"؟`}
        confirmLabel="حذف"
        danger
        onCancel={() => setDeleteProdTarget(null)}
        onConfirm={async () => {
          if (!deleteProdTarget) return;
          await deleteDoc(doc(db, 'storeProducts', deleteProdTarget.id));
          setDeleteProdTarget(null);
          notify('تم الحذف');
        }}
      />
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.status === 'cancelled' ? 'تأكيد الإلغاء' : 'تأكيد المرتجع'}
        message={confirmAction?.status === 'cancelled' ? 'سيتم إلغاء الطلب وإرجاع الكمية للمخزون.' : 'هل تريد تسجيل الطلب كمرتجع؟'}
        confirmLabel="تأكيد"
        danger
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction) void handleOrderTransition(confirmAction.order, confirmAction.status);
          setConfirmAction(null);
        }}
      />
      <Modal
        open={Boolean(chatOrder)}
        onClose={() => setChatOrder(null)}
        title={`الطلب ${chatOrder?.orderNo || ''} — رسائل الإدارة`}
        maxWidth="max-w-lg"
      >
        {chatOrder && user ? (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-[#fbfaf6] border border-[#efeae0] text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#111c1a]">
                  {chatOrder.productName} × {chatOrder.qty}
                </span>
                <StatusText label={ORDER_STATUS_LABELS[chatOrder.status]} tone={getOrderTone(chatOrder.status)} />
              </div>
              <p className="text-[#4b5d59]">
                {chatOrder.customerName} · {chatOrder.governorate}
              </p>
            </div>
            <OrderMessagesPanel
              orderNo={chatOrder.orderNo}
              marketerId={user.uid}
              senderRole="marketer"
              senderName={profile?.storeName || profile?.name || 'المتجر'}
            />
          </div>
        ) : null}
      </Modal>
    </DashboardShell>
  );
}
