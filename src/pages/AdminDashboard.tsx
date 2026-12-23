import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  increment,
} from 'firebase/firestore';
import {
  Copy,
  FileDown,
  MessageCircle,
  Search,
  ExternalLink,
  Trash2,
  Plus,
  Ban,
  CheckCircle2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  COMMISSION_STATUS_LABELS,
  GOVERNORATES,
  ORDER_FLOW,
  ORDER_STATUS_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  WITHDRAWAL_METHOD_LABELS,
  WITHDRAWAL_STATUS_LABELS,
  formatDateAr,
  formatEGP,
  formatNumber,
} from '../lib/constants';
import {
  addDaysToSubscription,
  buildWhatsappUrl,
  calculateSalePrice,
  copyToClipboard,
  exportOrderPdf,
  formatOrderCopyText,
  getPartnerSignupUrl,
  getStoreUrl,
  getYesterdayIso,
} from '../lib/utils';
import type {
  AccountStatus,
  CatalogProduct,
  Commission,
  CommissionStatus,
  Coupon,
  Order,
  OrderMessage,
  OrderStatus,
  PartnerContact,
  ProductRequest,
  Profile,
  ShippingFee,
  StoreProduct,
  UserRole,
  Withdrawal,
  WithdrawalStatus,
} from '../types';
import { DashboardShell, type DashTab } from '../components/DashboardShell';
import { SalesChart } from '../components/SalesChart';
import { OrderPipeline, getOrderTone } from '../components/OrderPipeline';
import { OrderMessagesPanel } from '../components/OrderMessagesPanel';
import { StoreSettingsEditor } from '../components/StoreSettingsEditor';
import { AdminAccountsTab } from '../components/AdminAccountsTab';
import { AdminProductsTab } from '../components/AdminProductsTab';
import { AdminSiteSettingsTab } from '../components/AdminSiteSettingsTab';
import {
  ConfirmDialog,
  EmptyState,
  Field,
  Modal,
  StatCell,
  StatusText,
  btnDangerCls,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  useToast,
} from '../components/ui';

const ADMIN_TABS: DashTab[] = [
  { id: 'overview', label: 'لوحة التحكم' },
  { id: 'approvals', label: 'الموافقات' },
  { id: 'accounts', label: 'الحسابات' },
  { id: 'products', label: 'المنتجات' },
  { id: 'orders', label: 'الطلبات' },
  { id: 'stores', label: 'المتاجر' },
  { id: 'finance', label: 'المالية' },
  { id: 'site', label: 'الموقع' },
];

