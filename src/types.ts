export type UserRole = 'admin' | 'merchant' | 'marketer' | 'shipping';
export type AccountStatus = 'pending' | 'approved' | 'rejected' | 'blocked';
export type StoreMode = 'affiliate' | 'private';
export type ShipMode = 'platform' | 'fixed' | 'free';
export type ProductStatus = 'pending' | 'approved' | 'rejected';
export type StoreProductStatus = 'active' | 'hidden';
export type OrderStatus = 'new' | 'received' | 'shipping' | 'delivered' | 'cancelled' | 'returned';
export type PaymentMethod = 'cod' | 'online';
export type PaymentStatus = 'cod' | 'awaiting' | 'paid' | 'unpaid' | 'pending';
export type CommissionStatus = 'pending' | 'earned' | 'cancelled';
export type WithdrawalStatus = 'pending' | 'approved' | 'paid' | 'rejected';
export type WithdrawalMethod = 'vodafone' | 'instapay' | 'bank' | 'paypal';

export interface VideoItem {
  url: string;
  kind?: 'youtube' | 'youtube_shorts' | 'vimeo' | 'tiktok' | 'instagram' | 'facebook' | 'video' | 'link';
}

export interface OrderLineItem {
  qty: number;
  color: string;
  size: string;
}

export interface GlobalSettings {
  feePercent: number;
  minWithdraw: number;
  defaultShipFee: number;
  siteName?: string;
  siteLogo?: string;
  brandColor?: string;
  heroEyebrow?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImage?: string;
  footerText?: string;
  supportWhatsapp?: string;
  supportEmail?: string;
}

export interface Profile {
  id?: string;
  uid: string;
  userId?: string;
  role: UserRole;
  status: AccountStatus;
  name: string;
  storeName: string;
  bio: string;
  color: string;
  logo: string;
  banner?: string;
  visits: number;
  clicks: number;
  storeMode: StoreMode;
  subUntil: string;
  about: string;
  policies: string;
  gallery: string[];
  videos: VideoItem[];
  shipMode: ShipMode;
  shipFee: number;
  whatsapp: string;
  waCountry: string;
  waForm: boolean;
  waEnabled?: boolean;
  // Backwards-compatible aliases
  subscriptionExpiresAt?: string;
  aboutText?: string;
  policiesText?: string;
  whatsappNumber?: string;
  whatsappCountry?: string;
  whatsappEnabled?: boolean;
  whatsappPreForm?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdBy?: string;
}

