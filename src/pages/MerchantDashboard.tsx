import { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { Copy, FileDown, Plus } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { ORDER_STATUS_LABELS, PRODUCT_STATUS_LABELS, formatDateAr, formatEGP, formatNumber } from '../lib/constants';
import { calculateSalePrice, copyToClipboard, exportOrderPdf, formatOrderCopyText } from '../lib/utils';
import type { CatalogProduct, MerchantOrder, ProductRequest, Withdrawal } from '../types';
import { DashboardShell, type DashTab } from '../components/DashboardShell';
import { ProductFormModal, type ProductFormValues } from '../components/ProductFormModal';
import { OrderPipeline, getOrderTone } from '../components/OrderPipeline';
import { WalletView } from '../components/WalletView';
import {
  ConfirmDialog,
  EmptyState,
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
  { id: 'wallet', label: 'الأرباح' },
];

export function MerchantDashboard() {
  const { user, profile, settings } = useAuth();
  const { notify } = useToast();
  const [tab, setTab] = useState('overview');

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [orders, setOrders] = useState<MerchantOrder[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);

  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<CatalogProduct | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CatalogProduct | null>(null);

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      onSnapshot(
        query(collection(db, 'products'), where('merchantId', '==', user.uid), limit(200)),
        (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CatalogProduct, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'products'),
      ),
      onSnapshot(
        query(collection(db, 'productRequests'), where('merchantId', '==', user.uid), limit(50)),
        (snap) => setRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductRequest, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'productRequests'),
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
        query(collection(db, 'withdrawals'), where('userId', '==', user.uid), limit(100)),
        (snap) => setWithdrawals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'withdrawals'),
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const stats = useMemo(() => {
    const published = products.filter((p) => p.status === 'approved').length;
    const pending = products.filter((p) => p.status === 'pending').length;
    const nonCancelled = orders.filter((o) => o.status !== 'cancelled').length;
    const deliveredOrders = orders.filter((o) => o.status === 'delivered');
    const deliveredSales = deliveredOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const netProfit = deliveredOrders.reduce((s, o) => s + Number(o.merchantAmount || 0), 0);
    return { published, pending, nonCancelled, deliveredSales, netProfit };
  }, [products, orders]);

  const handleAddProduct = async (values: ProductFormValues) => {
    if (!user || !profile) return;
    const salePrice = calculateSalePrice(values.price, values.commission, settings.feePercent);
    try {
      await addDoc(collection(db, 'products'), {
        merchantId: user.uid,
        merchantName: profile.storeName,
        name: values.name,
        category: values.category,
        description: values.description,
        price: values.price,
        commission: values.commission,
        salePrice,
        stock: values.stock,
        sold: 0,
        sizes: values.sizes,
        colors: values.colors,
        images: values.images,
        gallery: values.gallery,
        videos: values.videos,
        status: 'pending',
        blockedMarketers: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('تم إرسال المنتج بانتظار موافقة الإدارة');
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'products');
    }
  };

  const handleEditRequest = async (values: ProductFormValues) => {
    if (!user || !editTarget) return;
    const changes: Record<string, unknown> = {};
    const prev: Record<string, unknown> = {};
    const compare = (key: keyof CatalogProduct, nextVal: unknown) => {
      if (JSON.stringify(editTarget[key]) !== JSON.stringify(nextVal)) {
        changes[key] = nextVal;
        prev[key] = editTarget[key];
      }
    };
    compare('name', values.name);
    compare('category', values.category);
    compare('description', values.description);
    compare('price', values.price);
    compare('commission', values.commission);
    compare('stock', values.stock);
    compare('sizes', values.sizes);
    compare('colors', values.colors);
    compare('images', values.images);
    compare('gallery', values.gallery);
    compare('videos', values.videos);

    if (Object.keys(changes).length === 0) {
      notify('لم يتم تغيير أي حقل', 'info');
      return;
    }

    try {
      await addDoc(collection(db, 'productRequests'), {
        type: 'edit',
        productId: editTarget.id,
        productName: editTarget.name,
        merchantId: user.uid,
        changes,
        previousValues: prev,
        status: 'pending',
        history: [{ status: 'pending', at: new Date().toISOString() }],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('تم إرسال طلب التعديل للإدارة');
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, 'productRequests');
    }
  };

  return (
    <DashboardShell title="لوحة التاجر" tabs={TABS} activeTab={tab} onTabChange={setTab}>
      {tab === 'overview' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCell label="منشورة" value={formatNumber(stats.published)} />
            <StatCell label="بانتظار الموافقة" value={formatNumber(stats.pending)} />
            <StatCell label="طلبات غير ملغية" value={formatNumber(stats.nonCancelled)} />
            <StatCell label="المبيعات المسلّمة" value={formatEGP(stats.deliveredSales)} />
            <StatCell label="صافي الأرباح" value={formatEGP(stats.netProfit)} />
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
                      <th className="py-3 px-4 font-semibold">ربحك</th>
                      <th className="py-3 px-4 font-semibold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efeae0]">
                    {orders.slice(0, 6).map((o) => (
                      <tr key={o.orderNo}>
                        <td className="py-3 px-4 font-mono-num text-xs font-semibold">{o.orderNo}</td>
                        <td className="py-3 px-4">{o.customerName} · {o.governorate}</td>
                        <td className="py-3 px-4 max-w-xs truncate">{o.productName} × {o.qty}</td>
                        <td className="py-3 px-4 font-semibold text-[#0d6e64] tabular-nums">{formatEGP(o.merchantAmount)}</td>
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
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#111c1a]">منتجاتي</h2>
              <p className="text-xs text-[#6e7f7b]">المنتج الجديد والتعديلات والحذف تمر بموافقة الإدارة.</p>
            </div>
            <button type="button" onClick={() => setAddOpen(true)} className={btnPrimaryCls}>
              <Plus className="w-4 h-4" />
              <span>إضافة منتج</span>
            </button>
          </div>

          {products.length === 0 ? (
            <EmptyState title="لا توجد منتجات بعد" action={<button type="button" onClick={() => setAddOpen(true)} className={btnPrimaryCls}>إضافة منتج</button>} />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map((prod) => (
                <div key={prod.id} className="bg-white border border-[#e4ded0] rounded-2xl overflow-hidden flex flex-col">
                  <div className="aspect-[4/3] bg-[#efeae0]">
                    <SafeImage src={prod.images?.[0]} alt={prod.name} className="w-full h-full object-cover" />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#6e7f7b]">{prod.category}</span>
                        <StatusText label={PRODUCT_STATUS_LABELS[prod.status]} tone={prod.status === 'approved' ? 'success' : prod.status === 'pending' ? 'warning' : 'danger'} />
                      </div>
                      <h3 className="font-bold text-[#111c1a] truncate">{prod.name}</h3>
                      <p className="text-xs text-[#4b5d59] tabular-nums">سعرك: {formatEGP(prod.price)} · العمولة: {formatEGP(prod.commission)} · المخزون: {prod.stock}</p>
                      <p className="text-sm font-bold text-[#0d6e64] tabular-nums">سعر المنصة: {formatEGP(prod.salePrice)}</p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setEditTarget(prod)} className={`${btnSecondaryCls} flex-1 py-1.5 text-xs`}>طلب تعديل</button>
                      <button type="button" onClick={() => setDeleteTarget(prod)} className={`${btnDangerCls} flex-1 py-1.5 text-xs`}>طلب حذف</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-3 pt-4 border-t border-[#e4ded0]">
            <h3 className="text-base font-bold text-[#111c1a]">آخر 10 نتائج للطلبات</h3>
            {requests.length === 0 ? (
              <p className="text-sm text-[#6e7f7b]">لا توجد طلبات تعديل أو حذف.</p>
            ) : (
              <div className="bg-white border border-[#e4ded0] rounded-2xl divide-y divide-[#efeae0]">
                {requests.slice(0, 10).map((r) => (
                  <div key={r.id} className="py-3 px-4 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <span className="font-semibold">{r.productName}</span>
                      <span className="text-xs text-[#6e7f7b] mr-2">· {r.type === 'edit' ? 'تعديل' : 'حذف'} · {formatDateAr(r.createdAt)}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <StatusText label={r.status === 'approved' ? 'تمت الموافقة' : r.status === 'rejected' ? 'مرفوض' : 'بانتظار الموافقة'} tone={r.status === 'approved' ? 'success' : r.status === 'pending' ? 'warning' : 'danger'} />
                      {r.status === 'pending' ? (
                        <button type="button" onClick={() => void deleteDoc(doc(db, 'productRequests', r.id))} className="text-xs font-medium text-[#b91c1c] hover:underline">
                          إلغاء الطلب
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tab === 'orders' ? (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-[#111c1a]">طلبات منتجاتي</h2>
          <p className="text-xs text-[#6e7f7b]">يظهر اسم العميل والمحافظة فقط دون الهاتف أو العنوان التفصيلي.</p>
          {orders.length === 0 ? (
            <EmptyState title="لا توجد طلبات حتى الآن" />
          ) : (
            <div className="space-y-4">
              {orders.map((o) => (
                <div key={o.orderNo} className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono-num text-xs font-bold text-[#0d6e64]">{o.orderNo}</span>
                      <h3 className="font-bold text-[#111c1a]">{o.productName} × {o.qty}</h3>
                      <p className="text-xs text-[#6e7f7b]">{o.customerName} · {o.governorate} · ربحي: <strong className="text-[#111c1a] tabular-nums">{formatEGP(o.merchantAmount)}</strong></p>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={async () => { await copyToClipboard(formatOrderCopyText(o, false)); notify('تم النسخ'); }} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ</span>
                      </button>
                      <button type="button" onClick={() => void exportOrderPdf(o, false)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
                        <FileDown className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </div>
                  <OrderPipeline status={o.status} history={o.history} />
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'wallet' ? <WalletView role="merchant" commissions={[]} merchantOrders={orders} withdrawals={withdrawals} /> : null}

      <ProductFormModal open={addOpen} onClose={() => setAddOpen(false)} title="إضافة منتج جديد" mode="merchant" feePercent={settings.feePercent} onSubmit={handleAddProduct} />

      {editTarget ? (
        <ProductFormModal
          open={Boolean(editTarget)}
          onClose={() => setEditTarget(null)}
          title={`طلب تعديل: ${editTarget.name}`}
          mode="merchant"
          feePercent={settings.feePercent}
          initial={{
            name: editTarget.name,
            category: editTarget.category,
            description: editTarget.description,
            price: editTarget.price,
            commission: editTarget.commission,
            stock: editTarget.stock,
            sizes: editTarget.sizes,
            colors: editTarget.colors,
            images: editTarget.images,
            gallery: editTarget.gallery,
            videos: editTarget.videos,
          }}
          onSubmit={handleEditRequest}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="إرسال طلب حذف المنتج"
        message={`سيتم إرسال طلب لحذف "${deleteTarget?.name || ''}" ويبقى ظاهراً حتى توافق الإدارة.`}
        confirmLabel="إرسال الطلب"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!user || !deleteTarget) return;
          await addDoc(collection(db, 'productRequests'), {
            type: 'delete',
            productId: deleteTarget.id,
            productName: deleteTarget.name,
            merchantId: user.uid,
            changes: {},
            status: 'pending',
            history: [{ status: 'pending', at: new Date().toISOString() }],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setDeleteTarget(null);
          notify('تم إرسال طلب الحذف');
        }}
      />
    </DashboardShell>
  );
}
