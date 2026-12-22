import type {
  AccountStatus,
  CommissionStatus,
  OrderStatus,
  ProductStatus,
  UserRole,
  WithdrawalMethod,
  WithdrawalStatus,
} from '../types';

export const ADMIN_EMAIL = 'agweily65@gmail.com';
export const HERO_IMAGE = '/src/assets/images/hero_affiliate_hub_1797828709794.jpg';

// Exact 27 Egyptian Governorates order (§9)
export const GOVERNORATES: string[] = [
  'القاهرة',
  'الجيزة',
  'الإسكندرية',
  'القليوبية',
  'الشرقية',
  'الدقهلية',
  'الغربية',
  'المنوفية',
  'البحيرة',
  'كفر الشيخ',
  'دمياط',
  'بورسعيد',
  'الإسماعيلية',
  'السويس',
  'الفيوم',
  'بني سويف',
  'المنيا',
  'أسيوط',
  'سوهاج',
  'قنا',
  'الأقصر',
  'أسوان',
  'البحر الأحمر',
  'الوادي الجديد',
  'مطروح',
  'شمال سيناء',
  'جنوب سيناء',
];

export const OTHER_GOV = 'محافظة أخرى';

// Exact categories (§9)
export const CATEGORIES: string[] = [
  'ملابس',
  'أحذية',
  'إلكترونيات',
  'تجميل وعناية',
  'منزل ومطبخ',
  'إكسسوارات',
  'أطفال',
  'رياضة',
  'أخرى',
];

// Exact store colors (§9)
export const COLOR_PRESETS: string[] = [
  '#0d6e64',
  '#f59e0b',
  '#e11d48',
  '#7c3aed',
  '#2563eb',
  '#0f172a',
  '#db2777',
  '#16a34a',
];

export interface CountryOption {
  code: string;
  dial: string;
  name: string;
  regex: RegExp;
  placeholder: string;
  isLocalEgypt?: boolean;
}

// 18 Arab countries (§10)
export const COUNTRIES: CountryOption[] = [
  { code: 'EG', dial: '20', name: 'مصر', regex: /^0?1[0125]\d{8}$/, placeholder: '01012345678', isLocalEgypt: true },
  { code: 'SA', dial: '966', name: 'السعودية', regex: /^0?5\d{8}$/, placeholder: '0512345678' },
  { code: 'AE', dial: '971', name: 'الإمارات', regex: /^0?5\d{8}$/, placeholder: '0501234567' },
  { code: 'KW', dial: '965', name: 'الكويت', regex: /^[569]\d{7}$/, placeholder: '51234567' },
  { code: 'QA', dial: '974', name: 'قطر', regex: /^[3567]\d{7}$/, placeholder: '51234567' },
  { code: 'BH', dial: '973', name: 'البحرين', regex: /^[36]\d{7}$/, placeholder: '31234567' },
  { code: 'OM', dial: '968', name: 'عُمان', regex: /^[79]\d{7}$/, placeholder: '91234567' },
  { code: 'JO', dial: '962', name: 'الأردن', regex: /^0?7[789]\d{7}$/, placeholder: '0791234567' },
  { code: 'LB', dial: '961', name: 'لبنان', regex: /^0?[378]\d{6,7}$/, placeholder: '70123456' },
  { code: 'PS', dial: '970', name: 'فلسطين', regex: /^0?5[69]\d{7}$/, placeholder: '0591234567' },
  { code: 'IQ', dial: '964', name: 'العراق', regex: /^0?7[3-9]\d{8}$/, placeholder: '07712345678' },
  { code: 'SY', dial: '963', name: 'سوريا', regex: /^0?9\d{8}$/, placeholder: '0931234567' },
  { code: 'YE', dial: '967', name: 'اليمن', regex: /^0?7[01378]\d{7}$/, placeholder: '771234567' },
  { code: 'LY', dial: '218', name: 'ليبيا', regex: /^0?9[1-5]\d{7}$/, placeholder: '0911234567' },
  { code: 'TN', dial: '216', name: 'تونس', regex: /^[2459]\d{7}$/, placeholder: '21234567' },
  { code: 'DZ', dial: '213', name: 'الجزائر', regex: /^0?[567]\d{8}$/, placeholder: '0551234567' },
  { code: 'MA', dial: '212', name: 'المغرب', regex: /^0?[67]\d{8}$/, placeholder: '0612345678' },
  { code: 'SD', dial: '249', name: 'السودان', regex: /^0?[19]\d{8}$/, placeholder: '0912345678' },
];

export function toLatinDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

export function cleanRawPhone(input: string, countryCode: string): string {
  const country = COUNTRIES.find((c) => c.code === countryCode) || COUNTRIES[0];
  let digits = toLatinDigits(input).replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith(country.dial)) digits = digits.slice(country.dial.length);
  return digits;
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validatePhoneByCountry(phone: string, countryCode: string): boolean {
  const cleaned = cleanRawPhone(phone, countryCode);
  const country = COUNTRIES.find((c) => c.code === countryCode) || COUNTRIES[0];
  return country.regex.test(cleaned);
}

