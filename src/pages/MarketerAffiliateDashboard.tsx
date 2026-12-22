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
} from 'firebase/firestore';
import { Copy, Share2, MessageCircle, Plus, Trash2, Flame } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { CATEGORIES, formatEGP, formatNumber } from '../lib/constants';
import {
  buildWhatsappUrl,
  copyToClipboard,
  getMarketerDisplayedCommission,
  getMinMarketerPrice,
  getStoreUrl,
  nativeShare,
} from '../lib/utils';
import type { CatalogProduct, Commission, MerchantOrder, Profile, StoreItem, Withdrawal } from '../types';
import { DashboardShell, type DashTab } from '../components/DashboardShell';
import { StoreSettingsEditor } from '../components/StoreSettingsEditor';
import { WalletView } from '../components/WalletView';
import {
  EmptyState,
  SafeImage,
  StatCell,
  btnDangerCls,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  useToast,
} from '../components/ui';

const TABS: DashTab[] = [
  { id: 'overview', label: 'الرئيسية' },
  { id: 'catalog', label: 'الكتالوج' },
  { id: 'mystore', label: 'متجري' },
  { id: 'commissions', label: 'العمولات' },
];

export function MarketerAffiliateDashboard() {
  const { user, profile } = useAuth();
  const { notify } = useToast();
  const [tab, setTab] = useState('overview');

  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [merchantStatus, setMerchantStatus] = useState<Map<string, string>>(new Map());
  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [legacyOrders, setLegacyOrders] = useState<MerchantOrder[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);

  const [sortBy, setSortBy] = useState<'newest' | 'commission' | 'sold' | 'price'>('newest');
  const [catFilter, setCatFilter] = useState('all');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      onSnapshot(
        query(collection(db, 'products'), where('status', '==', 'approved'), limit(200)),
        (snap) => setCatalogProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CatalogProduct, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'products'),
      ),
      onSnapshot(
        query(collection(db, 'profiles'), where('role', '==', 'merchant'), limit(200)),
        (snap) => {
          const map = new Map<string, string>();
          snap.docs.forEach((d) => {
            const p = d.data() as Profile;
            map.set(p.uid || d.id, p.status);
          });
          setMerchantStatus(map);
        },
        () => {},
      ),
      onSnapshot(
        query(collection(db, 'storeItems'), where('marketerId', '==', user.uid), limit(200)),
        (snap) => {
          const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreItem, 'id'>) }));
          setStoreItems(items);
          const draft: Record<string, string> = {};
          items.forEach((i) => {
            draft[i.id] = i.price > 0 ? String(i.price) : '';
          });
          setPriceDrafts(draft);
        },
        (e) => handleFirestoreError(e, OperationType.LIST, 'storeItems'),
      ),
      onSnapshot(
        query(collection(db, 'commissions'), where('marketerId', '==', user.uid), limit(200)),
        (snap) => setCommissions(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Commission, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'commissions'),
      ),
      onSnapshot(
        query(
          collection(db, 'merchantOrders'),
          where('merchantId', '==', user.uid),
          where('held', '==', false),
          limit(100),
        ),
        (snap) => setLegacyOrders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MerchantOrder, 'id'>) }))),
        () => {},
      ),
      onSnapshot(
        query(collection(db, 'withdrawals'), where('userId', '==', user.uid), limit(100)),
        (snap) => setWithdrawals(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Withdrawal, 'id'>) }))),
        (e) => handleFirestoreError(e, OperationType.LIST, 'withdrawals'),
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  const availableCatalog = useMemo(() => {
    if (!user) return [];
    let list = catalogProducts.filter((p) => {
      if (merchantStatus.size > 0 && merchantStatus.get(p.merchantId) !== 'approved') return false;
      if (p.blockedMarketers?.includes(user.uid)) return false;
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (minPrice !== '' && p.salePrice < Number(minPrice)) return false;
      if (maxPrice !== '' && p.salePrice > Number(maxPrice)) return false;
      return true;
    });
    if (sortBy === 'commission') list = [...list].sort((a, b) => b.commission - a.commission);
    if (sortBy === 'sold') list = [...list].sort((a, b) => (b.sold || 0) - (a.sold || 0));
    if (sortBy === 'price') list = [...list].sort((a, b) => a.salePrice - b.salePrice);
    return list.slice(0, 200);
  }, [catalogProducts, merchantStatus, user, catFilter, minPrice, maxPrice, sortBy]);

  const productMap = useMemo(() => new Map(catalogProducts.map((p) => [p.id, p])), [catalogProducts]);
  const addedProductIds = useMemo(() => new Set(storeItems.map((i) => i.productId)), [storeItems]);

  const stats = useMemo(() => {
    const visits = profile?.visits || 0;
    const clicks = profile?.clicks || 0;
    const salesCount = commissions.filter((c) => c.status !== 'cancelled').length;
    const denom = visits + clicks;
    const conversion = denom > 0 ? (salesCount / denom) * 100 : 0;
    const pendingComm = commissions.filter((c) => c.status === 'pending').reduce((s, c) => s + Number(c.amount || 0), 0);
    const earnedComm = commissions.filter((c) => c.status === 'earned').reduce((s, c) => s + Number(c.amount || 0), 0);
    const paidWithdrawals = withdrawals.filter((w) => w.status === 'paid').reduce((s, w) => s + Number(w.amount || 0), 0);
    return { visits, clicks, salesCount, conversion, pendingComm, earnedComm, paidWithdrawals };
  }, [profile, commissions, withdrawals]);

  const storeUrl = user ? getStoreUrl(user.uid) : '';

  const handleAddToStore = async (prod: CatalogProduct) => {
    if (!user) return;
    const id = `${user.uid}_${prod.id}`;
    try {
      await setDoc(doc(db, 'storeItems', id), {
        marketerId: user.uid,
        productId: prod.id,
        price: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      notify('تمت إضافة المنتج لمتجرك');
    } catch (e) {
      handleFirestoreError(e, OperationType.CREATE, `storeItems/${id}`);
    }
  };

  const handleSaveCustomPrice = async (item: StoreItem, prod: CatalogProduct) => {
    const raw = (priceDrafts[item.id] ?? '').trim();
    const numeric = raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(numeric) || numeric < 0) {
      notify('أدخل سعراً صحيحاً أو 0 للعودة لسعر المنصة', 'error');
      return;
    }
    const minAllowed = getMinMarketerPrice(prod.salePrice, prod.commission);
    if (numeric > 0 && numeric < minAllowed) {
      notify(`أقل سعر مسموح هو ${formatEGP(minAllowed)}`, 'error');
      return;
    }
    try {
      await updateDoc(doc(db, 'storeItems', item.id), { price: numeric, updatedAt: serverTimestamp() });
      notify(numeric === 0 ? 'عاد المنتج لسعر المنصة' : 'تم تحديث السعر');
    } catch (e) {
      handleFirestoreError(e, OperationType.UPDATE, `storeItems/${item.id}`);
    }
  };

  if (!profile) return null;

  return (
    <DashboardShell title="متجر أفلييت" tabs={TABS} activeTab={tab} onTabChange={setTab} showStoreLink>
      {tab === 'overview' ? (
        <div className="space-y-6">
          <div className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#111c1a]">رابط متجرك</h2>
              <p className="text-xs text-[#4b5d59] font-mono-num mt-1 break-all">{storeUrl}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={async () => { await copyToClipboard(storeUrl); notify('تم نسخ الرابط'); }} className={btnPrimaryCls}>
                <Copy className="w-4 h-4" />
                <span>نسخ الرابط</span>
              </button>
              <a href={buildWhatsappUrl('', `تسوّق من ${profile.storeName}:\n${storeUrl}`)} target="_blank" rel="noopener noreferrer" className={btnSecondaryCls}>
                <MessageCircle className="w-4 h-4" />
                <span>واتساب</span>
              </a>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(storeUrl)}`} target="_blank" rel="noopener noreferrer" className={btnSecondaryCls}>فيسبوك</a>
              <button type="button" onClick={async () => { await copyToClipboard(storeUrl); notify('تم نسخ الرابط لمشاركته في تيك توك'); }} className={btnSecondaryCls}>تيك توك</button>
              <button type="button" onClick={async () => { const r = await nativeShare(profile.storeName, profile.storeName, storeUrl); if (r === 'copied') notify('تم النسخ'); }} className={btnSecondaryCls}>
                <Share2 className="w-4 h-4" />
                <span>مشاركة</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCell label="الزيارات" value={formatNumber(stats.visits)} />
            <StatCell label="النقرات" value={formatNumber(stats.clicks)} />
            <StatCell label="المبيعات" value={formatNumber(stats.salesCount)} />
            <StatCell label="معدل التحويل" value={`${stats.conversion.toFixed(1)}%`} />
            <StatCell label="معلقة" value={formatEGP(stats.pendingComm)} />
            <StatCell label="مستحقة" value={formatEGP(stats.earnedComm)} />
            <StatCell label="مدفوعة" value={formatEGP(stats.paidWithdrawals)} />
          </div>
        </div>
      ) : null}

      {tab === 'catalog' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className={`${inputCls} w-auto`}>
              <option value="newest">الأحدث</option>
              <option value="commission">أعلى عمولة</option>
              <option value="sold">الأكثر مبيعاً</option>
              <option value="price">الأقل سعراً</option>
            </select>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={`${inputCls} w-auto`}>
              <option value="all">كل التصنيفات</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <input type="number" min={0} placeholder="السعر من" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} className={`${inputCls} w-28 tabular-nums`} />
            <input type="number" min={0} placeholder="إلى" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className={`${inputCls} w-28 tabular-nums`} />
          </div>

          {availableCatalog.length === 0 ? (
            <EmptyState title="لا توجد منتجات مطابقة" />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {availableCatalog.map((prod) => {
                const added = addedProductIds.has(prod.id);
                const prodUrl = user ? getStoreUrl(user.uid, `p/${prod.id}`) : '';
                const isHot = (prod.sold || 0) >= 5;
                return (
                  <div key={prod.id} className="bg-white border border-[#e4ded0] rounded-2xl overflow-hidden flex flex-col">
                    <div className="aspect-[4/3] bg-[#efeae0]">
                      <SafeImage src={prod.images?.[0]} alt={prod.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs text-[#6e7f7b]">
                          <span>{prod.category}</span>
                          {isHot ? (
                            <span className="inline-flex items-center gap-1 text-[#b45309] font-bold">
                              <Flame className="w-3.5 h-3.5" />
                              الأكثر مبيعاً
                            </span>
                          ) : null}
                        </div>
                        <h3 className="font-bold text-[#111c1a] truncate">{prod.name}</h3>
                        <div className="flex items-center justify-between text-sm pt-1 tabular-nums">
                          <span className="font-bold text-[#111c1a]">{formatEGP(prod.salePrice)}</span>
                          <span className="text-xs font-semibold text-[#0d6e64]">عمولة: {formatEGP(prod.commission)}</span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {added ? (
                          <button type="button" onClick={() => setTab('mystore')} className={`${btnSecondaryCls} flex-1 py-1.5 text-xs`}>في متجري</button>
                        ) : (
                          <button type="button" onClick={() => void handleAddToStore(prod)} className={`${btnPrimaryCls} flex-1 py-1.5 text-xs`}>
                            <Plus className="w-3.5 h-3.5" />
                            <span>أضف لمتجري</span>
                          </button>
                        )}
                        <button type="button" onClick={async () => { await copyToClipboard(prodUrl); notify('تم نسخ رابط المنتج'); }} className={`${btnSecondaryCls} py-1.5 px-2.5 text-xs`} aria-label="نسخ">
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {tab === 'mystore' ? (
        <div className="space-y-8">
          {profile.shipMode === 'free' || profile.shipMode === 'fixed' ? (
            <div className="p-4 rounded-2xl bg-[#fffbeb] border border-[#fde68a] text-sm text-[#92400e]">
              تنبيه: الشحن الحالي <strong>{profile.shipMode === 'free' ? 'مجاني' : `ثابت (${formatEGP(profile.shipFee)})`}</strong> — قد يُخصم فرق الشحن من عمولتك.
            </div>
          ) : null}

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-[#111c1a]">منتجات متجري ({storeItems.length})</h2>
            {storeItems.length === 0 ? (
              <EmptyState title="متجرك فارغ" action={<button type="button" onClick={() => setTab('catalog')} className={btnPrimaryCls}>تصفح الكتالوج</button>} />
            ) : (
              <div className="space-y-3">
                {storeItems.map((item) => {
                  const prod = productMap.get(item.productId);
                  if (!prod) return null;
                  const minAllowed = getMinMarketerPrice(prod.salePrice, prod.commission);
                  const draftVal = Number(priceDrafts[item.id] || 0);
                  const displayComm = getMarketerDisplayedCommission(prod.commission, prod.salePrice, draftVal);
                  return (
                    <div key={item.id} className="bg-white border border-[#e4ded0] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#efeae0] shrink-0">
                          <SafeImage src={prod.images?.[0]} alt={prod.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-sm truncate">{prod.name}</h3>
                          <p className="text-xs text-[#6e7f7b] tabular-nums">المنصة: {formatEGP(prod.salePrice)} · الأدنى: {formatEGP(minAllowed)}</p>
                          <p className="text-xs font-semibold text-[#0d6e64] tabular-nums">العمولة المعروضة: {formatEGP(displayComm)}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={priceDrafts[item.id] ?? ''}
                          onChange={(e) => setPriceDrafts({ ...priceDrafts, [item.id]: e.target.value })}
                          className={`${inputCls} w-32 py-1.5 text-xs tabular-nums`}
                          placeholder="0 = المنصة"
                        />
                        <button type="button" onClick={() => void handleSaveCustomPrice(item, prod)} className={`${btnPrimaryCls} py-1.5 px-3 text-xs`}>حفظ</button>
                        <button type="button" onClick={() => void deleteDoc(doc(db, 'storeItems', item.id))} className={`${btnDangerCls} py-1.5 px-2.5 text-xs`} aria-label="حذف">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <StoreSettingsEditor profile={profile} />
        </div>
      ) : null}

      {tab === 'commissions' ? <WalletView role="marketer" commissions={commissions} merchantOrders={legacyOrders} withdrawals={withdrawals} /> : null}
    </DashboardShell>
  );
}