export interface PartnerContact {
  uid: string;
  userId?: string;
  name: string;
  phone: string;
  countryCode?: string;
  email: string;
  emailVerified: boolean;
  role?: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CatalogProduct {
  id: string;
  merchantId: string;
  merchantName?: string;
  name: string;
  description: string;
  category: string;
  price: number;
  basePrice?: number;
  commission: number;
  salePrice: number;
  stock: number;
  sold: number;
  salesCount?: number;
  sizes: string[];
  colors: string[];
  images: string[];
  gallery: string[];
  videos: VideoItem[];
  status: ProductStatus;
  rejectReason?: string;
  blockedMarketers: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreProduct {
  id: string;
  sellerId: string;
  marketerId?: string;
  name: string;
  description: string;
  category: string;
  price: number;
  salePrice: number;
  stock: number;
  sold: number;
  salesCount?: number;
  sizes: string[];
  colors: string[];
  images: string[];
  gallery: string[];
  videos: VideoItem[];
  status: StoreProductStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductRequest {
  id: string;
  type: 'edit' | 'delete';
  productId: string;
  productName: string;
  merchantId: string;
  changes: Record<string, unknown>;
  previousValues?: Record<string, unknown>;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected';
  history?: { status: string; at: string }[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreItem {
  id: string;
  marketerId: string;
  productId: string;
  price: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UnifiedStoreProduct {
  id: string;
  productColl: 'products' | 'storeProducts';
  marketerId: string;
  merchantId: string;
  merchantName: string;
  name: string;
  description: string;
  category: string;
  price: number; // unit display price (marketer custom or platform salePrice)
  merchantPrice: number; // merchant base price
  basePrice: number; // platform salePrice
  commission: number; // base product commission per unit
  effectiveCommission: number; // includes markup
  markup: number;
  stock: number;
  sold: number;
  sizes: string[];
  colors: string[];
  images: string[];
  gallery: string[];
  videos: VideoItem[];
}

export interface Review {
  id: string;
  productId: string;
  name: string;
  rating: number;
  text: string;
  createdAt?: unknown;
}

export interface ShippingRate {
  id: string;
  companyId: string;
  companyName: string;
  governorate: string;
  govIndex: number;
  price: number;
  updatedAt?: unknown;
}

export interface ShippingFee {
  id: string;
  governorate: string;
  price: number;
  key: string;
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  active: boolean;
  uses: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Order {
  id: string;
  orderNo: string;
  productId: string;
  productName: string;
  productImage: string;
  qty: number;
  size: string;
  color: string;
  items: OrderLineItem[];
  unitPrice: number;
  merchantId: string;
  marketerId: string;
  storeId: string;
  storeName?: string;
  productColl: 'products' | 'storeProducts';
  shippingId: string;
  shippingName: string;
  governorate: string;
  status: OrderStatus;
  trackingNo: string;
  placedAt: string;
  subtotal: number;
  discount: number;
  shippingFee: number;
  shipList: number;
  shipWaived: number;
  shipExtra: number;
  total: number;
  merchantAmount: number;
  commission: number;
  grossCommission: number;
  platformFee: number;
  basePrice: number;
  markup: number;
  shipRule: ShipMode;
  couponCode: string;
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  customerName: string;
  customerPhone: string;
  address: string;
  held?: boolean;
  history?: { status: OrderStatus; at: string }[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MerchantOrder {
  id: string;
  orderNo: string;
  productId: string;
  productName: string;
  productImage: string;
  qty: number;
  size: string;
  color: string;
  items: OrderLineItem[];
  unitPrice: number;
  merchantId: string;
  marketerId: string;
  storeId: string;
  productColl: 'products' | 'storeProducts';
  shippingId: string;
  shippingName: string;
  governorate: string;
  status: OrderStatus;
  trackingNo: string;
  placedAt: string;
  total: number;
  merchantAmount: number;
  customerName: string;
  customerPhone?: string;
  address?: string;
  held: boolean;
  history?: { status: OrderStatus; at: string }[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TrackingDoc {
  orderNo: string;
  productName: string;
  productImage: string;
  qty: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  trackingNo: string;
  shippingId: string;
  shippingName: string;
  governorate: string;
  sellerId?: string;
  history: { status: OrderStatus; at: string }[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Commission {
  id: string;
  orderNo: string;
  marketerId: string;
  shippingId: string;
  productId: string;
  productName: string;
  qty: number;
  amount: number;
  grossAmount: number;
  shipWaived: number;
  shipExtra: number;
  shipRule: ShipMode;
  status: CommissionStatus;
  history?: { status: CommissionStatus; at: string }[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Withdrawal {
  id: string;
  userId: string;
  userName: string;
  role: UserRole;
  amount: number;
  method: WithdrawalMethod;
  methodLabel: string;
  account: string;
  status: WithdrawalStatus;
  history?: { status: WithdrawalStatus; at: string }[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WaOrder {
  id: string;
  status: 'new' | 'done' | 'cancelled';
  sellerId: string;
  storeName: string;
  channel: 'whatsapp';
  productId: string;
  productName: string;
  productImage: string;
  qty: number;
  items: OrderLineItem[];
  color: string;
  size: string;
  note: string;
  unitPrice: number;
  total: number;
  customerName: string;
  customerPhone: string;
  customerPhoneIntl: string;
  customerAltPhone?: string;
  customerAltPhoneIntl?: string;
  governorate: string;
  address: string;
  placedAt: string;
  createdAt?: unknown;
}

export interface OrderMessage {
  id: string;
  orderNo: string;
  marketerId: string;
  senderRole: 'admin' | 'marketer';
  senderName: string;
  senderId: string;
  text: string;
  createdAt?: unknown;
}