// Storage format: Egypt -> 01xxxxxxxxx, others -> +{dial}{num without leading 0}
export function formatPhoneForStorage(phone: string, countryCode: string): string {
  const country = COUNTRIES.find((c) => c.code === countryCode) || COUNTRIES[0];
  const cleaned = cleanRawPhone(phone, countryCode).replace(/^0+/, '');
  if (country.isLocalEgypt) return `0${cleaned}`;
  return `+${country.dial}${cleaned}`;
}

// WhatsApp international format: {dial}{num} without '+'
export function normalizeWhatsappPhone(phone: string, countryCode: string): string {
  const country = COUNTRIES.find((c) => c.code === countryCode) || COUNTRIES[0];
  const cleaned = cleanRawPhone(phone, countryCode).replace(/^0+/, '');
  return `${country.dial}${cleaned}`;
}

export function isValidWhatsappDigits(digits: string): boolean {
  const clean = toLatinDigits(digits).replace(/\D/g, '');
  return clean.length >= 8 && clean.length <= 15;
}

export function formatEGP(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  const formatted = new Intl.NumberFormat('ar-EG-u-nu-latn', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(num);
  return `${formatted} ج.م`;
}

export function formatNumber(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('ar-EG-u-nu-latn', {
    maximumFractionDigits: 2,
  }).format(num);
}

export function toDateObj(input: unknown): Date | null {
  if (!input) return null;
  if (input instanceof Date) return input;
  if (typeof input === 'string' || typeof input === 'number') {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (
    typeof input === 'object' &&
    input !== null &&
    'toDate' in input &&
    typeof (input as { toDate: () => Date }).toDate === 'function'
  ) {
    return (input as { toDate: () => Date }).toDate();
  }
  return null;
}

export function formatDateAr(input: unknown): string {
  const date = toDateObj(input);
  if (!date) return '—';
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'الإدارة',
  merchant: 'تاجر',
  marketer: 'مسوّق',
  shipping: 'شركة شحن',
};

export const STATUS_LABELS: Record<AccountStatus, string> = {
  pending: 'قيد المراجعة',
  approved: 'مفعّل',
  rejected: 'مرفوض',
  blocked: 'محجوب مؤقتاً',
};

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  pending: 'بانتظار الموافقة',
  approved: 'منشور',
  rejected: 'مرفوض',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'جديد',
  received: 'تم الاستلام',
  shipping: 'في الطريق',
  delivered: 'تم التسليم',
  returned: 'مرتجع',
  cancelled: 'ملغي',
};

export const ORDER_FLOW: Record<OrderStatus, { next?: OrderStatus; alt?: OrderStatus }> = {
  new: { next: 'received', alt: 'cancelled' },
  received: { next: 'shipping', alt: 'cancelled' },
  shipping: { next: 'delivered', alt: 'returned' },
  delivered: {},
  returned: {},
  cancelled: {},
};

export const ORDER_PIPELINE: OrderStatus[] = ['new', 'received', 'shipping', 'delivered'];

export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  pending: 'معلقة',
  earned: 'مستحقة',
  cancelled: 'ملغاة',
};

export const WITHDRAWAL_STATUS_LABELS: Record<WithdrawalStatus, string> = {
  pending: 'قيد المراجعة',
  approved: 'تمت الموافقة',
  paid: 'تم الدفع',
  rejected: 'مرفوض',
};

export const WITHDRAWAL_METHOD_LABELS: Record<WithdrawalMethod, string> = {
  vodafone: 'فودافون كاش',
  instapay: 'إنستاباي',
  bank: 'تحويل بنكي',
  paypal: 'PayPal',
};

export const DEFAULT_ABOUT_TEXT =
  'مرحباً بكم في متجرنا. نحرص على اختيار منتجات عالية الجودة وتوفير تجربة طلب سلسة وسريعة مع توصيل لجميع محافظات مصر وخدمة عملاء متابعة خطوة بخطوة.';

export const DEFAULT_POLICIES_TEXT = `سياسة الشحن والتوصيل
يتم شحن الطلبات خلال 2 إلى 5 أيام عمل حسب المحافظة، ويمكنك متابعة حالة طلبك في أي وقت باستخدام رقم الطلب.

سياسة الاستبدال والاسترجاع
يمكنك طلب الاستبدال أو الاسترجاع خلال 14 يوماً من تاريخ الاستلام بشرط أن يكون المنتج بحالته الأصلية وبكامل ملحقاته.

طرق الدفع
نوفر الدفع عند الاستلام لمعظم المحافظات، كما يمكنك إتمام الدفع الإلكتروني بشكل آمن للطلبات المؤهلة.

سياسة الخصوصية
نلتزم بحماية بيانات عملائنا وعدم مشاركتها إلا مع شركة الشحن المختصة لتوصيل الطلب فقط.`;
