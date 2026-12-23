import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Flame,
  MessageCircle,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
} from 'lucide-react';
import { db, getAuthErrorMessage, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  COUNTRIES,
  DEFAULT_ABOUT_TEXT,
  DEFAULT_POLICIES_TEXT,
  GOVERNORATES,
  ORDER_STATUS_LABELS,
  OTHER_GOV,
  formatDateAr,
  formatEGP,
  formatPhoneForStorage,
  isValidWhatsappDigits,
  normalizeWhatsappPhone,
  toLatinDigits,
  validatePhoneByCountry,
} from '../lib/constants';
import {
  applyStoreShipping,
  buildWhatsappUrl,
  calculateOrderFinancials,
  computeOrderGuardHash,
  findShipping,
  generateOrderNo,
  getMinMarketerPrice,
  getStoreUrl,
  isSubscriptionActive,
  mergeOrderItems,
  nativeShare,
  round2,
  saveLastStore,
} from '../lib/utils';
import type {
  CatalogProduct,
  Coupon,
  OrderLineItem,
  Profile,
  Review,
  ShippingFee,
  ShippingRate,
  StoreItem,
  StoreProduct,
  TrackingDoc,
  UnifiedStoreProduct,
} from '../types';
import { OrderPipeline } from '../components/OrderPipeline';
import { VideoEmbed } from '../components/VideoEmbed';
import { EmailAuthModal } from '../components/EmailAuthModal';
import {
  EmptyState,
  Field,
  Modal,
  SafeImage,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  useToast,
} from '../components/ui';

type StoreSubRoute =
  | { page: 'home' }
  | { page: 'product'; productId: string }
  | { page: 'track'; orderNo?: string }
  | { page: 'about' }
  | { page: 'policies' };

function darkenHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#09544c';
  const r = Math.max(0, Math.floor(parseInt(clean.slice(0, 2), 16) * 0.82));
  const g = Math.max(0, Math.floor(parseInt(clean.slice(2, 4), 16) * 0.82));
  const b = Math.max(0, Math.floor(parseInt(clean.slice(4, 6), 16) * 0.82));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function StorefrontPage({
  marketerId,
  subRoute,
}: {
  marketerId: string;
  subRoute: StoreSubRoute;
}) {
  const { settings, user, signInWithGoogle } = useAuth();
  const { notify } = useToast();

  const [store, setStore] = useState<Profile | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);
  const [products, setProducts] = useState<UnifiedStoreProduct[]>([]);
  const [rates, setRates] = useState<ShippingRate[]>([]);
  const [adminFees, setAdminFees] = useState<ShippingFee[]>([]);
  const [activeShippingIds, setActiveShippingIds] = useState<Set<string>>(new Set());

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');

  // Product Detail state
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [lines, setLines] = useState<OrderLineItem[]>([{ qty: 1, color: '', size: '' }]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revText, setRevText] = useState('');
  const [revSaving, setRevSaving] = useState(false);

  // Checkout Modal
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custCountry, setCustCountry] = useState('EG');
  const [custGov, setCustGov] = useState(GOVERNORATES[0]);
  const [custOtherArea, setCustOtherArea] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custNotes, setCustNotes] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'online'>('cod');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<{
    orderNo: string;
    total: number;
    paymentMethod: 'cod' | 'online';
  } | null>(null);

  // WhatsApp 2-step Pre-Form Modal
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waStep, setWaStep] = useState<1 | 2>(1);
  const [waAltPhone, setWaAltPhone] = useState('');
  const [waSaving, setWaSaving] = useState(false);
  const [waSuccess, setWaSuccess] = useState(false);

  // Tracking state
  const [trackInput, setTrackInput] = useState(subRoute.page === 'track' ? subRoute.orderNo || '' : '');
  const [tracking, setTracking] = useState<TrackingDoc | null>(null);
  const [trackingSearched, setTrackingSearched] = useState(false);
  const [payingOnline, setPayingOnline] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  useEffect(() => {
    saveLastStore(marketerId);
    let cancelled = false;

    async function load() {
      setLoadingStore(true);
      try {
        const snap = await getDoc(doc(db, 'profiles', marketerId));
        if (!snap.exists()) {
          if (!cancelled) setStore(null);
          return;
        }
        const raw = snap.data() as Profile;
        const prof: Profile = {
          ...raw,
          uid: raw.uid || raw.userId || snap.id,
          id: snap.id,
          gallery: Array.isArray(raw.gallery)
            ? raw.gallery.filter((x): x is string => typeof x === 'string')
            : [],
          videos: Array.isArray(raw.videos) ? raw.videos : [],
          about: raw.about || raw.aboutText || '',
          policies: raw.policies || raw.policiesText || '',
          whatsapp: raw.whatsapp || raw.whatsappNumber || '',
          waCountry: raw.waCountry || raw.whatsappCountry || 'EG',
          waEnabled: raw.waEnabled !== false,
          waForm: Boolean(raw.waForm ?? raw.whatsappPreForm),
          banner: raw.banner || '',
          subUntil: raw.subUntil || raw.subscriptionExpiresAt || '',
        };

        if (prof.role !== 'marketer' || prof.status !== 'approved') {
          if (!cancelled) setStore(null);
          return;
        }
        if (cancelled) return;
        setStore(prof);
        document.title = prof.storeName || 'Affiliate Hub';

        // Visit counter once per browser session
        const visitKey = `ah_visit_${marketerId}`;
        if (!sessionStorage.getItem(visitKey)) {
          sessionStorage.setItem(visitKey, '1');
          void updateDoc(doc(db, 'profiles', marketerId), { visits: increment(1) }).catch(() => {});
        }

        // Load shipping rates, admin shipping fees, and approved shipping companies
        const [ratesSnap, feesSnap, shipProfSnap] = await Promise.all([
          getDocs(query(collection(db, 'shippingRates'), limit(400))),
          getDocs(query(collection(db, 'shippingFees'), limit(60))),
          getDocs(query(collection(db, 'profiles'), where('role', '==', 'shipping'), limit(100))),
        ]);

        if (!cancelled) {
          setRates(ratesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShippingRate, 'id'>) })));
          setAdminFees(feesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShippingFee, 'id'>) })));
          const activeSet = new Set<string>();
          shipProfSnap.docs.forEach((d) => {
            const sp = d.data() as Profile;
            if (sp.status === 'approved') activeSet.add(sp.uid || d.id);
          });
          setActiveShippingIds(activeSet);
        }

        if (prof.storeMode === 'private') {
          const spSnap = await getDocs(
            query(
              collection(db, 'storeProducts'),
              where('sellerId', '==', marketerId),
              where('status', '==', 'active'),
              limit(200),
            ),
          );
          const list: UnifiedStoreProduct[] = spSnap.docs.map((d) => {
            const p = d.data() as StoreProduct;
            const unit = Number(p.salePrice || p.price || 0);
            return {
              id: d.id,
              productColl: 'storeProducts',
              marketerId,
              merchantId: marketerId,
              merchantName: prof.storeName,
              name: p.name,
              category: p.category,
              description: p.description || '',
              price: unit,
              merchantPrice: unit,
              basePrice: unit,
              commission: 0,
              effectiveCommission: 0,
              markup: 0,
              stock: Number(p.stock || 0),
              sold: Number(p.sold ?? p.salesCount ?? 0),
              sizes: Array.isArray(p.sizes) ? p.sizes : [],
              colors: Array.isArray(p.colors) ? p.colors : [],
              images: Array.isArray(p.images) ? p.images : [],
              gallery: Array.isArray(p.gallery) ? p.gallery : [],
              videos: Array.isArray(p.videos) ? p.videos : [],
            };
          });
          if (!cancelled) setProducts(list);
        } else {
          const [itemsSnap, prodsSnap, merchantsSnap] = await Promise.all([
            getDocs(query(collection(db, 'storeItems'), where('marketerId', '==', marketerId), limit(200))),
            getDocs(query(collection(db, 'products'), where('status', '==', 'approved'), limit(200))),
            getDocs(query(collection(db, 'profiles'), where('role', '==', 'merchant'), limit(200))),
          ]);

          const itemMap = new Map<string, StoreItem>();
          itemsSnap.docs.forEach((d) => {
            const it = d.data() as StoreItem;
            itemMap.set(it.productId, { ...it, id: d.id });
          });

          const merchantMap = new Map<string, Profile>();
          merchantsSnap.docs.forEach((d) => {
            const mp = d.data() as Profile;
            merchantMap.set(mp.uid || d.id, mp);
          });

          const list: UnifiedStoreProduct[] = [];
          prodsSnap.docs.forEach((d) => {
            const p = { id: d.id, ...(d.data() as Omit<CatalogProduct, 'id'>) };
            const si = itemMap.get(p.id);
            if (!si) return;
            const mp = merchantMap.get(p.merchantId);
            if (mp && mp.status !== 'approved') return;
            if (p.blockedMarketers?.includes(marketerId)) return;

            const merchantPrice = Number(p.price ?? p.basePrice ?? 0);
            const platformSalePrice = Number(p.salePrice || 0);
            const minAllowed = getMinMarketerPrice(platformSalePrice, Number(p.commission || 0));
            const custom = Number(si.price || 0);
            const finalPrice = custom > 0 ? Math.max(minAllowed, custom) : platformSalePrice;
            const markup = round2(finalPrice - platformSalePrice);
            const effComm = Math.max(0, round2(Number(p.commission || 0) + markup));

            list.push({
              id: p.id,
              productColl: 'products',
              marketerId,
              merchantId: p.merchantId,
              merchantName: p.merchantName || mp?.storeName || mp?.name || '',
              name: p.name,
              category: p.category,
              description: p.description || '',
              price: finalPrice,
              merchantPrice,
              basePrice: platformSalePrice,
              commission: Number(p.commission || 0),
              effectiveCommission: effComm,
              markup,
              stock: Number(p.stock || 0),
              sold: Number(p.sold ?? p.salesCount ?? 0),
              sizes: Array.isArray(p.sizes) ? p.sizes : [],
              colors: Array.isArray(p.colors) ? p.colors : [],
              images: Array.isArray(p.images) ? p.images : [],
              gallery: Array.isArray(p.gallery) ? p.gallery : [],
              videos: Array.isArray(p.videos) ? p.videos : [],
            });
          });
          if (!cancelled) setProducts(list);
        }
      } catch (e) {
        handleFirestoreError(e, OperationType.GET, `profiles/${marketerId}`);
      } finally {
        if (!cancelled) setLoadingStore(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [marketerId]);

  // Apply store brand color dynamically
  useEffect(() => {
    const root = document.documentElement;
    if (store?.color) {
      root.style.setProperty('--brand', store.color);
      root.style.setProperty('--brand-hover', darkenHex(store.color));
    }
    return () => {
      const siteBrand = settings.brandColor || '#0d6e64';
      root.style.setProperty('--brand', siteBrand);
      root.style.setProperty('--brand-hover', darkenHex(siteBrand));
    };
  }, [store?.color, settings.brandColor]);

  const activeProduct = useMemo(() => {
    if (subRoute.page !== 'product') return null;
    return products.find((p) => p.id === subRoute.productId) || null;
  }, [subRoute, products]);

  // Reset product state, increment clicks, and fetch reviews
  useEffect(() => {
    if (subRoute.page !== 'product' || !activeProduct) return;
    setActiveImageIdx(0);
    setLines([
      {
        qty: 1,
        color: activeProduct.colors?.[0] || '',
        size: activeProduct.sizes?.[0] || '',
      },
    ]);

    const clickKey = `ah_click_${marketerId}_${activeProduct.id}`;
    if (!sessionStorage.getItem(clickKey)) {
      sessionStorage.setItem(clickKey, '1');
      void updateDoc(doc(db, 'profiles', marketerId), { clicks: increment(1) }).catch(() => {});
    }

    void getDocs(query(collection(db, 'reviews'), where('productId', '==', activeProduct.id), limit(50)))
      .then((snap) =>
        setReviews(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }))),
      )
      .catch(() => {});
  }, [subRoute.page, activeProduct?.id, marketerId]);

  const lookupOrder = async (no: string) => {
    const clean = toLatinDigits(no).trim().toUpperCase();
    if (!clean) return;
    setTrackingSearched(true);
    try {
      const snap = await getDoc(doc(db, 'tracking', clean));
      setTracking(snap.exists() ? (snap.data() as TrackingDoc) : null);
    } catch {
      setTracking(null);
    }
  };

  useEffect(() => {
    if (subRoute.page === 'track' && subRoute.orderNo) {
      setTrackInput(subRoute.orderNo);
      void lookupOrder(subRoute.orderNo);
    }
  }, [subRoute.page, subRoute.page === 'track' ? subRoute.orderNo : '']);

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category));
    return ['all', ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== 'all' && p.category !== category) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [products, search, category]);

  const relatedProducts = useMemo(() => {
    if (!activeProduct) return [];
    const others = products.filter((p) => p.id !== activeProduct.id);
    const sameCat = others.filter((p) => p.category === activeProduct.category);
    const diffCat = others.filter((p) => p.category !== activeProduct.category);
    return [...sameCat, ...diffCat].slice(0, 8);
  }, [products, activeProduct]);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 0;
    return reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / reviews.length;
  }, [reviews]);

  // Multi-line items calculations
  const mergedLines = useMemo(() => mergeOrderItems(lines), [lines]);
  const totalQty = useMemo(() => mergedLines.reduce((s, l) => s + l.qty, 0), [mergedLines]);
  const maxAllowedQty = activeProduct ? Math.min(10, Math.max(0, activeProduct.stock)) : 0;

  const updateLine = (idx: number, patch: Partial<OrderLineItem>) => {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const next = { ...l, ...patch };
        if (patch.qty !== undefined) {
          const otherQty = prev.reduce((s, x, j) => (j === idx ? s : s + x.qty), 0);
          const cap = Math.max(1, maxAllowedQty - otherQty);
          next.qty = Math.min(cap, Math.max(1, Math.floor(Number(patch.qty) || 1)));
        }
        return next;
      }),
    );
  };

  const addLine = () => {
    if (!activeProduct || totalQty >= maxAllowedQty) {
      notify(`الحد الأقصى للطلب ${maxAllowedQty} قطع`, 'info');
      return;
    }
    setLines((prev) => [
      ...prev,
      {
        qty: 1,
        color: activeProduct.colors?.[0] || '',
        size: activeProduct.sizes?.[0] || '',
      },
    ]);
  };

  const removeLine = (idx: number) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  // Shipping & financials
  const effectiveGov =
    custGov === OTHER_GOV ? (custOtherArea.trim() ? `${OTHER_GOV}: ${custOtherArea.trim()}` : OTHER_GOV) : custGov;

  const shipInfo = useMemo(
    () => findShipping(custGov, settings, rates, adminFees, activeShippingIds),
    [custGov, settings, rates, adminFees, activeShippingIds],
  );

  const finalShipFee = useMemo(() => applyStoreShipping(shipInfo.listPrice, store), [shipInfo.listPrice, store]);

  const isOwnProduct = activeProduct?.productColl === 'storeProducts';
  const marketerEligible = Boolean(
    store && store.role === 'marketer' && store.status === 'approved' && !isOwnProduct,
  );

  const financials = useMemo(() => {
    if (!activeProduct) {
      return calculateOrderFinancials({
        isOwnProduct: true,
        unitPrice: 0,
        basePrice: 0,
        merchantUnitPrice: 0,
        productCommission: 0,
        qty: 0,
        coupon: null,
        listShipPrice: 0,
        shippingFee: 0,
        marketerEligible: false,
      });
    }
    return calculateOrderFinancials({
      isOwnProduct: Boolean(isOwnProduct),
      unitPrice: activeProduct.price,
      basePrice: activeProduct.basePrice,
      merchantUnitPrice: activeProduct.merchantPrice,
      productCommission: activeProduct.commission,
      qty: totalQty || 1,
      coupon: appliedCoupon ? { type: appliedCoupon.type, value: appliedCoupon.value } : null,
      listShipPrice: shipInfo.listPrice,
      shippingFee: finalShipFee,
      marketerEligible,
    });
  }, [activeProduct, isOwnProduct, totalQty, appliedCoupon, shipInfo.listPrice, finalShipFee, marketerEligible]);

  // Store WhatsApp helper (available for all marketers when enabled)
  const waRawDigits = store ? toLatinDigits(store.whatsapp || '').replace(/\D/g, '') : '';
  const hasWhatsappButton = Boolean(
    store && store.waEnabled !== false && waRawDigits && isValidWhatsappDigits(waRawDigits),
  );
  const isPrivateWithWhatsapp = hasWhatsappButton && store?.storeMode === 'private';
  const waTargetDigits = hasWhatsappButton
    ? waRawDigits.length >= 11 && !waRawDigits.startsWith('0')
      ? waRawDigits
      : normalizeWhatsappPhone(waRawDigits, store!.waCountry || 'EG')
    : '';

  const formatItemsSummary = (items: OrderLineItem[]) =>
    items
      .map((i) => `${i.qty}× ${[i.color, i.size].filter(Boolean).join(' / ') || 'عادي'}`)
      .join(' | ');

  const validateLineSelections = (): boolean => {
    if (!activeProduct) return false;
    if (totalQty < 1 || totalQty > maxAllowedQty) {
      notify('الكمية المطلوبة غير متوفرة حالياً', 'error');
      return false;
    }
    if (activeProduct.colors.length > 0 && mergedLines.some((l) => !l.color)) {
      notify('يرجى اختيار اللون لكل قطعة', 'error');
      return false;
    }
    if (activeProduct.sizes.length > 0 && mergedLines.some((l) => !l.size)) {
      notify('يرجى اختيار المقاس لكل قطعة', 'error');
      return false;
    }
    return true;
  };

  // §7ح: Acquire order duplicate guard slot (up to 6 slots in 12h bucket, fail open on network error)
  const acquireOrderGuard = async (
    phone: string,
    productId: string,
    items: OrderLineItem[],
  ): Promise<{ guardId: string | null; blocked: boolean }> => {
    try {
      const { bucket, hash } = await computeOrderGuardHash(phone, productId, items);
      for (let slot = 0; slot < 6; slot++) {
        const guardId = slot === 0 ? `dup_${bucket}_${hash}` : `dup_${bucket}_${hash}_${slot}`;
        const gRef = doc(db, 'orderGuards', guardId);
        const gSnap = await getDoc(gRef);
        if (!gSnap.exists()) {
          await setDoc(gRef, {
            orderNo: '',
            kind: 'order',
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            createdAt: serverTimestamp(),
          });
          return { guardId, blocked: false };
        }
        const existingOrderNo = String(gSnap.data().orderNo || '');
        if (existingOrderNo) {
          const tSnap = await getDoc(doc(db, 'tracking', existingOrderNo)).catch(() => null);
          if (tSnap && tSnap.exists() && tSnap.data().status === 'cancelled') {
            continue;
          }
          return { guardId: null, blocked: true };
        }
        // Unlinked guard from an interrupted attempt older than 30s
        const created = gSnap.data().createdAt?.toMillis?.() || 0;
        if (Date.now() - created > 30_000) {
          return { guardId, blocked: false };
        }
        return { guardId: null, blocked: true };
      }
      return { guardId: null, blocked: true };
    } catch {
      // Fail open on guard network error per §7ح
      return { guardId: null, blocked: false };
    }
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase().replace(/\s+/g, '');
    if (!code) return;
    try {
      const snap = await getDoc(doc(db, 'coupons', code));
      if (!snap.exists() || !snap.data().active) {
        notify('الكوبون غير صالح أو غير مفعّل', 'error');
        setAppliedCoupon(null);
        return;
      }
      setAppliedCoupon({ id: snap.id, ...(snap.data() as Omit<Coupon, 'id'>) });
      notify(`تم تطبيق كوبون ${code}`);
    } catch {
      notify('تعذر التحقق من الكوبون', 'error');
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct || !store) return;
    if (!validateLineSelections()) return;
    if (!validatePhoneByCountry(custPhone, custCountry)) {
      notify('يرجى إدخال رقم هاتف صحيح', 'error');
      return;
    }
    if (custGov === OTHER_GOV && custOtherArea.trim().length < 2) {
      notify('يرجى كتابة اسم المحافظة أو المنطقة', 'error');
      return;
    }
    if (custAddress.trim().length < 5) {
      notify('يرجى إدخال العنوان بالتفصيل (5 أحرف على الأقل)', 'error');
      return;
    }
    if (paymentMethod === 'online' && !user) {
      notify('يرجى تسجيل الدخول لإتمام الدفع الإلكتروني أو اختيار الدفع عند الاستلام', 'error');
      return;
    }

    const storedPhone = formatPhoneForStorage(custPhone, custCountry);
    setPlacingOrder(true);

    const guard = await acquireOrderGuard(storedPhone, activeProduct.id, mergedLines);
    if (guard.blocked) {
      setPlacingOrder(false);
      notify('لديك طلب مطابق قيد التنفيذ بالفعل خلال آخر 12 ساعة', 'error');
      return;
    }

    const orderNo = generateOrderNo();
    const nowIso = new Date().toISOString();
    const firstLine = mergedLines[0] || { qty: totalQty, color: '', size: '' };
    const isHeld = Boolean(isOwnProduct && !isSubscriptionActive(store.subUntil));
    const paymentStatus = paymentMethod === 'online' ? 'awaiting' : 'cod';

    try {
      await runTransaction(db, async (tx) => {
        const prodRef = doc(db, activeProduct.productColl, activeProduct.id);
        const prodSnap = await tx.get(prodRef);
        if (!prodSnap.exists()) throw new Error('المنتج غير متاح حالياً');
        const currentStock = Number(prodSnap.data().stock || 0);
        const currentSold = Number(prodSnap.data().sold ?? prodSnap.data().salesCount ?? 0);
        if (currentStock < totalQty) throw new Error('الكمية المطلوبة غير متوفرة حالياً');

        let couponRef = null;
        let nextUses = 0;
        if (appliedCoupon) {
          couponRef = doc(db, 'coupons', appliedCoupon.id);
          const cSnap = await tx.get(couponRef);
          if (!cSnap.exists() || !cSnap.data().active) {
            throw new Error('الكوبون غير صالح حالياً');
          }
          nextUses = Number(cSnap.data().uses ?? cSnap.data().usageCount ?? 0) + 1;
        }

        tx.update(prodRef, {
          stock: currentStock - totalQty,
          sold: currentSold + totalQty,
          updatedAt: serverTimestamp(),
        });

        if (couponRef) {
          tx.update(couponRef, { uses: nextUses, updatedAt: serverTimestamp() });
        }

        const baseOrder = {
          orderNo,
          productId: activeProduct.id,
          productName: activeProduct.name,
          productImage: activeProduct.images?.[0] || '',
          qty: totalQty,
          size: firstLine.size,
          color: firstLine.color,
          items: mergedLines,
          unitPrice: activeProduct.price,
          merchantId: activeProduct.merchantId,
          marketerId: store.uid,
          storeId: store.uid,
          productColl: activeProduct.productColl,
          shippingId: shipInfo.shippingId,
          shippingName: shipInfo.shippingName,
          governorate: effectiveGov,
          status: 'new' as const,
          trackingNo: '',
          placedAt: nowIso,
          total: financials.total,
          merchantAmount: financials.merchantAmount,
          customerName: custName.trim().slice(0, 120),
          history: [{ status: 'new' as const, at: nowIso }],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        tx.set(doc(db, 'orders', orderNo), {
          ...baseOrder,
          storeName: store.storeName,
          subtotal: financials.subtotal,
          discount: financials.discount,
          shippingFee: finalShipFee,
          shipList: shipInfo.listPrice,
          shipWaived: financials.shipWaived,
          shipExtra: financials.shipExtra,
          commission: financials.commission,
          grossCommission: financials.grossCommission,
          platformFee: financials.platformFee,
          basePrice: activeProduct.basePrice,
          markup: financials.markup,
          shipRule: store.shipMode || 'platform',
          couponCode: appliedCoupon?.code || '',
          paymentMethod,
          paymentStatus,
          customerPhone: storedPhone,
          address: custAddress.trim().slice(0, 300),
          notes: custNotes.trim().slice(0, 400),
          held: isHeld,
        });

        // merchantOrders: private store gets phone & address + held flag if subscription expired; affiliate merchant gets stripped PII
        tx.set(doc(db, 'merchantOrders', orderNo), {
          ...baseOrder,
          held: isHeld,
          ...(isOwnProduct
            ? {
                customerPhone: storedPhone,
                address: custAddress.trim().slice(0, 300),
              }
            : {}),
        });

        // Public PII-free tracking snapshot
        tx.set(doc(db, 'tracking', orderNo), {
          orderNo,
          productName: activeProduct.name,
          productImage: activeProduct.images?.[0] || '',
          qty: totalQty,
          total: financials.total,
          paymentMethod,
          paymentStatus,
          status: 'new',
          trackingNo: '',
          shippingId: shipInfo.shippingId,
          shippingName: shipInfo.shippingName,
          governorate: effectiveGov,
          ...(isOwnProduct ? { sellerId: store.uid } : {}),
          history: [{ status: 'new', at: nowIso }],
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        if (!isOwnProduct && marketerEligible && (financials.commission > 0 || financials.grossCommission > 0)) {
          tx.set(doc(db, 'commissions', orderNo), {
            orderNo,
            marketerId: store.uid,
            shippingId: shipInfo.shippingId,
            productId: activeProduct.id,
            productName: activeProduct.name,
            qty: totalQty,
            amount: financials.commission,
            grossAmount: financials.grossCommission,
            shipWaived: financials.shipWaived,
            shipExtra: financials.shipExtra,
            shipRule: store.shipMode || 'platform',
            status: 'pending',
            history: [{ status: 'pending', at: nowIso }],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      });

      if (guard.guardId) {
        void updateDoc(doc(db, 'orderGuards', guard.guardId), { orderNo }).catch(() => {});
      }

      setProducts((prev) =>
        prev.map((p) =>
          p.id === activeProduct.id ? { ...p, stock: Math.max(0, p.stock - totalQty), sold: p.sold + totalQty } : p,
        ),
      );
      setOrderSuccess({ orderNo, total: financials.total, paymentMethod });
      setCheckoutOpen(false);
      notify('تم تسجيل طلبك بنجاح');
    } catch (err) {
      if (guard.guardId) {
        void deleteDoc(doc(db, 'orderGuards', guard.guardId)).catch(() => {});
      }
      const msg = err instanceof Error ? err.message : 'تعذر إتمام الطلب';
      if (msg.includes('الكمية') || msg.includes('غير متاح') || msg.includes('الكوبون')) {
        notify(msg, 'error');
      } else {
        handleFirestoreError(err, OperationType.WRITE, 'orders');
      }
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCompleteOnlinePayment = async (orderNo: string, amount: number) => {
    if (!user) {
      notify('يرجى تسجيل الدخول لإتمام الدفع الإلكتروني', 'error');
      return;
    }
    setPayingOnline(true);
    try {
      const initRes = await fetch('/api/payment/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderNo, amount }),
      });
      const initData = await initRes.json();
      if (!initRes.ok) {
        notify(initData.error || 'تعذر بدء جلسة الدفع', 'error');
        return;
      }
      const verifyRes = await fetch('/api/payment/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: initData.sessionId,
          orderNo,
          signature: initData.signature,
        }),
      });
      const verifyData = await verifyRes.json();
      if (!verifyRes.ok || !verifyData.verified) {
        notify(verifyData.error || 'فشل تأكيد الدفع', 'error');
        return;
      }
      await updateDoc(doc(db, 'tracking', orderNo), {
        paymentStatus: 'paid',
        updatedAt: serverTimestamp(),
      });
      setTracking((prev) => (prev ? { ...prev, paymentStatus: 'paid' } : prev));
      notify(`تم تأكيد الدفع الإلكتروني بنجاح (${verifyData.reference})`);
    } catch {
      notify('تعذر الاتصال ببوابة الدفع', 'error');
    } finally {
      setPayingOnline(false);
    }
  };

  const openDirectWhatsapp = (withProduct: boolean) => {
    if (!store || !waTargetDigits) return;
    let text = `مرحباً، أتواصل معكم من متجر ${store.storeName}`;
    if (withProduct && activeProduct) {
      const itemsStr = formatItemsSummary(mergedLines);
      text += `\n\nالمنتج: ${activeProduct.name}`;
      if (itemsStr) text += `\nالتفاصيل: ${itemsStr}`;
      text += `\nالإجمالي: ${formatEGP(round2(activeProduct.price * totalQty))}`;
      text += `\nالرابط: ${getStoreUrl(marketerId, `p/${activeProduct.id}`)}`;
    }
    window.open(buildWhatsappUrl(waTargetDigits, text), '_blank', 'noopener,noreferrer');
  };

  const handleWaFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct || !store) return;
    if (!validateLineSelections()) return;
    if (!custName.trim()) {
      notify('يرجى إدخال الاسم', 'error');
      return;
    }
    if (!validatePhoneByCountry(custPhone, custCountry)) {
      notify('يرجى إدخال رقم هاتف صحيح', 'error');
      return;
    }
    if (custGov === OTHER_GOV && custOtherArea.trim().length < 2) {
      notify('يرجى كتابة اسم المحافظة أو المنطقة', 'error');
      return;
    }
    if (custAddress.trim().length < 5) {
      notify('يرجى إدخال العنوان بالتفصيل (5 أحرف على الأقل)', 'error');
      return;
    }

    const storedPhone = formatPhoneForStorage(custPhone, custCountry);
    const phoneIntl = normalizeWhatsappPhone(custPhone, custCountry);
    const altPhone = waAltPhone.trim() ? formatPhoneForStorage(waAltPhone, custCountry) : '';
    const altPhoneIntl = waAltPhone.trim() ? normalizeWhatsappPhone(waAltPhone, custCountry) : '';
    const firstLine = mergedLines[0] || { qty: totalQty, color: '', size: '' };
    const totalPrice = round2(activeProduct.price * totalQty);
    const nowIso = new Date().toISOString();

    setWaSaving(true);
    const guard = await acquireOrderGuard(storedPhone, `wa_${activeProduct.id}`, mergedLines);
    try {
      if (!guard.blocked) {
        const ref = await addDoc(collection(db, 'waOrders'), {
          status: 'new',
          sellerId: store.uid,
          storeName: store.storeName,
          channel: 'whatsapp',
          productId: activeProduct.id,
          productName: activeProduct.name,
          productImage: activeProduct.images?.[0] || '',
          qty: totalQty,
          items: mergedLines,
          color: firstLine.color,
          size: firstLine.size,
          note: custNotes.trim().slice(0, 400),
          unitPrice: activeProduct.price,
          total: totalPrice,
          customerName: custName.trim().slice(0, 120),
          customerPhone: storedPhone,
          customerPhoneIntl: phoneIntl,
          customerAltPhone: altPhone,
          customerAltPhoneIntl: altPhoneIntl,
          governorate: effectiveGov,
          address: custAddress.trim().slice(0, 300),
          placedAt: nowIso,
          createdAt: serverTimestamp(),
        });
        if (guard.guardId) {
          void updateDoc(doc(db, 'orderGuards', guard.guardId), { orderNo: ref.id, kind: 'wa' }).catch(() => {});
        }
      }
    } catch {
      if (guard.guardId) {
        void deleteDoc(doc(db, 'orderGuards', guard.guardId)).catch(() => {});
      }
    } finally {
      setWaSaving(false);
    }

    const itemsStr = formatItemsSummary(mergedLines);
    const text = [
      `مرحباً، أتواصل معكم من متجر ${store.storeName}`,
      `المنتج: ${activeProduct.name}`,
      itemsStr ? `التفاصيل: ${itemsStr}` : '',
      `الكمية: ${totalQty}`,
      `السعر الإجمالي: ${formatEGP(totalPrice)}`,
      `الاسم: ${custName.trim()}`,
      `الهاتف: ${storedPhone}`,
      altPhone ? `هاتف بديل: ${altPhone}` : '',
      `العنوان: ${effectiveGov} - ${custAddress.trim()}`,
      custNotes.trim() ? `ملاحظات: ${custNotes.trim()}` : '',
      `رابط المنتج: ${getStoreUrl(marketerId, `p/${activeProduct.id}`)}`,
    ]
      .filter(Boolean)
      .join('\n');

    setWaModalOpen(false);
    setWaStep(1);
    setWaSuccess(true);
    window.open(buildWhatsappUrl(waTargetDigits, text), '_blank', 'noopener,noreferrer');
  };

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    if (!revName.trim() || !revText.trim()) return;
    setRevSaving(true);
    try {
      const cleanName = revName.trim().slice(0, 40);
      const cleanText = revText.trim().slice(0, 500);
      const ref = await addDoc(collection(db, 'reviews'), {
        productId: activeProduct.id,
        name: cleanName,
        rating: revRating,
        text: cleanText,
        createdAt: serverTimestamp(),
      });
      setReviews((prev) => [
        {
          id: ref.id,
          productId: activeProduct.id,
          name: cleanName,
          rating: revRating,
          text: cleanText,
          createdAt: new Date(),
        },
        ...prev,
      ]);
      setRevName('');
      setRevRating(5);
      setRevText('');
      notify('شكراً لك! تم إضافة تقييمك');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reviews');
    } finally {
      setRevSaving(false);
    }
  };

  if (loadingStore) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f4ee]">
        <p className="text-sm font-medium text-[#4b5d59]">جارٍ تحميل المتجر...</p>
      </div>
    );
  }

  if (!store) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#f6f4ee]">
        <div className="max-w-md w-full bg-white border border-[#e4ded0] rounded-2xl p-8 text-center space-y-3">
          <ShoppingBag className="w-10 h-10 mx-auto text-[#6e7f7b]" />
          <h1 className="text-2xl font-bold text-[#111c1a]">المتجر غير متاح</h1>
          <p className="text-sm text-[#4b5d59]">هذا المتجر غير موجود أو لم يتم تفعيله حالياً.</p>
          <div className="pt-2">
            <a href="#/dash" className={btnSecondaryCls}>
              العودة لبوابة الشركاء
            </a>
          </div>
        </div>
      </div>
    );
  }

  const productAllImages = activeProduct
    ? Array.from(new Set([...(activeProduct.images || []), ...(activeProduct.gallery || [])])).filter(Boolean)
    : [];

  const renderPolicyParagraphs = (raw: string) => {
    const blocks = raw
      .split(/\n\s*\n/)
      .map((b) => b.trim())
      .filter(Boolean);
    return blocks.map((block, idx) => {
      const linesArr = block.split('\n');
      if (linesArr.length > 1 && linesArr[0].trim().length < 50) {
        return (
          <div key={idx} className="space-y-1.5">
            <h3 className="text-base font-bold text-[#111c1a]">{linesArr[0]}</h3>
            <p className="text-sm text-[#4b5d59] leading-relaxed whitespace-pre-line">
              {linesArr.slice(1).join('\n')}
            </p>
          </div>
        );
      }
      return (
        <p key={idx} className="text-sm text-[#4b5d59] leading-relaxed whitespace-pre-line">
          {block}
        </p>
      );
    });
  };

  return (
    <div className="min-h-screen bg-[#f6f4ee] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#e4ded0]">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-6">
          <a href={getStoreUrl(marketerId)} className="flex items-center gap-2.5 min-w-0 shrink-0">
            {store.logo ? (
              <SafeImage
                src={store.logo}
                alt={store.storeName}
                className="w-9 h-9 rounded-xl object-cover border border-[#e4ded0]"
              />
            ) : null}
            <span className="font-display text-lg font-extrabold brand-text truncate whitespace-nowrap">
              {store.storeName}
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4b5d59]">
            <a href={getStoreUrl(marketerId)} className="hover:text-[#111c1a] whitespace-nowrap shrink-0">
              المنتجات
            </a>
            <a href={getStoreUrl(marketerId, 'track')} className="hover:text-[#111c1a] whitespace-nowrap shrink-0">
              تتبع الطلب
            </a>
            <a href={getStoreUrl(marketerId, 'about')} className="hover:text-[#111c1a] whitespace-nowrap shrink-0">
              من نحن
            </a>
            <a href={getStoreUrl(marketerId, 'policies')} className="hover:text-[#111c1a] whitespace-nowrap shrink-0">
              السياسات
            </a>
          </nav>

          <button
            type="button"
            onClick={async () => {
              const res = await nativeShare(store.storeName, store.bio || store.storeName, getStoreUrl(marketerId));
              if (res === 'copied') notify('تم نسخ رابط المتجر');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#111c1a] border border-[#e4ded0] rounded-xl px-3 py-2 hover:bg-[#f6f4ee] whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>مشاركة</span>
          </button>
        </div>

        {/* Mobile sub-nav */}
        <div className="md:hidden border-t border-[#efeae0] px-4 py-2 flex items-center gap-5 text-xs font-medium text-[#4b5d59] overflow-x-auto">
          <a href={getStoreUrl(marketerId)} className="whitespace-nowrap shrink-0">
            المنتجات
          </a>
          <a href={getStoreUrl(marketerId, 'track')} className="whitespace-nowrap shrink-0">
            تتبع الطلب
          </a>
          <a href={getStoreUrl(marketerId, 'about')} className="whitespace-nowrap shrink-0">
            من نحن
          </a>
          <a href={getStoreUrl(marketerId, 'policies')} className="whitespace-nowrap shrink-0">
            السياسات
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 md:py-10 space-y-8 pb-24">
        {subRoute.page === 'home' ? (
          <>
            <section className="bg-white border border-[#e4ded0] rounded-2xl overflow-hidden">
              {store.banner ? (
                <div className="w-full aspect-[3/1] sm:h-56 md:h-64 bg-[#efeae0] overflow-hidden border-b border-[#efeae0]">
                  <SafeImage
                    src={store.banner}
                    alt={`بنر ${store.storeName}`}
                    eager
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : null}
              <div className="p-6 md:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="flex items-center gap-4 min-w-0">
                  {store.logo ? (
                    <SafeImage
                      src={store.logo}
                      alt={store.storeName}
                      className="w-16 h-16 rounded-2xl object-cover border border-[#e4ded0] shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl brand-bg text-white flex items-center justify-center font-display text-2xl font-extrabold shrink-0">
                      {store.storeName.slice(0, 1)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h1 className="text-2xl md:text-3xl font-extrabold text-[#111c1a]">{store.storeName}</h1>
                    {store.bio ? <p className="text-sm text-[#4b5d59] mt-1 max-w-xl">{store.bio}</p> : null}
                  </div>
                </div>
                <a href={getStoreUrl(marketerId, 'track')} className={`${btnSecondaryCls} w-fit`}>
                  <Truck className="w-4 h-4" />
                  <span>تتبع طلبك</span>
                </a>
              </div>
            </section>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-[#6e7f7b] absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={`${inputCls} pr-9`}
                  placeholder="ابحث عن منتج بالاسم أو التصنيف أو الوصف"
                />
              </div>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${inputCls} w-auto`}>
                <option value="all">كل التصنيفات</option>
                {categories
                  .filter((c) => c !== 'all')
                  .map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
              </select>
            </div>

            {filteredProducts.length === 0 ? (
              <EmptyState title="لا توجد منتجات معروضة حالياً" description="جرّب تغيير البحث أو التصنيف." />
            ) : (
              <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProducts.map((p, idx) => (
                  <a
                    key={p.id}
                    href={getStoreUrl(marketerId, `p/${p.id}`)}
                    className="bg-white border border-[#e4ded0] rounded-2xl overflow-hidden flex flex-col hover:-translate-y-0.5 hover:shadow-md transition-all"
                  >
                    <div className="aspect-[4/3] bg-[#efeae0] overflow-hidden relative">
                      <SafeImage
                        src={p.images?.[0]}
                        alt={p.name}
                        eager={idx < 4}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-[#6e7f7b]">
                          <span>{p.category}</span>
                          {p.sold >= 5 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#b45309]">
                              <Flame className="w-3.5 h-3.5" />
                              الأكثر مبيعاً
                            </span>
                          ) : null}
                        </div>
                        <h3 className="mt-1 text-base font-bold text-[#111c1a] line-clamp-1">{p.name}</h3>
                      </div>
                      <div className="flex items-baseline justify-between pt-2">
                        <span className="text-base font-extrabold brand-text tabular-nums">{formatEGP(p.price)}</span>
                        <span className="text-xs text-[#6e7f7b]">
                          {p.stock > 0 ? 'متوفر' : 'نفد المخزون'}
                        </span>
                      </div>
                    </div>
                  </a>
                ))}
              </section>
            )}

            {!search.trim() && store.gallery && store.gallery.length > 0 ? (
              <section className="space-y-4 pt-4">
                <h2 className="text-xl font-bold text-[#111c1a]">معرض المتجر</h2>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {store.gallery.slice(0, 10).map((url, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl overflow-hidden border border-[#e4ded0] bg-white aspect-[4/3]"
                    >
                      <SafeImage src={url} alt={`صورة ${idx + 1}`} className="w-full h-full object-cover" />
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {!search.trim() && store.videos && store.videos.length > 0 ? (
              <section className="space-y-4 pt-4">
                <h2 className="text-xl font-bold text-[#111c1a]">فيديوهات المتجر</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {store.videos.slice(0, 4).map((v, idx) => (
                    <VideoEmbed key={idx} video={v} />
                  ))}
                </div>
              </section>
            ) : null}
          </>
        ) : null}

        {subRoute.page === 'product' ? (
          activeProduct ? (
            <div className="space-y-10">
              <a
                href={getStoreUrl(marketerId)}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4b5d59] hover:text-[#111c1a]"
              >
                <ArrowRight className="w-4 h-4" />
                <span>العودة للمنتجات</span>
              </a>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                <div className="space-y-3">
                  <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[#e4ded0] bg-white">
                    <SafeImage
                      src={productAllImages[activeImageIdx] || productAllImages[0]}
                      alt={activeProduct.name}
                      eager
                      className="w-full h-full object-cover"
                    />
                  </div>
                  {productAllImages.length > 1 ? (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {productAllImages.slice(0, 12).map((img, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setActiveImageIdx(i)}
                          className={`w-16 h-16 rounded-xl overflow-hidden border-2 shrink-0 ${
                            activeImageIdx === i ? 'brand-border' : 'border-[#e4ded0]'
                          }`}
                        >
                          <SafeImage
                            src={img}
                            alt={`${activeProduct.name} ${i + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {activeProduct.videos && activeProduct.videos.length > 0 ? (
                    <div className="space-y-3 pt-3">
                      <h3 className="text-sm font-bold text-[#111c1a]">فيديوهات المنتج</h3>
                      <div className="grid grid-cols-1 gap-3">
                        {activeProduct.videos.slice(0, 4).map((v, idx) => (
                          <VideoEmbed key={idx} video={v} />
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="bg-white border border-[#e4ded0] rounded-2xl p-6 space-y-5">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6e7f7b]">
                      <span>{activeProduct.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#b45309] font-semibold">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {reviews.length > 0 ? avgRating.toFixed(1) : 'جديد'} ({reviews.length})
                      </span>
                      {activeProduct.sold >= 5 ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[#b45309] font-semibold">
                            <Flame className="w-3.5 h-3.5" />
                            الأكثر مبيعاً
                          </span>
                        </>
                      ) : null}
                    </div>
                    <h1 className="text-2xl font-extrabold text-[#111c1a]">{activeProduct.name}</h1>
                    <p className="text-2xl font-extrabold brand-text tabular-nums">
                      {formatEGP(activeProduct.price)}
                    </p>
                    <p className="text-xs text-[#6e7f7b]">
                      {activeProduct.stock > 0
                        ? `متوفر (${activeProduct.stock} قطعة) · الحد الأقصى للطلب ${maxAllowedQty} قطع`
                        : 'نفد المخزون حالياً'}
                    </p>
                  </div>

                  {/* Multi-line items selector (§7ج) */}
                  {activeProduct.stock > 0 ? (
                    <div className="space-y-3 pt-1">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-[#111c1a]">
                          اختيارات الطلب ({totalQty} قطعة)
                        </span>
                        {totalQty < maxAllowedQty && (activeProduct.colors.length > 0 || activeProduct.sizes.length > 0) ? (
                          <button
                            type="button"
                            onClick={addLine}
                            className="inline-flex items-center gap-1 text-xs font-semibold brand-text hover:underline"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            إضافة قطعة بلون/مقاس آخر
                          </button>
                        ) : null}
                      </div>

                      <div className="space-y-3">
                        {lines.map((line, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-xl bg-[#f6f4ee] border border-[#e4ded0] space-y-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-[#4b5d59]">
                                قطعة {idx + 1}
                              </span>
                              {lines.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() => removeLine(idx)}
                                  aria-label="حذف"
                                  className="text-[#b91c1c] hover:opacity-80"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ) : null}
                            </div>

                            {activeProduct.colors.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs text-[#4b5d59] ml-1">اللون:</span>
                                {activeProduct.colors.map((c) => (
                                  <button
                                    key={c}
                                    type="button"
                                    onClick={() => updateLine(idx, { color: c })}
                                    className={`px-2.5 py-1 text-xs rounded-lg border font-medium transition-colors ${
                                      line.color === c
                                        ? 'brand-bg border-transparent text-white'
                                        : 'bg-white border-[#e4ded0] text-[#111c1a] hover:bg-[#efeae0]'
                                    }`}
                                  >
                                    {c}
                                  </button>
                                ))}
                              </div>
                            ) : null}

                            {activeProduct.sizes.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs text-[#4b5d59] ml-1">المقاس:</span>
                                {activeProduct.sizes.map((s) => (
                                  <button
                                    key={s}
                                    type="button"
                                    onClick={() => updateLine(idx, { size: s })}
                                    className={`px-2.5 py-1 text-xs rounded-lg border font-medium transition-colors ${
                                      line.size === s
                                        ? 'brand-bg border-transparent text-white'
                                        : 'bg-white border-[#e4ded0] text-[#111c1a] hover:bg-[#efeae0]'
                                    }`}
                                  >
                                    {s}
                                  </button>
                                ))}
                              </div>
                            ) : null}

                            <div className="flex items-center gap-2 pt-0.5">
                              <span className="text-xs text-[#4b5d59]">الكمية:</span>
                              <div className="flex items-center bg-white border border-[#e4ded0] rounded-lg overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => updateLine(idx, { qty: line.qty - 1 })}
                                  className="px-2.5 py-1 text-sm font-bold hover:bg-[#f6f4ee]"
                                >
                                  -
                                </button>
                                <span className="px-3 py-1 text-xs font-semibold tabular-nums">
                                  {line.qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateLine(idx, { qty: line.qty + 1 })}
                                  className="px-2.5 py-1 text-sm font-bold hover:bg-[#f6f4ee]"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  <div className="space-y-2.5 pt-2">
                    <button
                      type="button"
                      disabled={activeProduct.stock <= 0}
                      onClick={() => {
                        if (validateLineSelections()) setCheckoutOpen(true);
                      }}
                      className={`${btnPrimaryCls} w-full py-3 text-base`}
                    >
                      اطلب الآن ({formatEGP(round2(activeProduct.price * (totalQty || 1)))})
                    </button>
                    {isPrivateWithWhatsapp ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (!validateLineSelections()) return;
                          if (store.waForm) {
                            setWaStep(1);
                            setWaModalOpen(true);
                          } else {
                            openDirectWhatsapp(true);
                          }
                        }}
                        className={`${btnSecondaryCls} w-full py-3 text-sm text-[#047857] border-[#a7f3d0] hover:bg-[#ecfdf5]`}
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>اطلب عبر واتساب</span>
                      </button>
                    ) : null}
                  </div>

                  {activeProduct.description ? (
                    <div className="pt-4 border-t border-[#efeae0] space-y-2">
                      <h2 className="text-sm font-bold text-[#111c1a]">وصف المنتج</h2>
                      <p className="text-sm text-[#4b5d59] leading-relaxed whitespace-pre-line">
                        {activeProduct.description}
                      </p>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Reviews */}
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-6 border-t border-[#e4ded0]">
                <div className="space-y-4">
                  <h2 className="text-xl font-bold text-[#111c1a]">تقييمات العملاء ({reviews.length})</h2>
                  {reviews.length === 0 ? (
                    <p className="text-sm text-[#6e7f7b]">كن أول من يقيّم هذا المنتج.</p>
                  ) : (
                    <div className="space-y-3">
                      {reviews.slice(0, 50).map((r) => (
                        <div key={r.id} className="bg-white border border-[#e4ded0] rounded-2xl p-4 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#111c1a]">{r.name}</span>
                            <span className="text-[#b45309] font-semibold">★ {r.rating} / 5</span>
                          </div>
                          <p className="text-sm text-[#4b5d59] leading-relaxed">{r.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <form onSubmit={handleAddReview} className="bg-white border border-[#e4ded0] rounded-2xl p-5 space-y-4 h-fit">
                  <h3 className="text-base font-bold text-[#111c1a]">أضف تقييمك</h3>
                  <Field label="الاسم (حتى 40 حرفاً)">
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={revName}
                      onChange={(e) => setRevName(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <Field label="التقييم">
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRevRating(n)}
                          className={`p-1.5 rounded-xl border ${
                            revRating >= n
                              ? 'text-[#b45309] border-[#fde68a] bg-[#fffbeb]'
                              : 'text-[#9aa8a4] border-[#e4ded0]'
                          }`}
                        >
                          <Star className={`w-5 h-5 ${revRating >= n ? 'fill-current' : ''}`} />
                        </button>
                      ))}
                    </div>
                  </Field>
                  <Field label="تعليقك (حتى 500 حرف)">
                    <textarea
                      rows={3}
                      required
                      maxLength={500}
                      value={revText}
                      onChange={(e) => setRevText(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                  <button type="submit" disabled={revSaving} className={btnPrimaryCls}>
                    {revSaving ? 'جارٍ الإرسال...' : 'نشر التقييم'}
                  </button>
                </form>
              </section>

              {/* Related */}
              {relatedProducts.length > 0 ? (
                <section className="space-y-4 pt-6 border-t border-[#e4ded0]">
                  <h2 className="text-xl font-bold text-[#111c1a]">قد يعجبك أيضاً</h2>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {relatedProducts.map((rp) => (
                      <a
                        key={rp.id}
                        href={getStoreUrl(marketerId, `p/${rp.id}`)}
                        className="bg-white border border-[#e4ded0] rounded-2xl overflow-hidden flex flex-col hover:shadow-md transition-shadow"
                      >
                        <div className="aspect-[4/3] bg-[#efeae0]">
                          <SafeImage src={rp.images?.[0]} alt={rp.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="p-3 space-y-1">
                          <h3 className="text-sm font-bold text-[#111c1a] truncate">{rp.name}</h3>
                          <p className="text-sm font-bold brand-text tabular-nums">{formatEGP(rp.price)}</p>
                        </div>
                      </a>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>
          ) : (
            <EmptyState
              title="المنتج غير موجود"
              action={
                <a href={getStoreUrl(marketerId)} className={btnSecondaryCls}>
                  العودة للمتجر
                </a>
              }
            />
          )
        ) : null}

        {subRoute.page === 'track' ? (
          <div className="max-w-2xl mx-auto space-y-6">
            <div className="bg-white border border-[#e4ded0] rounded-2xl p-6 space-y-4">
              <h1 className="text-2xl font-bold text-[#111c1a]">تتبع طلبك</h1>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void lookupOrder(trackInput);
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="text"
                  dir="ltr"
                  value={trackInput}
                  onChange={(e) => setTrackInput(e.target.value)}
                  className={`${inputCls} flex-1 min-w-[200px] font-mono`}
                  placeholder="AHXXXXXXX"
                />
                <button type="submit" className={btnPrimaryCls}>
                  بحث
                </button>
              </form>
            </div>

            {trackingSearched && !tracking ? (
              <EmptyState
                title="لم يتم العثور على الطلب"
                description="تأكد من كتابة رقم الطلب بشكل صحيح ثم حاول مجدداً."
              />
            ) : null}

            {tracking ? (
              <div className="bg-white border border-[#e4ded0] rounded-2xl p-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeae0] pb-4">
                  <div>
                    <p className="text-xs text-[#6e7f7b]">رقم الطلب</p>
                    <p className="text-xl font-extrabold font-mono text-[#111c1a]" dir="ltr">
                      {tracking.orderNo}
                    </p>
                  </div>
                  <span className="text-sm font-bold brand-text">
                    {ORDER_STATUS_LABELS[tracking.status]}
                  </span>
                </div>

                <OrderPipeline status={tracking.status} history={tracking.history} />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-[#f6f4ee] rounded-xl p-4">
                  <div>
                    <span className="text-[#6e7f7b]">المنتج: </span>
                    <span className="font-semibold text-[#111c1a]">{tracking.productName}</span>
                  </div>
                  <div>
                    <span className="text-[#6e7f7b]">الكمية: </span>
                    <span className="font-semibold text-[#111c1a] tabular-nums">{tracking.qty}</span>
                  </div>
                  <div>
                    <span className="text-[#6e7f7b]">المحافظة: </span>
                    <span className="font-semibold text-[#111c1a]">{tracking.governorate}</span>
                  </div>
                  <div>
                    <span className="text-[#6e7f7b]">الإجمالي: </span>
                    <span className="font-bold brand-text tabular-nums">{formatEGP(tracking.total)}</span>
                  </div>
                  <div>
                    <span className="text-[#6e7f7b]">شركة الشحن: </span>
                    <span className="font-semibold text-[#111c1a]">
                      {tracking.shippingName || 'توصيل المتجر'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6e7f7b]">رقم البوليصة: </span>
                    <span className="font-mono font-semibold text-[#111c1a]" dir="ltr">
                      {tracking.trackingNo || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6e7f7b]">حالة الدفع: </span>
                    <span className="font-semibold text-[#111c1a]">
                      {tracking.paymentStatus === 'paid'
                        ? 'مدفوع إلكترونياً'
                        : tracking.paymentMethod === 'online'
                          ? 'بانتظار الدفع الإلكتروني'
                          : 'الدفع عند الاستلام'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#6e7f7b]">آخر تحديث: </span>
                    <span className="font-semibold text-[#111c1a]">
                      {formatDateAr(tracking.updatedAt || tracking.createdAt)}
                    </span>
                  </div>
                </div>

                {tracking.paymentMethod === 'online' && tracking.paymentStatus === 'awaiting' ? (
                  <div className="pt-2 space-y-2">
                    {!user ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setAuthModalOpen(true)}
                          className={`${btnPrimaryCls} w-full`}
                        >
                          <CreditCard className="w-4 h-4" />
                          <span>دخول بالبريد للدفع</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void signInWithGoogle().catch((err) => notify(getAuthErrorMessage(err), 'error'))
                          }
                          className={`${btnSecondaryCls} w-full`}
                        >
                          <span>الدخول عبر Google</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={payingOnline}
                        onClick={() => void handleCompleteOnlinePayment(tracking.orderNo, tracking.total)}
                        className={`${btnPrimaryCls} w-full`}
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>
                          {payingOnline
                            ? 'جارٍ تأكيد الدفع...'
                            : `إتمام الدفع الإلكتروني (${formatEGP(tracking.total)})`}
                        </span>
                      </button>
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        {subRoute.page === 'about' ? (
          <article className="max-w-3xl mx-auto bg-white border border-[#e4ded0] rounded-2xl p-6 md:p-8 space-y-5">
            <h1 className="text-2xl font-extrabold text-[#111c1a]">من نحن — {store.storeName}</h1>
            <p className="text-sm text-[#4b5d59] leading-relaxed whitespace-pre-line">
              {store.about?.trim() ? store.about : DEFAULT_ABOUT_TEXT}
            </p>
            {store.gallery && store.gallery.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 pt-4">
                {store.gallery.slice(0, 10).map((url, i) => (
                  <div key={i} className="rounded-xl overflow-hidden border border-[#e4ded0] aspect-[4/3]">
                    <SafeImage src={url} alt={`صورة ${i + 1}`} className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            ) : null}
            {store.videos && store.videos.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                {store.videos.slice(0, 4).map((v, i) => (
                  <VideoEmbed key={i} video={v} />
                ))}
              </div>
            ) : null}
          </article>
        ) : null}

        {subRoute.page === 'policies' ? (
          <article className="max-w-3xl mx-auto bg-white border border-[#e4ded0] rounded-2xl p-6 md:p-8 space-y-6">
            <h1 className="text-2xl font-extrabold text-[#111c1a]">السياسات — {store.storeName}</h1>
            <div className="space-y-6">
              {renderPolicyParagraphs(store.policies?.trim() ? store.policies : DEFAULT_POLICIES_TEXT)}
            </div>
          </article>
        ) : null}
      </main>

      <footer className="border-t border-[#e4ded0] bg-white py-5 px-4">
        <div className="max-w-6xl mx-auto flex items-center justify-center text-xs text-[#6e7f7b] text-center">
          <span>
            جميع الحقوق محفوظة © {new Date().getFullYear()} {store.storeName}
          </span>
        </div>
      </footer>

      {/* Floating WhatsApp button for marketer stores */}
      {hasWhatsappButton ? (
        <button
          type="button"
          onClick={() => openDirectWhatsapp(subRoute.page === 'product' && Boolean(activeProduct))}
          aria-label="تواصل عبر واتساب"
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-3 rounded-full bg-[#16a34a] hover:bg-[#15803d] text-white text-sm font-bold shadow-lg transition-colors"
        >
          <MessageCircle className="w-5 h-5" />
          <span>واتساب</span>
        </button>
      ) : null}

      {/* Checkout Modal */}
      <Modal
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        title="إتمام الطلب"
        maxWidth="max-w-lg"
      >
        {activeProduct ? (
          <form onSubmit={handlePlaceOrder} className="space-y-4">
            <div className="p-3 rounded-xl bg-[#f6f4ee] border border-[#e4ded0] text-xs space-y-1">
              <p className="font-bold text-[#111c1a]">{activeProduct.name}</p>
              <p className="text-[#4b5d59]">
                {totalQty} قطعة · {formatItemsSummary(mergedLines)}
              </p>
            </div>

            <Field label="الاسم الكامل">
              <input
                type="text"
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                className={inputCls}
                placeholder="الاسم الثلاثي"
              />
            </Field>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="الدولة">
                <select
                  value={custCountry}
                  onChange={(e) => setCustCountry(e.target.value)}
                  className={inputCls}
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} (+{c.dial})
                    </option>
                  ))}
                </select>
              </Field>
              <div className="sm:col-span-2">
                <Field label="رقم الهاتف">
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={custPhone}
                    onChange={(e) => setCustPhone(e.target.value)}
                    className={inputCls}
                    placeholder={COUNTRIES.find((c) => c.code === custCountry)?.placeholder || '01012345678'}
                  />
                </Field>
              </div>
            </div>

            <Field label="المحافظة">
              <select
                value={custGov}
                onChange={(e) => setCustGov(e.target.value)}
                className={inputCls}
              >
                {GOVERNORATES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
                <option value={OTHER_GOV}>{OTHER_GOV}</option>
              </select>
            </Field>

            {custGov === OTHER_GOV ? (
              <Field label="اكتب المحافظة أو المنطقة">
                <input
                  type="text"
                  required
                  value={custOtherArea}
                  onChange={(e) => setCustOtherArea(e.target.value)}
                  className={inputCls}
                />
              </Field>
            ) : null}

            <Field label="العنوان بالتفصيل">
              <input
                type="text"
                required
                minLength={5}
                value={custAddress}
                onChange={(e) => setCustAddress(e.target.value)}
                className={inputCls}
                placeholder="الشارع، رقم العمارة، الدور، الشقة"
              />
            </Field>

            <Field label="ملاحظات (اختياري)">
              <input
                type="text"
                value={custNotes}
                onChange={(e) => setCustNotes(e.target.value)}
                className={inputCls}
              />
            </Field>

            <div className="flex gap-2 items-end">
              <div className="flex-1">
                <Field label="كود خصم (اختياري)">
                  <input
                    type="text"
                    dir="ltr"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    className={inputCls}
                    placeholder="SAVE10"
                  />
                </Field>
              </div>
              <button type="button" onClick={() => void handleApplyCoupon()} className={btnSecondaryCls}>
                تطبيق
              </button>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-[#111c1a]">طريقة الدفع</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('cod')}
                  className={`p-3 rounded-xl border text-sm font-semibold text-right ${
                    paymentMethod === 'cod'
                      ? 'brand-bg border-transparent text-white'
                      : 'bg-white border-[#e4ded0] text-[#111c1a]'
                  }`}
                >
                  الدفع عند الاستلام
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('online')}
                  className={`p-3 rounded-xl border text-sm font-semibold text-right ${
                    paymentMethod === 'online'
                      ? 'brand-bg border-transparent text-white'
                      : 'bg-white border-[#e4ded0] text-[#111c1a]'
                  }`}
                >
                  دفع إلكتروني
                </button>
              </div>
              {paymentMethod === 'online' && !user ? (
                <div className="p-3 rounded-xl bg-[#fffbeb] border border-[#fde68a] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#92400e] font-medium">
                    الدفع الإلكتروني يتطلب تسجيل الدخول لحفظ إيصال طلبك.
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="font-bold text-[#0d6e64] underline"
                    >
                      بالبريد وكلمة المرور
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void signInWithGoogle().catch((err) => notify(getAuthErrorMessage(err), 'error'))
                      }
                      className="font-bold text-[#0d6e64] underline"
                    >
                      أو عبر Google
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="p-4 rounded-xl bg-[#f6f4ee] border border-[#e4ded0] space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#4b5d59]">المجموع ({totalQty} قطعة)</span>
                <span className="tabular-nums font-semibold">{formatEGP(financials.subtotal)}</span>
              </div>
              {financials.discount > 0 ? (
                <div className="flex justify-between text-[#047857]">
                  <span>الخصم ({appliedCoupon?.code})</span>
                  <span className="tabular-nums font-semibold">-{formatEGP(financials.discount)}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span className="text-[#4b5d59]">الشحن ({shipInfo.shippingName})</span>
                <span className="tabular-nums font-semibold">
                  {finalShipFee === 0 ? 'مجاني' : formatEGP(finalShipFee)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#e4ded0] text-base font-extrabold text-[#111c1a]">
                <span>الإجمالي</span>
                <span className="tabular-nums brand-text">{formatEGP(financials.total)}</span>
              </div>
            </div>

            <button type="submit" disabled={placingOrder} className={`${btnPrimaryCls} w-full py-3`}>
              {placingOrder ? 'جارٍ تسجيل الطلب...' : 'تأكيد الطلب'}
            </button>
          </form>
        ) : null}
      </Modal>

      {/* WhatsApp 2-step Pre-Form Modal (§7ك) */}
      <Modal
        open={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        title={waStep === 1 ? 'تأكيد المنتج والاختيارات' : 'بيانات التوصيل عبر واتساب'}
        maxWidth="max-w-lg"
      >
        {activeProduct ? (
          waStep === 1 ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-[#f6f4ee] border border-[#e4ded0]">
                <SafeImage
                  src={activeProduct.images?.[0]}
                  alt={activeProduct.name}
                  className="w-16 h-16 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-bold text-[#111c1a] truncate">{activeProduct.name}</p>
                  <p className="text-xs text-[#4b5d59] mt-0.5">
                    {totalQty} قطعة · {formatItemsSummary(mergedLines)}
                  </p>
                  <p className="text-sm font-extrabold brand-text mt-1 tabular-nums">
                    {formatEGP(round2(activeProduct.price * totalQty))}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWaStep(2)}
                className={`${btnPrimaryCls} w-full py-3`}
              >
                متابعة إدخال البيانات
              </button>
            </div>
          ) : (
            <form onSubmit={handleWaFormSubmit} className="space-y-4">
              <Field label="الاسم الكامل">
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className={inputCls}
                />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Field label="الدولة">
                  <select
                    value={custCountry}
                    onChange={(e) => setCustCountry(e.target.value)}
                    className={inputCls}
                  >
                    {COUNTRIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.name} (+{c.dial})
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="sm:col-span-2">
                  <Field label="رقم الهاتف">
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      value={custPhone}
                      onChange={(e) => setCustPhone(e.target.value)}
                      className={inputCls}
                    />
                  </Field>
                </div>
              </div>
              <Field label="رقم هاتف بديل (اختياري)">
                <input
                  type="tel"
                  dir="ltr"
                  value={waAltPhone}
                  onChange={(e) => setWaAltPhone(e.target.value)}
                  className={inputCls}
                />
              </Field>
              <Field label="المحافظة">
                <select
                  value={custGov}
                  onChange={(e) => setCustGov(e.target.value)}
                  className={inputCls}
                >
                  {GOVERNORATES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                  <option value={OTHER_GOV}>{OTHER_GOV}</option>
                </select>
              </Field>
              {custGov === OTHER_GOV ? (
                <Field label="اكتب المحافظة أو المنطقة">
                  <input
                    type="text"
                    required
                    value={custOtherArea}
                    onChange={(e) => setCustOtherArea(e.target.value)}
                    className={inputCls}
                  />
                </Field>
              ) : null}
              <Field label="العنوان بالتفصيل">
                <input
                  type="text"
                  required
                  minLength={5}
                  value={custAddress}
                  onChange={(e) => setCustAddress(e.target.value)}
                  className={inputCls}
                />
              </Field>
              <Field label="ملاحظات (اختياري)">
                <input
                  type="text"
                  value={custNotes}
                  onChange={(e) => setCustNotes(e.target.value)}
                  className={inputCls}
                />
              </Field>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setWaStep(1)} className={btnSecondaryCls}>
                  رجوع
                </button>
                <button type="submit" disabled={waSaving} className={`${btnPrimaryCls} flex-1 py-3`}>
                  <MessageCircle className="w-4 h-4" />
                  <span>{waSaving ? 'جارٍ التسجيل...' : 'تأكيد وإرسال عبر واتساب'}</span>
                </button>
              </div>
            </form>
          )
        ) : null}
      </Modal>

      {/* WhatsApp confirmation modal */}
      <Modal
        open={waSuccess}
        onClose={() => setWaSuccess(false)}
        title="تم استلام طلبك"
        maxWidth="max-w-md"
      >
        <div className="text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 mx-auto text-[#047857]" />
          <p className="text-base font-bold text-[#111c1a]">
            تم استلام طلبك — انتظر مكالمة تأكيد من شركة الشحن
          </p>
          <button type="button" onClick={() => setWaSuccess(false)} className={`${btnPrimaryCls} w-full`}>
            حسناً
          </button>
        </div>
      </Modal>

      {/* Order success modal */}
      <Modal
        open={Boolean(orderSuccess)}
        onClose={() => setOrderSuccess(null)}
        title="تم تسجيل طلبك بنجاح"
        maxWidth="max-w-md"
      >
        {orderSuccess ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 mx-auto text-[#047857]" />
            <div>
              <p className="text-xs text-[#6e7f7b]">احتفظ برقم الطلب للمتابعة</p>
              <p className="mt-1 text-2xl font-extrabold font-mono text-[#111c1a]" dir="ltr">
                {orderSuccess.orderNo}
              </p>
              <p className="mt-2 text-sm text-[#4b5d59]">
                الإجمالي: <strong className="brand-text tabular-nums">{formatEGP(orderSuccess.total)}</strong>
              </p>
            </div>

            {orderSuccess.paymentMethod === 'online' ? (
              <button
                type="button"
                disabled={payingOnline}
                onClick={() => void handleCompleteOnlinePayment(orderSuccess.orderNo, orderSuccess.total)}
                className={`${btnPrimaryCls} w-full`}
              >
                <CreditCard className="w-4 h-4" />
                <span>{payingOnline ? 'جارٍ تأكيد الدفع...' : 'إتمام الدفع الإلكتروني الآن'}</span>
              </button>
            ) : null}

            <div className="flex flex-col gap-2">
              <a
                href={getStoreUrl(marketerId, `track/${orderSuccess.orderNo}`)}
                onClick={() => setOrderSuccess(null)}
                className={btnSecondaryCls}
              >
                تتبع حالة الطلب
              </a>
            </div>
          </div>
        ) : null}
      </Modal>

      <EmailAuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