export function AdminDashboard() {
  const { user, settings } = useAuth();
  const { notify } = useToast();
  const [tab, setTab] = useState('overview');

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [contacts, setContacts] = useState<Map<string, PartnerContact>>(new Map());
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [requests, setRequests] = useState<ProductRequest[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [shippingFees, setShippingFees] = useState<ShippingFee[]>([]);
  const [msgCounts, setMsgCounts] = useState<Record<string, number>>({});

  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<{ order: Order; status: 'cancelled' | 'returned' } | null>(null);

  const [storeRoleFilter, setStoreRoleFilter] = useState('all');
  const [storeSearch, setStoreSearch] = useState('');
  const [editingProfile, setEditingProfile] = useState<Profile | null>(null);
  const [merchantProductsModal, setMerchantProductsModal] = useState<Profile | null>(null);
  const [blockingProduct, setBlockingProduct] = useState<CatalogProduct | null>(null);
  const [privateProductsModal, setPrivateProductsModal] = useState<Profile | null>(null);
  const [privateProducts, setPrivateProducts] = useState<StoreProduct[]>([]);
  const [subModalProfile, setSubModalProfile] = useState<Profile | null>(null);
  const [subManualDate, setSubManualDate] = useState('');
  const [deleteProfileTarget, setDeleteProfileTarget] = useState<Profile | null>(null);

  // Finance
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState('');
  const [uniformFeeInput, setUniformFeeInput] = useState('');
  const [defaultShipInput, setDefaultShipInput] = useState(String(settings.defaultShipFee));
  const [feePercentInput, setFeePercentInput] = useState(String(settings.feePercent));
  const [minWithdrawInput, setMinWithdrawInput] = useState(String(settings.minWithdraw));
  const [govFeeDraft, setGovFeeDraft] = useState<Record<number, string>>({});

  useEffect(() => {
    setFeePercentInput(String(settings.feePercent));
    setMinWithdrawInput(String(settings.minWithdraw));
    setDefaultShipInput(String(settings.defaultShipFee));
  }, [settings]);

  useEffect(() => {
    const unsubs = [
      onSnapshot(
        query(collection(db, 'profiles'), limit(250)),
        (snap) => setProfiles(snap.docs.map((d) => ({ ...(d.data() as Profile), uid: (d.data() as Profile).uid || d.id }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'profiles'),
      ),
      onSnapshot(
        query(collection(db, 'partnerContacts'), limit(250)),
        (snap) => {
          const map = new Map<string, PartnerContact>();
          snap.docs.forEach((d) => map.set(d.id, d.data() as PartnerContact));
          setContacts(map);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'partnerContacts'),
      ),
      onSnapshot(
        query(collection(db, 'products'), limit(300)),
        (snap) => setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CatalogProduct, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'products'),
      ),
      onSnapshot(
        query(collection(db, 'productRequests'), limit(200)),
        (snap) => setRequests(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProductRequest, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'productRequests'),
      ),
      onSnapshot(
        query(collection(db, 'orders'), limit(300)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
          list.sort((a, b) => String(b.placedAt || '').localeCompare(String(a.placedAt || '')));
          setOrders(list);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'orders'),
      ),
      onSnapshot(
        query(collection(db, 'commissions'), limit(300)),
        (snap) => setCommissions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Commission, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'commissions'),
      ),
      onSnapshot(
        query(collection(db, 'withdrawals'), limit(200)),
        (snap) => setWithdrawals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'withdrawals'),
      ),
      onSnapshot(
        query(collection(db, 'coupons'), limit(100)),
        (snap) => setCoupons(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'coupons'),
      ),
      onSnapshot(
        query(collection(db, 'shippingFees'), limit(50)),
        (snap) => {
          const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShippingFee, 'id'>) }));
          setShippingFees(list);
          const draft: Record<number, string> = {};
          list.forEach((f) => {
            const idx = GOVERNORATES.indexOf(f.governorate);
            if (idx >= 0) draft[idx] = String(f.price);
          });
          setGovFeeDraft(draft);
        },
        () => {},
      ),
      onSnapshot(
        query(collection(db, 'orderMessages'), limit(500)),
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
  }, []);

  const kpis = useMemo(() => {
    const nonCancelledOrders = orders.filter((o) => o.status !== 'cancelled');
    const totalSales = nonCancelledOrders.reduce((s, o) => s + Number(o.total || 0), 0);
    const platformProfit = orders
      .filter((o) => o.status === 'delivered')
      .reduce((s, o) => s + Number(o.platformFee || 0), 0);
    const totalCommissions = commissions
      .filter((c) => c.status !== 'cancelled')
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    const activeMerchants = profiles.filter((p) => p.role === 'merchant' && p.status === 'approved').length;
    const activeMarketers = profiles.filter((p) => p.role === 'marketer' && p.status === 'approved').length;
    const activeShipping = profiles.filter((p) => p.role === 'shipping' && p.status === 'approved').length;
    const pendingAccounts = profiles.filter((p) => p.status === 'pending').length;
    return { totalSales, ordersCount: orders.length, platformProfit, totalCommissions, activeMerchants, activeMarketers, activeShipping, pendingAccounts };
  }, [orders, commissions, profiles]);

  const pendingProfiles = useMemo(() => profiles.filter((p) => p.status === 'pending'), [profiles]);
  const pendingProducts = useMemo(() => products.filter((p) => p.status === 'pending'), [products]);
  const pendingRequests = useMemo(() => requests.filter((r) => r.status === 'pending'), [requests]);
  const approvedMarketers = useMemo(() => profiles.filter((p) => p.role === 'marketer' && p.status === 'approved'), [profiles]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.orderNo.toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q) ||
        (o.customerPhone || '').toLowerCase().includes(q)
      );
    });
  }, [orders, orderSearch, orderStatusFilter]);

  const filteredStores = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    return profiles
      .filter((p) => p.role !== 'admin')
      .filter((p) => (storeRoleFilter === 'all' ? true : p.role === storeRoleFilter))
      .filter((p) => (!q ? true : p.name.toLowerCase().includes(q) || p.storeName.toLowerCase().includes(q)));
  }, [profiles, storeRoleFilter, storeSearch]);

  const handleProfileStatus = async (uid: string, status: AccountStatus) => {
    try {
      await updateDoc(doc(db, 'profiles', uid), { status, updatedAt: serverTimestamp() });
      notify('تم تحديث حالة الحساب');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `profiles/${uid}`);
    }
  };

  const handleProfileRole = async (uid: string, role: UserRole) => {
    try {
      await updateDoc(doc(db, 'profiles', uid), { role, updatedAt: serverTimestamp() });
      await updateDoc(doc(db, 'partnerContacts', uid), { role, updatedAt: serverTimestamp() }).catch(() => {});
      notify('تم تغيير دور الحساب');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `profiles/${uid}`);
    }
  };

  const handleProductApproval = async (prod: CatalogProduct, approve: boolean) => {
    try {
      if (approve) {
        const salePrice = calculateSalePrice(prod.price, prod.commission, settings.feePercent);
        await updateDoc(doc(db, 'products', prod.id), {
          status: 'approved',
          salePrice,
          updatedAt: serverTimestamp(),
        });
        notify('تم اعتماد المنتج وإعادة حساب سعر البيع');
      } else {
        await updateDoc(doc(db, 'products', prod.id), {
          status: 'rejected',
          updatedAt: serverTimestamp(),
        });
        notify('تم رفض المنتج');
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `products/${prod.id}`);
    }
  };

  const handleProductRequestAction = async (req: ProductRequest, action: 'approve' | 'reject') => {
    try {
      await runTransaction(db, async (tx) => {
        const reqRef = doc(db, 'productRequests', req.id);
        const reqSnap = await tx.get(reqRef);
        if (!reqSnap.exists() || reqSnap.data().status !== 'pending') {
          throw new Error('تمت معالجة هذا الطلب مسبقاً');
        }
        const nowIso = new Date().toISOString();
        const nextHistory = [...(req.history || []), { status: action === 'approve' ? 'approved' : 'rejected', at: nowIso }];
        if (action === 'reject') {
          tx.update(reqRef, { status: 'rejected', history: nextHistory, updatedAt: serverTimestamp() });
          return;
        }
        const prodRef = doc(db, 'products', req.productId);
        if (req.type === 'delete') {
          tx.update(reqRef, { status: 'approved', history: nextHistory, updatedAt: serverTimestamp() });
          tx.delete(prodRef);
          return;
        }
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists()) {
          tx.update(reqRef, { status: 'rejected', history: nextHistory, updatedAt: serverTimestamp() });
          return;
        }
        const cur = prodSnap.data() as CatalogProduct;
        const mergedPrice = Number(req.changes.price ?? cur.price);
        const mergedComm = Number(req.changes.commission ?? cur.commission);
        const salePrice = calculateSalePrice(mergedPrice, mergedComm, settings.feePercent);
        tx.update(reqRef, { status: 'approved', history: nextHistory, updatedAt: serverTimestamp() });
        tx.update(prodRef, { ...req.changes, salePrice, updatedAt: serverTimestamp() });
      });
      notify(action === 'approve' ? 'تم تنفيذ الطلب وتحديث المنتج' : 'تم رفض الطلب');
    } catch (e) {
      if (e instanceof Error && e.message.includes('مسبقاً')) {
        notify(e.message, 'info');
        return;
      }
      handleFirestoreError(e, OperationType.UPDATE, `productRequests/${req.id}`);
    }
  };

  // §7ي atomic status update across orders, merchantOrders, tracking, commissions + stock restore on cancel
  const updateOrderStatus = async (order: Order, nextStatus: OrderStatus) => {
    const nowIso = new Date().toISOString();
    const nextHistory = [...(order.history || []), { status: nextStatus, at: nowIso }];
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'orders', order.orderNo), { status: nextStatus, history: nextHistory, updatedAt: serverTimestamp() });
      batch.update(doc(db, 'merchantOrders', order.orderNo), { status: nextStatus, history: nextHistory, updatedAt: serverTimestamp() });
      batch.update(doc(db, 'tracking', order.orderNo), { status: nextStatus, history: nextHistory, updatedAt: serverTimestamp() });

      const commTarget: CommissionStatus =
        nextStatus === 'delivered' ? 'earned' : nextStatus === 'cancelled' || nextStatus === 'returned' ? 'cancelled' : 'pending';
      if (commissions.some((c) => c.id === order.orderNo)) {
        batch.update(doc(db, 'commissions', order.orderNo), {
          status: commTarget,
          history: [{ status: commTarget, at: nowIso }],
          updatedAt: serverTimestamp(),
        });
      }

      if (nextStatus === 'cancelled') {
        const colName = order.productColl === 'storeProducts' ? 'storeProducts' : 'products';
        batch.update(doc(db, colName, order.productId), {
          stock: increment(order.qty),
          sold: increment(-order.qty),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      if (selectedOrder?.orderNo === order.orderNo) {
        setSelectedOrder({ ...order, status: nextStatus, history: nextHistory });
      }
      notify(`تم تغيير الحالة إلى: ${ORDER_STATUS_LABELS[nextStatus]}`);
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `orders/${order.orderNo}`);
    }
  };

  const handleToggleStoreMode = async (p: Profile) => {
    const nextMode = p.storeMode === 'private' ? 'affiliate' : 'private';
    try {
      await updateDoc(doc(db, 'profiles', p.uid), { storeMode: nextMode, updatedAt: serverTimestamp() });
      notify(nextMode === 'private' ? 'تم التحويل إلى متجر خاص' : 'تم التحويل إلى متجر أفلييت');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `profiles/${p.uid}`);
    }
  };

  const openPrivateProducts = async (p: Profile) => {
    setPrivateProductsModal(p);
    try {
      const snap = await getDocs(query(collection(db, 'storeProducts'), where('sellerId', '==', p.uid), limit(100)));
      setPrivateProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreProduct, 'id'>) })));
    } catch (e) {
      handleFirestoreError(e, OperationType.LIST, 'storeProducts');
    }
  };

  const handleToggleBlockedMarketer = async (prod: CatalogProduct, marketerUid: string) => {
    const current = prod.blockedMarketers || [];
    const next = current.includes(marketerUid) ? current.filter((id) => id !== marketerUid) : [...current, marketerUid];
    try {
      await updateDoc(doc(db, 'products', prod.id), { blockedMarketers: next, updatedAt: serverTimestamp() });
      setBlockingProduct({ ...prod, blockedMarketers: next });
      notify('تم تحديث المسوّقين المحجوبين');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `products/${prod.id}`);
    }
  };

  const saveSubscription = async (p: Profile, subUntil: string) => {
    try {
      await updateDoc(doc(db, 'profiles', p.uid), { subUntil, updatedAt: serverTimestamp() });
      const active = !subUntil || subUntil >= new Date().toISOString().slice(0, 10);
      if (active) {
        const heldSnap = await getDocs(
          query(collection(db, 'merchantOrders'), where('merchantId', '==', p.uid), where('held', '==', true), limit(200)),
        );
        const batch = writeBatch(db);
        heldSnap.docs.forEach((d) => batch.update(d.ref, { held: false, updatedAt: serverTimestamp() }));
        if (!heldSnap.empty) await batch.commit();
      }
      setSubModalProfile({ ...p, subUntil });
      setSubManualDate(subUntil);
      notify('تم حفظ الاشتراك وإظهار الطلبات المحجوبة تلقائياً');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `profiles/${p.uid}`);
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponCode.trim().toUpperCase().replace(/\s+/g, '');
    const value = Number(couponValue);
    if (!/^[A-Z0-9_-]{2,24}$/.test(code)) {
      notify('كود الكوبون بحروف كبيرة ومن غير مسافات', 'error');
      return;
    }
    if (coupons.some((c) => c.code === code)) {
      notify('الكود مكرر', 'error');
      return;
    }
    if (!Number.isFinite(value) || value <= 0 || (couponType === 'percent' && value > 90)) {
      notify(couponType === 'percent' ? 'النسبة من 1 إلى 90' : 'القيمة يجب أن تكون أكبر من صفر', 'error');
      return;
    }
    try {
      await setDoc(doc(db, 'coupons', code), {
        code,
        type: couponType,
        value,
        active: true,
        uses: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setCouponCode('');
      setCouponValue('');
      notify('تم إضافة الكوبون');
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, `coupons/${code}`);
    }
  };

  const applyUniformShipping = async () => {
    const val = Number(uniformFeeInput);
    if (!Number.isFinite(val) || val < 0) return;
    try {
      const batch = writeBatch(db);
      GOVERNORATES.forEach((gov, idx) => {
        batch.set(doc(db, 'shippingFees', `gov_${idx}`), {
          governorate: gov,
          price: val,
          key: `gov_${idx}`,
          updatedAt: serverTimestamp(),
        });
      });
      await batch.commit();
      notify(`تم تطبيق سعر موحّد (${formatEGP(val)}) على كل المحافظات الـ 27`);
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, 'shippingFees');
    }
  };

  const saveGovFee = async (idx: number, gov: string) => {
    const raw = (govFeeDraft[idx] ?? '').trim();
    const ref = doc(db, 'shippingFees', `gov_${idx}`);
    try {
      if (raw === '') {
        await deleteDoc(ref);
        notify(`تم مسح سعر ${gov} للعودة لسعر الشركات`);
      } else {
        const val = Math.max(0, Number(raw) || 0);
        await setDoc(ref, { governorate: gov, price: val, key: `gov_${idx}`, updatedAt: serverTimestamp() });
        notify(`تم حفظ سعر ${gov}`);
      }
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `shippingFees/gov_${idx}`);
    }
  };

  const handleSaveSettings = async () => {
    const feePercent = Number(feePercentInput);
    const minWithdraw = Number(minWithdrawInput);
    const defaultShipFee = Math.max(0, Number(defaultShipInput) || 0);
    if (feePercent < 0 || feePercent > 50) {
      notify('رسوم المنصة من 0 إلى 50%', 'error');
      return;
    }
    if (minWithdraw < 1) {
      notify('الحد الأدنى للسحب ≥ 1', 'error');
      return;
    }
    try {
      await setDoc(doc(db, 'settings', 'main'), { feePercent, minWithdraw, defaultShipFee, updatedAt: serverTimestamp() }, { merge: true });
      notify('تم حفظ إعدادات المنصة');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, 'settings/main');
    }
  };

  const commissionTotals = useMemo(() => {
    const map: Record<CommissionStatus, number> = { pending: 0, earned: 0, cancelled: 0 };
    commissions.forEach((c) => { map[c.status] = (map[c.status] || 0) + Number(c.amount || 0); });
    return map;
  }, [commissions]);

  const signupUrl = getPartnerSignupUrl();

  return (
    <DashboardShell title="لوحة الإدارة" tabs={ADMIN_TABS} activeTab={tab} onTabChange={setTab}>
      {tab === 'overview' ? (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-[#e4ded0] rounded-2xl p-5">
            <div>
              <h2 className="text-lg font-bold text-[#111c1a]">رابط تسجيل الشركاء</h2>
              <p className="text-xs text-[#4b5d59] mt-0.5 font-mono-num">{signupUrl}</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={async () => { await copyToClipboard(signupUrl); notify('تم نسخ الرابط'); }} className={btnSecondaryCls}>
                <Copy className="w-4 h-4" />
                <span>نسخ الرابط</span>
              </button>
              <a href={buildWhatsappUrl('', `انضم كشريك في ${settings.siteName || 'Affiliate Hub'}:\n${signupUrl}`)} target="_blank" rel="noopener noreferrer" className={btnPrimaryCls}>
                <MessageCircle className="w-4 h-4" />
                <span>مشاركة واتساب</span>
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCell label="إجمالي المبيعات" value={formatEGP(kpis.totalSales)} />
            <StatCell label="أرباح المنصة (المسلّمة)" value={formatEGP(kpis.platformProfit)} />
            <StatCell label="مجموع العمولات" value={formatEGP(kpis.totalCommissions)} />
            <StatCell label="كل الطلبات" value={formatNumber(kpis.ordersCount)} />
            <StatCell label="التجار المفعّلون" value={formatNumber(kpis.activeMerchants)} />
            <StatCell label="المسوّقون المفعّلون" value={formatNumber(kpis.activeMarketers)} />
            <StatCell label="شركات الشحن المفعّلة" value={formatNumber(kpis.activeShipping)} />
            <StatCell label="حسابات معلقة" value={formatNumber(kpis.pendingAccounts)} />
          </div>

          <SalesChart orders={orders} />

          <div className="space-y-3">
            <h3 className="text-base font-bold text-[#111c1a]">آخر 8 طلبات</h3>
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
                    {orders.slice(0, 8).map((o) => (
                      <tr key={o.orderNo} className="hover:bg-[#fbfaf6] cursor-pointer" onClick={() => { setSelectedOrder(o); setTab('orders'); }}>
                        <td className="py-3 px-4 font-mono-num text-xs font-semibold">{o.orderNo}</td>
                        <td className="py-3 px-4">{o.customerName} · {o.governorate}</td>
                        <td className="py-3 px-4 max-w-xs truncate">{o.productName}</td>
                        <td className="py-3 px-4 font-semibold tabular-nums whitespace-nowrap">{formatEGP(o.total)}</td>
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

      {tab === 'approvals' ? (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#111c1a]">الشركاء المعلقون ({pendingProfiles.length})</h2>
            {pendingProfiles.length === 0 ? (
              <EmptyState title="لا توجد حسابات معلقة" />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {pendingProfiles.map((p) => {
                  const contact = contacts.get(p.uid);
                  return (
                    <div key={p.uid} className="bg-white border border-[#e4ded0] rounded-2xl p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-1 text-sm">
                        <div className="flex items-center justify-between">
                          <h3 className="font-bold">{p.storeName}</h3>
                          <span className="text-xs font-semibold text-[#0d6e64]">{ROLE_LABELS[p.role]}</span>
                        </div>
                        <p className="text-[#4b5d59]">{p.name}</p>
                        {contact ? (
                          <div className="text-xs text-[#6e7f7b] pt-1">
                            <p className="font-mono-num">{contact.phone}</p>
                            <p dir="ltr" className="text-right">{contact.email}</p>
                          </div>
                        ) : null}
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void handleProfileStatus(p.uid, 'approved')} className={btnPrimaryCls}>موافقة</button>
                        <button type="button" onClick={() => void handleProfileStatus(p.uid, 'rejected')} className={btnDangerCls}>رفض</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#111c1a]">المنتجات الجديدة ({pendingProducts.length})</h2>
            {pendingProducts.length === 0 ? (
              <EmptyState title="لا توجد منتجات معلقة" />
            ) : (
              <div className="bg-white border border-[#e4ded0] rounded-2xl overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="border-b border-[#e4ded0] bg-[#fbfaf6] text-[#4b5d59]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">المنتج</th>
                      <th className="py-3 px-4 font-semibold">سعر التاجر</th>
                      <th className="py-3 px-4 font-semibold">العمولة</th>
                      <th className="py-3 px-4 font-semibold">سعر البيع</th>
                      <th className="py-3 px-4 font-semibold">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efeae0]">
                    {pendingProducts.map((prod) => (
                      <tr key={prod.id}>
                        <td className="py-3 px-4 font-semibold">{prod.name}</td>
                        <td className="py-3 px-4 tabular-nums">{formatEGP(prod.price)}</td>
                        <td className="py-3 px-4 tabular-nums">{formatEGP(prod.commission)}</td>
                        <td className="py-3 px-4 font-bold text-[#0d6e64] tabular-nums">{formatEGP(calculateSalePrice(prod.price, prod.commission, settings.feePercent))}</td>
                        <td className="py-3 px-4">
                          <div className="flex gap-2">
                            <button type="button" onClick={() => void handleProductApproval(prod, true)} className={`${btnPrimaryCls} py-1.5 px-3 text-xs`}>موافقة</button>
                            <button type="button" onClick={() => void handleProductApproval(prod, false)} className={`${btnDangerCls} py-1.5 px-3 text-xs`}>رفض</button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#111c1a]">طلبات التعديل والحذف ({pendingRequests.length})</h2>
            {pendingRequests.length === 0 ? (
              <EmptyState title="لا توجد طلبات تعديل أو حذف معلقة" />
            ) : (
              <div className="space-y-3">
                {pendingRequests.map((req) => (
                  <div key={req.id} className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-xs font-semibold text-[#0d6e64]">{req.type === 'delete' ? 'طلب حذف' : 'طلب تعديل'}</span>
                        <h3 className="font-bold text-[#111c1a]">{req.productName}</h3>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => void handleProductRequestAction(req, 'approve')} className={`${btnPrimaryCls} py-1.5 px-3 text-xs`}>موافقة</button>
                        <button type="button" onClick={() => void handleProductRequestAction(req, 'reject')} className={`${btnDangerCls} py-1.5 px-3 text-xs`}>رفض</button>
                      </div>
                    </div>
                    {req.type === 'edit' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-[#fbfaf6] p-3 rounded-xl">
                        {Object.keys(req.changes || {}).map((k) => (
                          <div key={k}>
                            <span className="font-semibold">{k}</span>
                            <div className="text-[#b91c1c] line-through">القديم: {String(req.previousValues?.[k] ?? '—')}</div>
                            <div className="text-[#047857] font-medium">الجديد: {String(req.changes?.[k] ?? '—')}</div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : null}

      {tab === 'orders' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#6e7f7b] absolute right-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={orderSearch} onChange={(e) => setOrderSearch(e.target.value)} className={`${inputCls} pr-9`} placeholder="بحث برقم الطلب أو اسم العميل أو الهاتف" />
            </div>
            <select value={orderStatusFilter} onChange={(e) => setOrderStatusFilter(e.target.value)} className={`${inputCls} w-auto`}>
              <option value="all">كل الحالات</option>
              {Object.entries(ORDER_STATUS_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </div>
          {filteredOrders.length === 0 ? (
            <EmptyState title="لا توجد طلبات مطابقة" />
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
                    <th className="py-3 px-4 font-semibold">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efeae0]">
                  {filteredOrders.map((o) => (
                    <tr key={o.orderNo} className="hover:bg-[#fbfaf6]">
                      <td className="py-3 px-4 font-mono-num text-xs font-semibold">{o.orderNo}</td>
                      <td className="py-3 px-4">{o.customerName}<div className="text-xs text-[#6e7f7b] font-mono-num">{o.customerPhone}</div></td>
                      <td className="py-3 px-4 max-w-[200px] truncate">{o.productName} × {o.qty}</td>
                      <td className="py-3 px-4 font-semibold tabular-nums whitespace-nowrap">{formatEGP(o.total)}</td>
                      <td className="py-3 px-4"><StatusText label={ORDER_STATUS_LABELS[o.status]} tone={getOrderTone(o.status)} /></td>
                      <td className="py-3 px-4">
                        <button type="button" onClick={() => setSelectedOrder(o)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
                          التفاصيل{(msgCounts[o.orderNo] || 0) > 0 ? ` (${msgCounts[o.orderNo]})` : ''}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      {tab === 'stores' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#6e7f7b] absolute right-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={storeSearch} onChange={(e) => setStoreSearch(e.target.value)} className={`${inputCls} pr-9`} placeholder="بحث باسم الشريك أو المتجر" />
            </div>
            <select value={storeRoleFilter} onChange={(e) => setStoreRoleFilter(e.target.value)} className={`${inputCls} w-auto`}>
              <option value="all">كل الأدوار</option>
              <option value="merchant">تاجر</option>
              <option value="marketer">مسوّق</option>
              <option value="shipping">شركة شحن</option>
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredStores.map((p) => {
              const isMarketer = p.role === 'marketer';
              const isPrivate = isMarketer && p.storeMode === 'private';
              return (
                <div key={p.uid} className="bg-white border border-[#e4ded0] rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-[#111c1a]">{p.storeName}</h3>
                        <p className="text-xs text-[#6e7f7b]">
                          {p.name} · {ROLE_LABELS[p.role]}
                          {isMarketer ? ` · ${isPrivate ? 'متجر خاص' : 'متجر أفلييت'}` : ''}
                        </p>
                      </div>
                      <StatusText label={STATUS_LABELS[p.status]} tone={p.status === 'approved' ? 'success' : p.status === 'pending' ? 'warning' : 'danger'} />
                    </div>
                    {isPrivate ? (
                      <p className="text-xs text-[#4b5d59] mt-1">الاشتراك: {p.subUntil || 'بلا حد'}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {isMarketer && p.status === 'approved' ? (
                      <a href={getStoreUrl(p.uid)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>عرض</span>
                      </a>
                    ) : null}
                    <button type="button" onClick={() => setEditingProfile(p)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>تعديل</button>
                    {p.role === 'merchant' ? (
                      <button type="button" onClick={() => setMerchantProductsModal(p)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>منتجاته</button>
                    ) : null}
                    {isMarketer ? (
                      <button type="button" onClick={() => void handleToggleStoreMode(p)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>
                        {isPrivate ? 'تحويل لأفلييت' : 'تحويل لخاص'}
                      </button>
                    ) : null}
                    {isPrivate ? (
                      <>
                        <button type="button" onClick={() => void openPrivateProducts(p)} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>منتجاته</button>
                        <button type="button" onClick={() => { setSubModalProfile(p); setSubManualDate(p.subUntil || ''); }} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>الاشتراك</button>
                      </>
                    ) : null}
                    {p.status === 'blocked' ? (
                      <button type="button" onClick={() => void handleProfileStatus(p.uid, 'approved')} className={`${btnPrimaryCls} py-1.5 px-3 text-xs`}>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>إلغاء الحجب</span>
                      </button>
                    ) : (
                      <button type="button" onClick={() => void handleProfileStatus(p.uid, 'blocked')} className={`${btnDangerCls} py-1.5 px-3 text-xs`}>
                        <Ban className="w-3.5 h-3.5" />
                        <span>حجب</span>
                      </button>
                    )}
                    <button type="button" onClick={() => setDeleteProfileTarget(p)} className={`${btnDangerCls} py-1.5 px-3 text-xs`}>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {tab === 'finance' ? (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#111c1a]">السحوبات ({withdrawals.length})</h2>
            {withdrawals.length === 0 ? (
              <EmptyState title="لا توجد طلبات سحب" />
            ) : (
              <div className="bg-white border border-[#e4ded0] rounded-2xl overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="border-b border-[#e4ded0] bg-[#fbfaf6] text-[#4b5d59]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">الشريك</th>
                      <th className="py-3 px-4 font-semibold">المبلغ</th>
                      <th className="py-3 px-4 font-semibold">الطريقة</th>
                      <th className="py-3 px-4 font-semibold">الحساب</th>
                      <th className="py-3 px-4 font-semibold">الحالة</th>
                      <th className="py-3 px-4 font-semibold">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efeae0]">
                    {withdrawals.map((w) => (
                      <tr key={w.id}>
                        <td className="py-3 px-4">{w.userName} · {ROLE_LABELS[w.role]}</td>
                        <td className="py-3 px-4 font-semibold tabular-nums">{formatEGP(w.amount)}</td>
                        <td className="py-3 px-4">{w.methodLabel || WITHDRAWAL_METHOD_LABELS[w.method]}</td>
                        <td className="py-3 px-4 text-xs text-[#4b5d59]">{w.account}</td>
                        <td className="py-3 px-4">
                          <StatusText label={WITHDRAWAL_STATUS_LABELS[w.status]} tone={w.status === 'paid' || w.status === 'approved' ? 'success' : w.status === 'rejected' ? 'danger' : 'warning'} />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex gap-2">
                            {w.status === 'pending' ? (
                              <>
                                <button type="button" onClick={() => void updateDoc(doc(db, 'withdrawals', w.id), { status: 'approved' as WithdrawalStatus, updatedAt: serverTimestamp() })} className={`${btnPrimaryCls} py-1 px-2.5 text-xs`}>موافقة</button>
                                <button type="button" onClick={() => void updateDoc(doc(db, 'withdrawals', w.id), { status: 'rejected' as WithdrawalStatus, updatedAt: serverTimestamp() })} className={`${btnDangerCls} py-1 px-2.5 text-xs`}>رفض</button>
                              </>
                            ) : null}
                            {w.status === 'approved' ? (
                              <button type="button" onClick={() => void updateDoc(doc(db, 'withdrawals', w.id), { status: 'paid' as WithdrawalStatus, updatedAt: serverTimestamp() })} className={`${btnPrimaryCls} py-1 px-2.5 text-xs`}>تم الدفع</button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#111c1a]">العمولات</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {(Object.keys(COMMISSION_STATUS_LABELS) as CommissionStatus[]).map((st) => (
                <StatCell key={st} label={COMMISSION_STATUS_LABELS[st]} value={formatEGP(commissionTotals[st])} />
              ))}
            </div>
            {commissions.length > 0 ? (
              <div className="bg-white border border-[#e4ded0] rounded-2xl overflow-x-auto">
                <table className="w-full text-sm text-right">
                  <thead className="border-b border-[#e4ded0] bg-[#fbfaf6] text-[#4b5d59]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">رقم الطلب</th>
                      <th className="py-3 px-4 font-semibold">المنتج</th>
                      <th className="py-3 px-4 font-semibold">المبلغ</th>
                      <th className="py-3 px-4 font-semibold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efeae0]">
                    {commissions.slice(0, 40).map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 px-4 font-mono-num text-xs">{c.orderNo}</td>
                        <td className="py-3 px-4">{c.productName}</td>
                        <td className="py-3 px-4 font-semibold tabular-nums">{formatEGP(c.amount)}</td>
                        <td className="py-3 px-4">
                          <select
                            value={c.status}
                            onChange={(e) => void updateDoc(doc(db, 'commissions', c.id), { status: e.target.value as CommissionStatus, updatedAt: serverTimestamp() })}
                            className={`${inputCls} py-1 text-xs w-auto`}
                          >
                            {(Object.entries(COMMISSION_STATUS_LABELS) as [CommissionStatus, string][]).map(([k, v]) => (
                              <option key={k} value={k}>{v}</option>
                            ))}
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </section>

          <section className="space-y-4 bg-white border border-[#e4ded0] rounded-2xl p-5">
            <h2 className="text-lg font-bold text-[#111c1a]">الكوبونات</h2>
            <form onSubmit={handleAddCoupon} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <Field label="الكود">
                <input type="text" dir="ltr" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase().replace(/\s+/g, ''))} className={`${inputCls} font-mono-num text-left`} placeholder="SAVE15" />
              </Field>
              <Field label="النوع">
                <select value={couponType} onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')} className={inputCls}>
                  <option value="percent">نسبة % (حتى 90%)</option>
                  <option value="fixed">مبلغ ثابت (ج.م)</option>
                </select>
              </Field>
              <Field label="القيمة">
                <input type="number" min={1} max={couponType === 'percent' ? 90 : undefined} step="0.01" value={couponValue} onChange={(e) => setCouponValue(e.target.value)} className={`${inputCls} tabular-nums`} />
              </Field>
              <button type="submit" className={btnPrimaryCls}>
                <Plus className="w-4 h-4" />
                <span>إضافة كوبون</span>
              </button>
            </form>
            {coupons.length > 0 ? (
              <div className="divide-y divide-[#efeae0] border-t border-[#efeae0]">
                {coupons.map((c) => (
                  <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-mono-num font-bold">{c.code}</span>
                      <span className="text-[#4b5d59] mr-3">{c.type === 'percent' ? `${c.value}%` : formatEGP(c.value)} · الاستخدام: {c.uses || 0}</span>
                    </div>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => void updateDoc(doc(db, 'coupons', c.id), { active: !c.active, updatedAt: serverTimestamp() })} className={`${btnSecondaryCls} py-1 px-3 text-xs`}>
                        {c.active ? 'إيقاف' : 'تفعيل'}
                      </button>
                      <button type="button" onClick={() => void deleteDoc(doc(db, 'coupons', c.id))} className={`${btnDangerCls} py-1 px-3 text-xs`}>حذف</button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </section>

          <section className="space-y-5 bg-white border border-[#e4ded0] rounded-2xl p-5">
            <h2 className="text-lg font-bold text-[#111c1a]">إعدادات المنصة</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="رسوم المنصة (0 - 50%)">
                <input type="number" min={0} max={50} step="0.1" value={feePercentInput} onChange={(e) => setFeePercentInput(e.target.value)} className={`${inputCls} tabular-nums`} />
              </Field>
              <Field label="الحد الأدنى للسحب (ج.م)">
                <input type="number" min={1} value={minWithdrawInput} onChange={(e) => setMinWithdrawInput(e.target.value)} className={`${inputCls} tabular-nums`} />
              </Field>
              <Field label="سعر أي عنوان غير مغطّى (0 = مجاني)">
                <input type="number" min={0} value={defaultShipInput} onChange={(e) => setDefaultShipInput(e.target.value)} className={`${inputCls} tabular-nums`} />
              </Field>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={() => void handleSaveSettings()} className={btnPrimaryCls}>حفظ الإعدادات</button>
            </div>

            <div className="border-t border-[#efeae0] pt-5 space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <Field label="سعر شحن موحّد للـ 27 محافظة (ج.م)">
                  <input type="number" min={0} value={uniformFeeInput} onChange={(e) => setUniformFeeInput(e.target.value)} className={`${inputCls} w-48 tabular-nums`} />
                </Field>
                <button type="button" onClick={() => void applyUniformShipping()} className={btnSecondaryCls}>
                  تطبيق على كل المحافظات
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {GOVERNORATES.map((gov, idx) => (
                  <div key={gov} className="flex items-center justify-between gap-2 text-xs bg-[#fbfaf6] border border-[#efeae0] rounded-xl px-3 py-2">
                    <span className="font-medium truncate">{gov}</span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        value={govFeeDraft[idx] ?? ''}
                        onChange={(e) => setGovFeeDraft({ ...govFeeDraft, [idx]: e.target.value })}
                        className="w-16 px-2 py-1 text-xs bg-white border border-[#e4ded0] rounded-lg tabular-nums"
                        placeholder={shippingFees.some((f) => f.key === `gov_${idx}`) ? '' : 'شركات'}
                      />
                      <button type="button" onClick={() => void saveGovFee(idx, gov)} className="text-[#0d6e64] font-bold px-1">
                        حفظ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        </div>
      ) : null}

      {tab === 'accounts' ? (
        <AdminAccountsTab
          profiles={profiles}
          contacts={contacts}
          currentAdminUid={user?.uid}
          onUpdateStatus={handleProfileStatus}
          onUpdateRole={handleProfileRole}
          onToggleStoreMode={handleToggleStoreMode}
          onEditProfile={(p) => setEditingProfile(p)}
          onOpenSubscription={(p) => {
            setSubModalProfile(p);
            setSubManualDate(p.subUntil || '');
          }}
          onDeleteProfile={(p) => setDeleteProfileTarget(p)}
        />
      ) : null}

      {tab === 'products' ? (
        <AdminProductsTab
          catalogProducts={products}
          profiles={profiles}
          onBlockMarketers={(prod) => setBlockingProduct(prod)}
        />
      ) : null}

      {tab === 'site' ? <AdminSiteSettingsTab /> : null}

      {/* Order Details */}
      <Modal open={Boolean(selectedOrder)} onClose={() => setSelectedOrder(null)} title={`تفاصيل الطلب ${selectedOrder?.orderNo || ''}`}>
        {selectedOrder ? (
          <div className="space-y-5 text-sm">
            <OrderPipeline status={selectedOrder.status} history={selectedOrder.history} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#fbfaf6] rounded-xl p-4">
              <div className="space-y-1">
                <p className="text-xs text-[#6e7f7b]">العميل والتوصيل</p>
                <p className="font-semibold">{selectedOrder.customerName}</p>
                <p className="font-mono-num text-xs">{selectedOrder.customerPhone}</p>
                <p className="text-xs text-[#4b5d59]">{selectedOrder.governorate} — {selectedOrder.address}</p>
              </div>
              <div className="space-y-1">
                <p className="text-xs text-[#6e7f7b]">الطلب والشحن</p>
                <p className="font-semibold">{selectedOrder.productName} × {selectedOrder.qty}</p>
                <p className="text-xs text-[#4b5d59]">{selectedOrder.shippingName} {selectedOrder.trackingNo ? `· تتبع: ${selectedOrder.trackingNo}` : ''}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-y border-[#efeae0] py-3 tabular-nums">
              <div><span className="text-[#6e7f7b] block">صافي التاجر</span><strong>{formatEGP(selectedOrder.merchantAmount)}</strong></div>
              <div><span className="text-[#6e7f7b] block">عمولة المسوّق</span><strong>{formatEGP(selectedOrder.commission)}</strong></div>
              <div><span className="text-[#6e7f7b] block">رسوم المنصة</span><strong>{formatEGP(selectedOrder.platformFee)}</strong></div>
              <div><span className="text-[#6e7f7b] block">الإجمالي</span><strong className="text-[#0d6e64]">{formatEGP(selectedOrder.total)}</strong></div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                {ORDER_FLOW[selectedOrder.status].next ? (
                  <button type="button" onClick={() => void updateOrderStatus(selectedOrder, ORDER_FLOW[selectedOrder.status].next!)} className={btnPrimaryCls}>
                    نقل إلى: {ORDER_STATUS_LABELS[ORDER_FLOW[selectedOrder.status].next!]}
                  </button>
                ) : null}
                {ORDER_FLOW[selectedOrder.status].alt ? (
                  <button
                    type="button"
                    onClick={() => setCancelTarget({ order: selectedOrder, status: ORDER_FLOW[selectedOrder.status].alt as 'cancelled' | 'returned' })}
                    className={btnDangerCls}
                  >
                    {ORDER_STATUS_LABELS[ORDER_FLOW[selectedOrder.status].alt!]}
                  </button>
                ) : null}
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={async () => { await copyToClipboard(formatOrderCopyText(selectedOrder, true)); notify('تم النسخ'); }} className={btnSecondaryCls}>
                  <Copy className="w-4 h-4" />
                  <span>نسخ</span>
                </button>
                <button type="button" onClick={() => void exportOrderPdf(selectedOrder, true)} className={btnSecondaryCls}>
                  <FileDown className="w-4 h-4" />
                  <span>PDF</span>
                </button>
              </div>
            </div>
            {selectedOrder.marketerId ? (
              <OrderMessagesPanel
                orderNo={selectedOrder.orderNo}
                marketerId={selectedOrder.marketerId}
                senderRole="admin"
                senderName={settings.siteName || 'الإدارة'}
              />
            ) : null}
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title={cancelTarget?.status === 'cancelled' ? 'تأكيد إلغاء الطلب' : 'تأكيد المرتجع'}
        message={cancelTarget?.status === 'cancelled' ? 'سيتم إلغاء الطلب وإرجاع الكمية للمخزون وإلغاء العمولة.' : 'هل تريد تسجيل هذا الطلب كمرتجع؟'}
        confirmLabel="تأكيد"
        danger
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) void updateOrderStatus(cancelTarget.order, cancelTarget.status);
          setCancelTarget(null);
        }}
      />

      <Modal open={Boolean(editingProfile)} onClose={() => setEditingProfile(null)} title={`تعديل: ${editingProfile?.storeName || ''}`} maxWidth="max-w-3xl">
        {editingProfile ? <StoreSettingsEditor profile={editingProfile} isAdminEdit onSaved={() => setEditingProfile(null)} /> : null}
      </Modal>

      <Modal open={Boolean(merchantProductsModal)} onClose={() => setMerchantProductsModal(null)} title={`منتجات: ${merchantProductsModal?.storeName || ''}`}>
        <div className="space-y-3">
          {products.filter((prod) => prod.merchantId === merchantProductsModal?.uid).map((prod) => (
            <div key={prod.id} className="flex items-center justify-between py-2 border-b border-[#efeae0]">
              <div>
                <p className="font-semibold text-sm">{prod.name}</p>
                <p className="text-xs text-[#6e7f7b] tabular-nums">{formatEGP(prod.salePrice)} · المخزون: {prod.stock}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMerchantProductsModal(null);
                    setTab('products');
                  }}
                  className={`${btnSecondaryCls} py-1 px-3 text-xs`}
                >
                  تعديل كامل
                </button>
                <button type="button" onClick={() => setBlockingProduct(prod)} className={`${btnSecondaryCls} py-1 px-3 text-xs`}>
                  المسوّقون ({prod.blockedMarketers?.length || 0})
                </button>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      <Modal open={Boolean(blockingProduct)} onClose={() => setBlockingProduct(null)} title="حجب المنتج عن مسوّقين" maxWidth="max-w-md">
        <div className="space-y-2">
          {approvedMarketers.map((m) => (
            <label key={m.uid} className="flex items-center justify-between py-2 px-3 rounded-xl bg-[#fbfaf6] text-sm cursor-pointer">
              <span>{m.storeName}</span>
              <input
                type="checkbox"
                checked={blockingProduct?.blockedMarketers?.includes(m.uid) || false}
                onChange={() => blockingProduct && void handleToggleBlockedMarketer(blockingProduct, m.uid)}
                className="w-4 h-4 accent-[#b91c1c]"
              />
            </label>
          ))}
        </div>
      </Modal>

      <Modal open={Boolean(privateProductsModal)} onClose={() => setPrivateProductsModal(null)} title={`منتجات المتجر الخاص: ${privateProductsModal?.storeName || ''}`}>
        <div className="space-y-3">
          {privateProducts.map((sp) => (
            <div key={sp.id} className="flex items-center justify-between py-2 border-b border-[#efeae0]">
              <div>
                <p className="font-semibold text-sm">{sp.name}</p>
                <p className="text-xs text-[#6e7f7b] tabular-nums">{formatEGP(sp.price)} · {sp.status === 'active' ? 'ظاهر' : 'مخفي'}</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const next = sp.status === 'active' ? 'hidden' : 'active';
                    await updateDoc(doc(db, 'storeProducts', sp.id), { status: next, updatedAt: serverTimestamp() });
                    setPrivateProducts((prev) => prev.map((x) => (x.id === sp.id ? { ...x, status: next } : x)));
                  }}
                  className={`${btnSecondaryCls} py-1 px-2.5 text-xs`}
                >
                  {sp.status === 'active' ? 'إخفاء' : 'إظهار'}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteDoc(doc(db, 'storeProducts', sp.id));
                    setPrivateProducts((prev) => prev.filter((x) => x.id !== sp.id));
                  }}
                  className={`${btnDangerCls} py-1 px-2.5 text-xs`}
                >
                  حذف
                </button>
              </div>
            </div>
          ))}
        </div>
      </Modal>

      <Modal open={Boolean(subModalProfile)} onClose={() => setSubModalProfile(null)} title={`اشتراك: ${subModalProfile?.storeName || ''}`} maxWidth="max-w-md">
        {subModalProfile ? (
          <div className="space-y-4">
            <div className="p-3 rounded-xl bg-[#efeae0] text-sm">
              الحالي: <strong>{subModalProfile.subUntil ? formatDateAr(subModalProfile.subUntil) : 'بلا حد'}</strong>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => void saveSubscription(subModalProfile, addDaysToSubscription(subModalProfile.subUntil, 7))} className={btnSecondaryCls}>أسبوع</button>
              <button type="button" onClick={() => void saveSubscription(subModalProfile, addDaysToSubscription(subModalProfile.subUntil, 30))} className={btnSecondaryCls}>شهر</button>
              <button type="button" onClick={() => void saveSubscription(subModalProfile, addDaysToSubscription(subModalProfile.subUntil, 90))} className={btnSecondaryCls}>3 أشهر</button>
              <button type="button" onClick={() => void saveSubscription(subModalProfile, addDaysToSubscription(subModalProfile.subUntil, 365))} className={btnSecondaryCls}>سنة</button>
            </div>
            <Field label="تاريخ يدوي">
              <input type="date" value={subManualDate} onChange={(e) => setSubManualDate(e.target.value)} className={inputCls} />
            </Field>
            <div className="flex flex-wrap justify-between gap-2">
              <div className="flex gap-2">
                <button type="button" onClick={() => void saveSubscription(subModalProfile, getYesterdayIso())} className={`${btnDangerCls} py-1.5 px-3 text-xs`}>إنهاء الآن</button>
                <button type="button" onClick={() => void saveSubscription(subModalProfile, '')} className={`${btnSecondaryCls} py-1.5 px-3 text-xs`}>بلا حد</button>
              </div>
              <button type="button" onClick={() => void saveSubscription(subModalProfile, subManualDate)} className={btnPrimaryCls}>حفظ</button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteProfileTarget)}
        title="حذف الملف نهائياً"
        message={`هل تريد حذف ملف "${deleteProfileTarget?.storeName || ''}" نهائياً؟`}
        confirmLabel="حذف نهائي"
        danger
        onCancel={() => setDeleteProfileTarget(null)}
        onConfirm={async () => {
          if (!deleteProfileTarget) return;
          const uid = deleteProfileTarget.uid;
          await deleteDoc(doc(db, 'profiles', uid));
          await deleteDoc(doc(db, 'partnerContacts', uid)).catch(() => {});
          setDeleteProfileTarget(null);
          notify('تم حذف الحساب');
        }}
      />
    </DashboardShell>
  );
}
