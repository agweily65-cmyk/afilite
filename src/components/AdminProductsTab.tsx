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
  updateDoc,
} from 'firebase/firestore';
import { Eye, EyeOff, Pencil, Plus, Search, ShieldBan, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { CATEGORIES, PRODUCT_STATUS_LABELS, formatEGP, formatNumber } from '../lib/constants';
import { calculatePrivateSalePrice, calculateSalePrice } from '../lib/utils';
import type { CatalogProduct, ProductStatus, Profile, StoreProduct } from '../types';
import { ProductFormModal, type ProductFormValues } from './ProductFormModal';
import {
  ConfirmDialog,
  EmptyState,
  SafeImage,
  StatusText,
  btnDangerCls,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  useToast,
} from './ui';

export function AdminProductsTab({
  catalogProducts,
  profiles,
  onBlockMarketers,
}: {
  catalogProducts: CatalogProduct[];
  profiles: Profile[];
  onBlockMarketers: (prod: CatalogProduct) => void;
}) {
  const { user, settings } = useAuth();
  const { notify } = useToast();

  const [section, setSection] = useState<'catalog' | 'private'>('catalog');
  const [privateProducts, setPrivateProducts] = useState<StoreProduct[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [catFilter, setCatFilter] = useState('all');

  const [addCatalogOpen, setAddCatalogOpen] = useState(false);
  const [editCatalog, setEditCatalog] = useState<CatalogProduct | null>(null);
  const [editPrivate, setEditPrivate] = useState<StoreProduct | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ coll: 'products' | 'storeProducts'; id: string; name: string } | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'storeProducts'), limit(300)),
      (snap) => setPrivateProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StoreProduct, 'id'>) }))),
      (e) => handleFirestoreError(e, OperationType.LIST, 'storeProducts'),
    );
    return () => unsub();
  }, []);

  const profileMap = useMemo(() => {
    const map = new Map<string, Profile>();
    profiles.forEach((p) => map.set(p.uid, p));
    return map;
  }, [profiles]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalogProducts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (!q) return true;
      const merchant = profileMap.get(p.merchantId)?.storeName || p.merchantName || '';
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        merchant.toLowerCase().includes(q)
      );
    });
  }, [catalogProducts, search, statusFilter, catFilter, profileMap]);

  const filteredPrivate = useMemo(() => {
    const q = search.trim().toLowerCase();
    return privateProducts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (!q) return true;
      const seller = profileMap.get(p.sellerId)?.storeName || '';
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        seller.toLowerCase().includes(q)
      );
    });
  }, [privateProducts, search, statusFilter, catFilter, profileMap]);

  const handleAddCatalogProduct = async (values: ProductFormValues) => {
    if (!user) return;
    const salePrice = calculateSalePrice(values.price, values.commission, settings.feePercent);
    await addDoc(collection(db, 'products'), {
      merchantId: user.uid,
      merchantName: settings.siteName || 'الإدارة',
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
      status: 'approved',
      rejectReason: '',
      blockedMarketers: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    notify('تم إضافة المنتج ونشره في الكتالوج مباشرة');
  };

  const handleSaveCatalogEdit = async (values: ProductFormValues) => {
    if (!editCatalog) return;
    const salePrice = calculateSalePrice(values.price, values.commission, settings.feePercent);
    await updateDoc(doc(db, 'products', editCatalog.id), {
      name: values.name,
      category: values.category,
      description: values.description,
      price: values.price,
      commission: values.commission,
      salePrice,
      stock: values.stock,
      sizes: values.sizes,
      colors: values.colors,
      images: values.images,
      gallery: values.gallery,
      videos: values.videos,
      updatedAt: serverTimestamp(),
    });
    setEditCatalog(null);
    notify('تم تعديل المنتج بنجاح');
  };

  const handleSavePrivateEdit = async (values: ProductFormValues) => {
    if (!editPrivate) return;
    const salePrice = calculatePrivateSalePrice(values.price);
    await updateDoc(doc(db, 'storeProducts', editPrivate.id), {
      name: values.name,
      category: values.category,
      description: values.description,
      price: values.price,
      salePrice,
      stock: values.stock,
      sizes: values.sizes,
      colors: values.colors,
      images: values.images,
      gallery: values.gallery,
      videos: values.videos,
      status: values.status || 'active',
      updatedAt: serverTimestamp(),
    });
    setEditPrivate(null);
    notify('تم تعديل منتج المتجر الخاص بنجاح');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111c1a]">إدارة جميع المنتجات</h1>
          <p className="text-sm text-[#4b5d59] mt-1">
            تعديل كامل أو إضافة أو إخفاء أو حذف أي منتج في الكتالوج أو المتاجر الخاصة.
          </p>
        </div>
        <button type="button" onClick={() => setAddCatalogOpen(true)} className={btnPrimaryCls}>
          <Plus className="w-4 h-4" />
          <span>إضافة منتج للكتالوج</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-[#e4ded0] pb-3">
        <button
          type="button"
          onClick={() => {
            setSection('catalog');
            setStatusFilter('all');
          }}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            section === 'catalog'
              ? 'brand-bg text-white'
              : 'bg-white border border-[#e4ded0] text-[#4b5d59] hover:bg-[#f6f4ee]'
          }`}
        >
          منتجات الكتالوج ({catalogProducts.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setSection('private');
            setStatusFilter('all');
          }}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            section === 'private'
              ? 'brand-bg text-white'
              : 'bg-white border border-[#e4ded0] text-[#4b5d59] hover:bg-[#f6f4ee]'
          }`}
        >
          منتجات المتاجر الخاصة ({privateProducts.length})
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[#6e7f7b] absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} pr-9`}
            placeholder="بحث باسم المنتج أو التاجر أو التصنيف..."
          />
        </div>
        <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className={`${inputCls} w-auto`}>
          <option value="all">كل التصنيفات</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${inputCls} w-auto`}>
          <option value="all">كل الحالات</option>
          {section === 'catalog' ? (
            <>
              <option value="approved">منشور</option>
              <option value="pending">بانتظار الموافقة</option>
              <option value="rejected">مرفوض</option>
            </>
          ) : (
            <>
              <option value="active">ظاهر</option>
              <option value="hidden">مخفي</option>
            </>
          )}
        </select>
      </div>

      {section === 'catalog' ? (
        filteredCatalog.length === 0 ? (
          <EmptyState title="لا توجد منتجات مطابقة" />
        ) : (
          <div className="bg-white border border-[#e4ded0] rounded-2xl overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="border-b border-[#e4ded0] bg-[#fbfaf6] text-[#4b5d59]">
                <tr>
                  <th className="py-3 px-4 font-semibold">المنتج</th>
                  <th className="py-3 px-4 font-semibold">التاجر</th>
                  <th className="py-3 px-4 font-semibold">السعر / العمولة</th>
                  <th className="py-3 px-4 font-semibold">سعر البيع</th>
                  <th className="py-3 px-4 font-semibold">المخزون / المبيعات</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                  <th className="py-3 px-4 font-semibold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efeae0]">
                {filteredCatalog.map((prod) => (
                  <tr key={prod.id} className="hover:bg-[#fbfaf6]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[180px]">
                        <SafeImage
                          src={prod.images?.[0]}
                          alt={prod.name}
                          className="w-11 h-11 rounded-xl object-cover border border-[#e4ded0] shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-[#111c1a] truncate">{prod.name}</p>
                          <p className="text-xs text-[#6e7f7b]">{prod.category}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#4b5d59]">
                      {profileMap.get(prod.merchantId)?.storeName || prod.merchantName || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      <div>تاجر: {formatEGP(prod.price)}</div>
                      <div className="text-[#047857] font-semibold">عمولة: {formatEGP(prod.commission)}</div>
                    </td>
                    <td className="py-3 px-4 font-bold brand-text tabular-nums">{formatEGP(prod.salePrice)}</td>
                    <td className="py-3 px-4 text-xs tabular-nums">
                      <div>مخزون: {formatNumber(prod.stock)}</div>
                      <div className="text-[#6e7f7b]">مباع: {formatNumber(prod.sold ?? prod.salesCount ?? 0)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={prod.status}
                        onChange={async (e) => {
                          const next = e.target.value as ProductStatus;
                          await updateDoc(doc(db, 'products', prod.id), {
                            status: next,
                            ...(next === 'approved'
                              ? { salePrice: calculateSalePrice(prod.price, prod.commission, settings.feePercent) }
                              : {}),
                            updatedAt: serverTimestamp(),
                          });
                          notify(`تم تحديث حالة "${prod.name}" إلى ${PRODUCT_STATUS_LABELS[next]}`);
                        }}
                        className="text-xs border border-[#e4ded0] rounded-lg px-2 py-1.5 bg-white font-semibold"
                      >
                        <option value="approved">منشور</option>
                        <option value="pending">بانتظار الموافقة</option>
                        <option value="rejected">مرفوض</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditCatalog(prod)}
                          className={`${btnSecondaryCls} py-1.5 px-2.5 text-xs`}
                          title="تعديل"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onBlockMarketers(prod)}
                          className={`${btnSecondaryCls} py-1.5 px-2.5 text-xs`}
                          title="حجب عن مسوّقين"
                        >
                          <ShieldBan className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ coll: 'products', id: prod.id, name: prod.name })}
                          className={`${btnDangerCls} py-1.5 px-2.5 text-xs`}
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : filteredPrivate.length === 0 ? (
        <EmptyState title="لا توجد منتجات متاجر خاصة مطابقة" />
      ) : (
        <div className="bg-white border border-[#e4ded0] rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="border-b border-[#e4ded0] bg-[#fbfaf6] text-[#4b5d59]">
              <tr>
                <th className="py-3 px-4 font-semibold">المنتج</th>
                <th className="py-3 px-4 font-semibold">المتجر</th>
                <th className="py-3 px-4 font-semibold">السعر</th>
                <th className="py-3 px-4 font-semibold">المخزون</th>
                <th className="py-3 px-4 font-semibold">الحالة</th>
                <th className="py-3 px-4 font-semibold">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efeae0]">
              {filteredPrivate.map((sp) => (
                <tr key={sp.id} className="hover:bg-[#fbfaf6]">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3 min-w-[180px]">
                      <SafeImage
                        src={sp.images?.[0]}
                        alt={sp.name}
                        className="w-11 h-11 rounded-xl object-cover border border-[#e4ded0] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-bold text-[#111c1a] truncate">{sp.name}</p>
                        <p className="text-xs text-[#6e7f7b]">{sp.category}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#4b5d59]">
                    {profileMap.get(sp.sellerId)?.storeName || '—'}
                  </td>
                  <td className="py-3 px-4 font-bold brand-text tabular-nums">{formatEGP(sp.price)}</td>
                  <td className="py-3 px-4 text-xs tabular-nums">{formatNumber(sp.stock)}</td>
                  <td className="py-3 px-4">
                    <StatusText
                      label={sp.status === 'active' ? 'ظاهر' : 'مخفي'}
                      tone={sp.status === 'active' ? 'success' : 'neutral'}
                    />
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditPrivate(sp)}
                        className={`${btnSecondaryCls} py-1.5 px-2.5 text-xs`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>تعديل</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = sp.status === 'active' ? 'hidden' : 'active';
                          await updateDoc(doc(db, 'storeProducts', sp.id), { status: next, updatedAt: serverTimestamp() });
                          notify(next === 'active' ? 'تم إظهار المنتج' : 'تم إخفاء المنتج');
                        }}
                        className={`${btnSecondaryCls} py-1.5 px-2.5 text-xs`}
                        title={sp.status === 'active' ? 'إخفاء' : 'إظهار'}
                      >
                        {sp.status === 'active' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ coll: 'storeProducts', id: sp.id, name: sp.name })}
                        className={`${btnDangerCls} py-1.5 px-2.5 text-xs`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ProductFormModal
        open={addCatalogOpen}
        onClose={() => setAddCatalogOpen(false)}
        title="إضافة منتج جديد للكتالوج"
        mode="merchant"
        feePercent={settings.feePercent}
        onSubmit={handleAddCatalogProduct}
      />

      {editCatalog ? (
        <ProductFormModal
          open={Boolean(editCatalog)}
          onClose={() => setEditCatalog(null)}
          title={`تعديل المنتج: ${editCatalog.name}`}
          mode="merchant"
          feePercent={settings.feePercent}
          initial={{
            name: editCatalog.name,
            category: editCatalog.category,
            description: editCatalog.description,
            price: editCatalog.price,
            commission: editCatalog.commission,
            stock: editCatalog.stock,
            sizes: editCatalog.sizes,
            colors: editCatalog.colors,
            images: editCatalog.images,
            gallery: editCatalog.gallery,
            videos: editCatalog.videos,
          }}
          onSubmit={handleSaveCatalogEdit}
        />
      ) : null}

      {editPrivate ? (
        <ProductFormModal
          open={Boolean(editPrivate)}
          onClose={() => setEditPrivate(null)}
          title={`تعديل منتج متجر خاص: ${editPrivate.name}`}
          mode="private"
          initial={{
            name: editPrivate.name,
            category: editPrivate.category,
            description: editPrivate.description,
            price: editPrivate.price,
            stock: editPrivate.stock,
            sizes: editPrivate.sizes,
            colors: editPrivate.colors,
            images: editPrivate.images,
            gallery: editPrivate.gallery,
            videos: editPrivate.videos,
            status: editPrivate.status,
          }}
          onSubmit={handleSavePrivateEdit}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="حذف المنتج نهائياً"
        message={`هل تريد حذف "${deleteTarget?.name || ''}" نهائياً من قاعدة البيانات؟`}
        confirmLabel="حذف نهائي"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteDoc(doc(db, deleteTarget.coll, deleteTarget.id));
          setDeleteTarget(null);
          notify('تم حذف المنتج نهائياً');
        }}
      />
    </div>
  );
}
