import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import type {
  GlobalSettings,
  MerchantOrder,
  Order,
  OrderLineItem,
  Profile,
  ShippingFee,
  ShippingRate,
  VideoItem,
} from '../types';
import { GOVERNORATES, ORDER_STATUS_LABELS, OTHER_GOV, formatDateAr, formatEGP, toLatinDigits } from './constants';

export function round2(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

// §7أ: salePrice = ceil(price + commission + price * feePercent / 100)
export function calculateSalePrice(price: number, commission: number, feePercent: number): number {
  const p = Math.max(0, Number(price) || 0);
  const c = Math.max(0, Number(commission) || 0);
  const pct = Math.min(50, Math.max(0, Number(feePercent) || 0));
  return Math.ceil(p + c + (p * pct) / 100);
}

// Private store salePrice = ceil(price)
export function calculatePrivateSalePrice(price: number): number {
  return Math.max(1, Math.ceil(Number(price) || 1));
}

export function getMinMarketerPrice(salePrice: number, commission: number): number {
  return Math.max(1, round2(salePrice - commission));
}

export function getMarketerDisplayedCommission(
  baseCommission: number,
  salePrice: number,
  customPrice: number,
): number {
  if (!customPrice || customPrice <= 0) return round2(baseCommission);
  const effective = Math.max(getMinMarketerPrice(salePrice, baseCommission), customPrice);
  return round2(baseCommission + (effective - salePrice));
}

export function isSubscriptionActive(subUntil: string | undefined): boolean {
  if (!subUntil) return true;
  const today = new Date().toISOString().slice(0, 10);
  return subUntil >= today;
}

export function getSubscriptionDaysLeft(subUntil: string | undefined): number | null {
  if (!subUntil) return null;
  const exp = new Date(`${subUntil}T23:59:59`);
  if (Number.isNaN(exp.getTime())) return null;
  return Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export function addDaysToSubscription(current: string, days: number): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let start = today;
  if (current) {
    const cur = new Date(`${current}T00:00:00`);
    if (!Number.isNaN(cur.getTime()) && cur.getTime() >= today.getTime()) {
      start = cur;
    }
  }
  return new Date(start.getTime() + days * 86400000).toISOString().slice(0, 10);
}

export function getYesterdayIso(): string {
  return new Date(Date.now() - 86400000).toISOString().slice(0, 10);
}

// §7ب: findShipping + applyStoreShipping
export function findShipping(
  governorate: string,
  settings: GlobalSettings,
  rates: ShippingRate[],
  adminFees: ShippingFee[],
  activeShippingIds?: Set<string>,
): { listPrice: number; shippingId: string; shippingName: string } {
  if (!governorate || governorate === OTHER_GOV) {
    return {
      listPrice: Math.max(0, round2(settings.defaultShipFee || 0)),
      shippingId: '',
      shippingName: 'توصيل المتجر',
    };
  }

  const govIdx = GOVERNORATES.indexOf(governorate);
  const adminFeeDoc = adminFees.find(
    (f) => f.governorate === governorate || (govIdx >= 0 && f.key === `gov_${govIdx}`),
  );
  const eligibleRates = rates
    .filter((r) => r.governorate === governorate && (!activeShippingIds || activeShippingIds.size === 0 || activeShippingIds.has(r.companyId)))
    .sort((a, b) => a.price - b.price);

  const cheapest = eligibleRates[0];

  if (cheapest) {
    return {
      listPrice: round2(adminFeeDoc ? adminFeeDoc.price : cheapest.price),
      shippingId: cheapest.companyId,
      shippingName: cheapest.companyName,
    };
  }

  if (adminFeeDoc) {
    return {
      listPrice: round2(adminFeeDoc.price),
      shippingId: '',
      shippingName: 'توصيل المتجر',
    };
  }

  return {
    listPrice: Math.max(0, round2(settings.defaultShipFee || 0)),
    shippingId: '',
    shippingName: 'توصيل المتجر',
  };
}

export function applyStoreShipping(
  listPrice: number,
  store: Pick<Profile, 'shipMode' | 'shipFee'> | null,
): number {
  const mode = store?.shipMode || 'platform';
  if (mode === 'free') return 0;
  if (mode === 'fixed') return Math.max(0, round2(store?.shipFee || 0));
  return Math.max(0, round2(listPrice));
}

// §7ج: Merge identical color+size lines
export function mergeOrderItems(items: OrderLineItem[]): OrderLineItem[] {
  const map = new Map<string, OrderLineItem>();
  for (const item of items) {
    const qty = Math.max(0, Math.floor(Number(item.qty) || 0));
    if (qty <= 0) continue;
    const color = (item.color || '').trim();
    const size = (item.size || '').trim();
    const key = `${color}||${size}`;
    const existing = map.get(key);
    if (existing) {
      existing.qty += qty;
    } else {
      map.set(key, { qty, color, size });
    }
  }
  return Array.from(map.values()).sort((a, b) =>
    `${a.color}|${a.size}`.localeCompare(`${b.color}|${b.size}`),
  );
}

// §7د: Exact order financials calculation
export function calculateOrderFinancials(params: {
  isOwnProduct: boolean;
  unitPrice: number;
  basePrice: number; // platform salePrice
  merchantUnitPrice: number; // merchant base price
  productCommission: number; // product commission per unit
  qty: number;
  coupon: { type: 'percent' | 'fixed'; value: number } | null;
  listShipPrice: number;
  shippingFee: number;
  marketerEligible: boolean;
}) {
  const subtotal = round2(params.unitPrice * params.qty);
  let discount = 0;
  if (params.coupon) {
    discount =
      params.coupon.type === 'percent'
        ? round2((subtotal * params.coupon.value) / 100)
        : round2(params.coupon.value);
    discount = Math.min(subtotal, Math.max(0, discount));
  }

  if (params.isOwnProduct) {
    const merchantAmount = Math.max(0, round2(subtotal - discount));
    return {
      subtotal,
      discount,
      merchantAmount,
      markup: 0,
      shipWaived: 0,
      shipExtra: 0,
      grossCommission: 0,
      commission: 0,
      platformFee: 0,
      total: Math.max(0, round2(subtotal - discount + params.shippingFee)),
    };
  }

  const merchantAmount = round2(params.merchantUnitPrice * params.qty);
  const markup = params.marketerEligible ? round2(params.unitPrice - params.basePrice) : 0;
  const baseCommission = params.marketerEligible
    ? Math.max(0, round2((params.productCommission + markup) * params.qty))
    : 0;
  const shipDiff = round2(params.listShipPrice - params.shippingFee);
  const shipWaived = params.marketerEligible
    ? Math.min(baseCommission, Math.max(0, shipDiff))
    : 0;
  const shipExtra = params.marketerEligible ? Math.max(0, -shipDiff) : 0;
  const grossCommission = params.marketerEligible ? round2(baseCommission + shipExtra) : 0;
  const commission = params.marketerEligible ? Math.max(0, round2(grossCommission - shipWaived)) : 0;
  const platformFee = round2(subtotal - merchantAmount - commission - discount);
  const total = Math.max(0, round2(subtotal - discount + params.shippingFee));

  return {
    subtotal,
    discount,
    merchantAmount,
    markup,
    shipWaived,
    shipExtra,
    grossCommission,
    commission,
    platformFee,
    total,
  };
}

// §7ز: "AH" + 7 random chars from ABCDEFGHJKMNPQRSTUVWXYZ23456789
const ORDER_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function generateOrderNo(): string {
  const bytes = new Uint8Array(7);
  crypto.getRandomValues(bytes);
  let out = 'AH';
  for (let i = 0; i < 7; i++) {
    out += ORDER_ALPHABET[bytes[i] % ORDER_ALPHABET.length];
  }
  return out;
}

// §7ح: Order duplicate fingerprint (12-hour buckets)
export async function computeOrderGuardHash(
  phone: string,
  productId: string,
  items: OrderLineItem[],
): Promise<{ bucket: number; hash: string }> {
  const digits = toLatinDigits(phone).replace(/\D/g, '');
  const merged = mergeOrderItems(items);
  const canonical = `${digits}|${productId}|${merged.map((i) => `${i.color}:${i.size}:${i.qty}`).join(',')}`;
  const bucket = Math.floor(Date.now() / (12 * 60 * 60 * 1000));
  const encoded = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest('SHA-256', encoded);
  const hash = Array.from(new Uint8Array(digest))
    .slice(0, 8)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return { bucket, hash };
}

// §10: Image compression (1080px max / 512px logo, quality 0.75, WebP fallback JPEG, keep original if larger)
export async function compressImageFile(file: File, maxDim = 1080, quality = 0.75): Promise<string> {
  const readOriginal = () =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('تعذر قراءة الصورة'));
      reader.readAsDataURL(file);
    });

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close?.();
    return readOriginal();
  }
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  let dataUrl = canvas.toDataURL('image/webp', quality);
  if (!dataUrl.startsWith('data:image/webp')) {
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  const approxCompressedBytes = Math.ceil(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4);
  if (approxCompressedBytes >= file.size && file.size <= 350_000) {
    return readOriginal();
  }
  return dataUrl;
}

