import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Pencil,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  ROLE_LABELS,
  STATUS_LABELS,
  formatDateAr,
  formatNumber,
} from '../lib/constants';
import {
  buildWhatsappUrl,
  copyToClipboard,
  getStoreUrl,
} from '../lib/utils';
import type {
  AccountStatus,
  PartnerContact,
  Profile,
  UserRole,
} from '../types';
import {
  EmptyState,
  StatCell,
  StatusText,
  btnDangerCls,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  useToast,
} from './ui';

export function AdminAccountsTab({
  profiles,
  contacts,
  currentAdminUid,
  onUpdateStatus,
  onUpdateRole,
  onToggleStoreMode,
  onEditProfile,
  onOpenSubscription,
  onDeleteProfile,
}: {
  profiles: Profile[];
  contacts: Map<string, PartnerContact>;
  currentAdminUid?: string;
  onUpdateStatus: (uid: string, status: AccountStatus) => Promise<void>;
  onUpdateRole: (uid: string, role: UserRole) => Promise<void>;
  onToggleStoreMode: (profile: Profile) => Promise<void>;
  onEditProfile: (profile: Profile) => void;
  onOpenSubscription: (profile: Profile) => void;
  onDeleteProfile: (profile: Profile) => void;
}) {
  const { notify } = useToast();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountStatus>('all');

  const counts = useMemo(() => {
    const total = profiles.length;
    const approved = profiles.filter((p) => p.status === 'approved').length;
    const pending = profiles.filter((p) => p.status === 'pending').length;
    const restricted = profiles.filter(
      (p) => p.status === 'blocked' || p.status === 'rejected',
    ).length;
    return { total, approved, pending, restricted };
  }, [profiles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = profiles.filter((p) => {
      if (roleFilter !== 'all' && p.role !== roleFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      const contact = contacts.get(p.uid);
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.storeName || '').toLowerCase().includes(q) ||
        (p.uid || '').toLowerCase().includes(q) ||
        (contact?.email || '').toLowerCase().includes(q) ||
        (contact?.phone || '').toLowerCase().includes(q) ||
        (p.whatsapp || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      const rank: Record<AccountStatus, number> = {
        pending: 0,
        approved: 1,
        blocked: 2,
        rejected: 3,
      };
      return (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
    });
  }, [profiles, contacts, search, roleFilter, statusFilter]);

  const getStatusTone = (status: AccountStatus): 'success' | 'warning' | 'danger' | 'neutral' => {
    if (status === 'approved') return 'success';
    if (status === 'pending') return 'warning';
    if (status === 'blocked' || status === 'rejected') return 'danger';
    return 'neutral';
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCell label="إجمالي الحسابات" value={formatNumber(counts.total)} />
        <StatCell label="حسابات مفعّلة" value={formatNumber(counts.approved)} />
        <StatCell label="بانتظار الموافقة" value={formatNumber(counts.pending)} />
        <StatCell label="محجوبة / مرفوضة" value={formatNumber(counts.restricted)} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-[#6e7f7b] absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${inputCls} pr-9`}
            placeholder="بحث بالاسم أو المتجر أو البريد أو الهاتف أو المعرّف"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
          className={`${inputCls} w-auto`}
        >
          <option value="all">كل الأدوار</option>
          <option value="merchant">تاجر</option>
          <option value="marketer">مسوّق</option>
          <option value="shipping">شركة شحن</option>
          <option value="admin">إدارة</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | AccountStatus)}
          className={`${inputCls} w-auto`}
        >
          <option value="all">كل الحالات</option>
          <option value="pending">قيد الانتظار</option>
          <option value="approved">مفعّل</option>
          <option value="blocked">محجوب</option>
          <option value="rejected">مرفوض</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="لا توجد حسابات مطابقة"
          description="جرّب تغيير البحث أو الفلتر لعرض الحسابات المسجلة."
        />
      ) : (
        <div className="bg-white border border-[#e4ded0] rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-right min-w-[920px]">
            <thead className="border-b border-[#e4ded0] bg-[#fbfaf6] text-[#4b5d59]">
              <tr>
                <th className="py-3 px-4 font-semibold">الحساب</th>
                <th className="py-3 px-4 font-semibold">التواصل</th>
                <th className="py-3 px-4 font-semibold">الدور والنوع</th>
                <th className="py-3 px-4 font-semibold">الحالة</th>
                <th className="py-3 px-4 font-semibold">تاريخ التسجيل</th>
                <th className="py-3 px-4 font-semibold">التحكم</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#efeae0]">
              {filtered.map((p) => {
                const contact = contacts.get(p.uid);
                const isAdmin = p.role === 'admin';
                const isSelf = p.uid === currentAdminUid;
                const isMarketer = p.role === 'marketer';
                const isPrivate = isMarketer && p.storeMode === 'private';
                const waNumber = p.whatsapp || contact?.phone || '';

                return (
                  <tr key={p.uid} className="hover:bg-[#fbfaf6] align-top">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#111c1a]">{p.name || '—'}</div>
                      <div className="text-xs text-[#4b5d59]">
                        {p.storeName || 'بدون اسم متجر'}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await copyToClipboard(p.uid);
                          notify('تم نسخ معرّف الحساب');
                        }}
                        className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#6e7f7b] hover:text-[#111c1a] font-mono-num"
                        title={p.uid}
                      >
                        <Copy className="w-3 h-3" />
                        <span dir="ltr">{p.uid.slice(0, 10)}…</span>
                      </button>
                    </td>

                    <td className="py-3.5 px-4 text-xs space-y-1">
                      {contact?.email ? (
                        <div className="flex items-center gap-1.5" dir="ltr">
                          <span className="font-medium text-[#111c1a] break-all">
                            {contact.email}
                          </span>
                          {contact.emailVerified ? (
                            <span
                              className="text-[#047857] shrink-0"
                              title="بريد مؤكد"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-[#6e7f7b]">لا يوجد بريد</span>
                      )}
                      {contact?.phone ? (
                        <div className="text-[#4b5d59] font-mono-num" dir="ltr">
                          {contact.phone}
                        </div>
                      ) : null}
                      {waNumber ? (
                        <a
                          href={buildWhatsappUrl(
                            waNumber,
                            `مرحباً ${p.name || ''}، نتواصل معك من الإدارة.`,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#047857] font-semibold hover:underline"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>مراسلة واتساب</span>
                        </a>
                      ) : null}
                    </td>

                    <td className="py-3.5 px-4 space-y-1.5">
                      {isAdmin ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#e7f3f1] text-[#0b4b44] text-xs font-bold">
                          {ROLE_LABELS.admin}
                        </span>
                      ) : (
                        <select
                          value={p.role}
                          onChange={(e) =>
                            void onUpdateRole(p.uid, e.target.value as UserRole)
                          }
                          className={`${inputCls} py-1 px-2 text-xs w-auto`}
                          aria-label={`تغيير دور ${p.name}`}
                        >
                          <option value="merchant">تاجر</option>
                          <option value="marketer">مسوّق</option>
                          <option value="shipping">شركة شحن</option>
                        </select>
                      )}
                      {isMarketer ? (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[#6e7f7b]">
                            {isPrivate ? 'متجر خاص' : 'أفلييت'}
                          </span>
                          <button
                            type="button"
                            onClick={() => void onToggleStoreMode(p)}
                            className="text-[#0d6e64] font-semibold hover:underline"
                          >
                            تحويل
                          </button>
                        </div>
                      ) : null}
                      {isPrivate ? (
                        <button
                          type="button"
                          onClick={() => onOpenSubscription(p)}
                          className="block text-[11px] text-[#4b5d59] hover:text-[#0d6e64] underline"
                        >
                          الاشتراك: {p.subUntil ? formatDateAr(p.subUntil) : 'بلا حد'}
                        </button>
                      ) : null}
                    </td>

                    <td className="py-3.5 px-4 space-y-1.5">
                      <StatusText
                        label={STATUS_LABELS[p.status]}
                        tone={getStatusTone(p.status)}
                      />
                    </td>

                    <td className="py-3.5 px-4 text-xs text-[#4b5d59] whitespace-nowrap">
                      {formatDateAr(p.createdAt || contact?.createdAt)}
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => onEditProfile(p)}
                          className={`${btnSecondaryCls} py-1 px-2.5 text-xs`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        {isMarketer && p.status === 'approved' ? (
                          <a
                            href={getStoreUrl(p.uid)}
                            className={`${btnSecondaryCls} py-1 px-2.5 text-xs`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>المتجر</span>
                          </a>
                        ) : null}
                        {!isAdmin && !isSelf ? (
                          <>
                            {p.status !== 'approved' ? (
                              <button
                                type="button"
                                onClick={() => void onUpdateStatus(p.uid, 'approved')}
                                className={`${btnPrimaryCls} py-1 px-2.5 text-xs`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>تفعيل</span>
                              </button>
                            ) : null}
                            {p.status === 'pending' ? (
                              <button
                                type="button"
                                onClick={() => void onUpdateStatus(p.uid, 'rejected')}
                                className={`${btnDangerCls} py-1 px-2.5 text-xs`}
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>رفض</span>
                              </button>
                            ) : null}
                            {p.status !== 'blocked' && p.status !== 'pending' ? (
                              <button
                                type="button"
                                onClick={() => void onUpdateStatus(p.uid, 'blocked')}
                                className={`${btnDangerCls} py-1 px-2.5 text-xs`}
                              >
                                <Ban className="w-3.5 h-3.5" />
                                <span>حجب</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => onDeleteProfile(p)}
                              className={`${btnDangerCls} py-1 px-2.5 text-xs`}
                              aria-label="حذف الحساب"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>حذف</span>
                            </button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