// §10: Video link detection & embed URL
export function parseVideoItem(rawUrl: string): {
  kind: VideoItem['kind'];
  embedUrl: string | null;
  vertical?: boolean;
} {
  const url = rawUrl.trim();
  if (!url) return { kind: 'link', embedUrl: null };
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/shorts/')[1]?.split('/')[0];
        if (id) return { kind: 'youtube_shorts', embedUrl: `https://www.youtube.com/embed/${id}`, vertical: true };
      }
      if (host.includes('youtu.be')) {
        const id = u.pathname.slice(1).split('/')[0];
        if (id) return { kind: 'youtube', embedUrl: `https://www.youtube.com/embed/${id}` };
      }
      const id = u.searchParams.get('v');
      if (id) return { kind: 'youtube', embedUrl: `https://www.youtube.com/embed/${id}` };
    }
    if (host.includes('vimeo.com')) {
      const id = u.pathname.split('/').filter(Boolean).pop();
      if (id && /^\d+$/.test(id)) return { kind: 'vimeo', embedUrl: `https://player.vimeo.com/video/${id}` };
    }
    if (host.includes('tiktok.com')) {
      return { kind: 'tiktok', embedUrl: null, vertical: true };
    }
    if (host.includes('instagram.com')) {
      return { kind: 'instagram', embedUrl: null };
    }
    if (host.includes('facebook.com') || host.includes('fb.watch')) {
      return { kind: 'facebook', embedUrl: null };
    }
    if (/\.(mp4|webm|mov)(\?.*)?$/i.test(u.pathname)) {
      return { kind: 'video', embedUrl: u.href };
    }
  } catch {
    return { kind: 'link', embedUrl: null };
  }
  return { kind: 'link', embedUrl: null };
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export async function nativeShare(title: string, text: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch {
      // fall through
    }
  }
  const ok = await copyToClipboard(url);
  return ok ? 'copied' : 'failed';
}

export function buildWhatsappUrl(phoneDigits: string, text: string): string {
  const clean = toLatinDigits(phoneDigits).replace(/\D/g, '');
  const encoded = encodeURIComponent(text);
  return clean ? `https://wa.me/${clean}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildSafeUrl(url: string): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/')) return trimmed;
  if (trimmed.startsWith('data:image/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.href;
  } catch {
    return '';
  }
  return '';
}

export function formatOrderCopyText(order: Order | MerchantOrder, includePrivatePii = true): string {
  const isFull = includePrivatePii && Boolean(order.customerPhone);
  const variantLines =
    order.items && order.items.length > 0
      ? order.items.map((i) => `${i.qty}× ${[i.color, i.size].filter(Boolean).join(' / ') || 'عادي'}`).join(' | ')
      : [order.color, order.size].filter(Boolean).join(' / ');
  const lines = [
    `طلب رقم: ${order.orderNo}`,
    `الحالة: ${ORDER_STATUS_LABELS[order.status]}`,
    `المنتج: ${order.productName}${variantLines ? ` (${variantLines})` : ''}`,
    `الكمية: ${order.qty}`,
    `الإجمالي: ${formatEGP(order.total)}`,
    `العميل: ${order.customerName}`,
    `المحافظة: ${order.governorate}`,
  ];
  if (isFull && order.customerPhone) lines.push(`الهاتف: ${order.customerPhone}`);
  if (isFull && order.address) lines.push(`العنوان: ${order.address}`);
  if (order.shippingName) lines.push(`شركة الشحن: ${order.shippingName}`);
  if (order.trackingNo) lines.push(`رقم التتبع: ${order.trackingNo}`);
  return lines.join('\n');
}

export async function exportOrderPdf(order: Order | MerchantOrder, includePrivatePii = true): Promise<void> {
  const container = document.createElement('div');
  container.dir = 'rtl';
  container.style.position = 'fixed';
  container.style.top = '-10000px';
  container.style.right = '0';
  container.style.width = '760px';
  container.style.padding = '36px';
  container.style.backgroundColor = '#ffffff';
  container.style.color = '#111c1a';
  container.style.fontFamily = '"Tajawal", "Changa", sans-serif';

  const isFull = includePrivatePii && Boolean(order.customerPhone);
  const buildRow = (label: string, value: string) => {
    const tr = document.createElement('tr');
    const td1 = document.createElement('td');
    td1.textContent = label;
    td1.style.padding = '10px 12px';
    td1.style.borderBottom = '1px solid #e4ded0';
    td1.style.color = '#4b5d59';
    td1.style.width = '36%';
    const td2 = document.createElement('td');
    td2.textContent = value;
    td2.style.padding = '10px 12px';
    td2.style.borderBottom = '1px solid #e4ded0';
    td2.style.fontWeight = '700';
    tr.appendChild(td1);
    tr.appendChild(td2);
    return tr;
  };

  const header = document.createElement('div');
  header.style.display = 'flex';
  header.style.justifyContent = 'space-between';
  header.style.alignItems = 'center';
  header.style.paddingBottom = '16px';
  header.style.marginBottom = '24px';
  header.style.borderBottom = '2px solid #0d6e64';

  const title = document.createElement('div');
  title.textContent = 'Affiliate Hub — فاتورة طلب';
  title.style.fontSize = '22px';
  title.style.fontWeight = '700';
  title.style.color = '#0d6e64';

  const orderTag = document.createElement('div');
  orderTag.textContent = order.orderNo;
  orderTag.style.fontSize = '16px';
  orderTag.style.fontWeight = '700';
  orderTag.style.direction = 'ltr';

  header.appendChild(title);
  header.appendChild(orderTag);

  const table = document.createElement('table');
  table.style.width = '100%';
  table.style.borderCollapse = 'collapse';
  table.style.fontSize = '14px';

  const variantDesc =
    order.items && order.items.length > 0
      ? order.items.map((i) => `${i.qty}× ${[i.color, i.size].filter(Boolean).join('/') || 'قياسي'}`).join(' | ')
      : [order.color, order.size].filter(Boolean).join(' / ');

  table.appendChild(buildRow('تاريخ الطلب', formatDateAr(order.placedAt || order.createdAt)));
  table.appendChild(buildRow('حالة الطلب', ORDER_STATUS_LABELS[order.status]));
  table.appendChild(buildRow('المنتج', `${order.productName}${variantDesc ? ` — ${variantDesc}` : ''}`));
  table.appendChild(buildRow('إجمالي القطع', String(order.qty)));
  table.appendChild(buildRow('اسم العميل', order.customerName));
  table.appendChild(buildRow('المحافظة', order.governorate));
  if (isFull && order.customerPhone) table.appendChild(buildRow('رقم الهاتف', order.customerPhone));
  if (isFull && order.address) table.appendChild(buildRow('العنوان', order.address));
  table.appendChild(buildRow('شركة الشحن', order.shippingName || 'توصيل المتجر'));
  table.appendChild(buildRow('رقم التتبع', order.trackingNo || '—'));
  table.appendChild(buildRow('الإجمالي', formatEGP(order.total)));

  container.appendChild(header);
  container.appendChild(table);
  document.body.appendChild(container);

  try {
    const dataUrl = await toPng(container, { cacheBust: true, pixelRatio: 2 });
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const imgWidth = pageWidth - 60;
    const imgHeight = (container.offsetHeight * imgWidth) / container.offsetWidth;
    pdf.addImage(dataUrl, 'PNG', 30, 36, imgWidth, imgHeight);
    pdf.save(`${order.orderNo}.pdf`);
  } finally {
    document.body.removeChild(container);
  }
}

export function getStoreUrl(marketerId: string, subPath = ''): string {
  const base = `${window.location.origin}${window.location.pathname}#/s/${marketerId}`;
  return subPath ? `${base}/${subPath.replace(/^\//, '')}` : base;
}

export function getPartnerSignupUrl(): string {
  return `${window.location.origin}${window.location.pathname}#/dash`;
}

export function saveLastStore(marketerId: string): void {
  try {
    localStorage.setItem('affiliate_hub_last_store', marketerId);
  } catch {
    // ignore
  }
}

export function getLastStore(): string {
  try {
    return localStorage.getItem('affiliate_hub_last_store') || '';
  } catch {
    return '';
  }
}
