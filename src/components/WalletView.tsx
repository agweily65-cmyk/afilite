import React, { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import {
  COMMISSION_STATUS_LABELS,
  WITHDRAWAL_METHOD_LABELS,
  WITHDRAWAL_STATUS_LABELS,
  formatDateAr,
  formatEGP,
} from '../lib/constants';
import type { Commission, MerchantOrder, Withdrawal, WithdrawalMethod } from '../types';
import {
  EmptyState,
  Field,
  Modal,
  StatCell,
  StatusText,
  btnPrimaryCls,
  btnSecondaryCls,
  inputCls,
  useToast,
} from './ui';

export function WalletView({
  role,
  commissions,
  merchantOrders = [],
  withdrawals,
}: {
  role: 'merchant' | 'marketer';
  commissions: Commission[];
  merchantOrders?: MerchantOrder[];
  withdrawals: Withdrawal[];
}) {
  const { user, profile, settings } = useAuth();
  const { notify } = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<WithdrawalMethod>('vodafone');
  const [account, setAccount] = useState('');
  const [saving, setSaving] = useState(false);

  // §8 exact formulas
  const summary = useMemo(() => {
    const activeStatuses = new Set(['new', 'received', 'shipping']);
    let earned = 0;
    let pending = 0;

    if (role === 'marketer') {
      const earnedComm = commissions.filter((c) => c.status === 'earned').reduce((s, c) => s + Number(c.amount || 0), 0);
      const pendingComm = commissions.filter((c) => c.status === 'pending').reduce((s, c) => s + Number(c.amount || 0), 0);
      const ownDelivered = merchantOrders.filter((o) => o.status === 'delivered').reduce((s, o) => s + Number(o.merchantAmount || 0), 0);
      const ownActive = merchantOrders.filter((o) => activeStatuses.has(o.status)).reduce((s, o) => s + Number(o.merchantAmount || 0), 0);
      earned = earnedComm + ownDelivered;
      pending = pendingComm + ownActive;
    } else {
      earned = merchantOrders.filter((o) => o.status === 'delivered').reduce((s, o) => s + Number(o.merchantAmount || 0), 0);
      pending = merchantOrders.filter((o) => activeStatuses.has(o.status)).reduce((s, o) => s + Number(o.merchantAmount || 0), 0);
    }

    const withdrawnTotal = withdrawals
      .filter((w) => w.status === 'pending' || w.status === 'approved' || w.status === 'paid')
      .reduce((s, w) => s + Number(w.amount || 0), 0);
    const paidOut = withdrawals
      .filter((w) => w.status === 'paid')
      .reduce((s, w) => s + Number(w.amount || 0), 0);
    const available = Math.max(0, earned - withdrawnTotal);
    return { earned, pending, paidOut, available };
  }, [role, commissions, merchantOrders, withdrawals]);

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile) return;
    const val = Number(amount);
    if (!Number.isFinite(val) || val < settings.minWithdraw) {
      notify(`الحد الأدنى للسحب هو ${formatEGP(settings.minWithdraw)}`, 'error');
      return;
    }
    if (val > summary.available) {
      notify('المبلغ المطلوب أكبر من المتاح للسحب', 'error');
      return;
    }
    if (account.trim().length < 4) {
      notify('بيانات الاستلام يجب أن تكون 4 حروف على الأقل', 'error');
      return;
    }

    setSaving(true);
    try {
      await addDoc(collection(db, 'withdrawals'), {
        userId: user.uid,
        userName: profile.name,
        role,
        amount: val,
        method,
        methodLabel: WITHDRAWAL_METHOD_LABELS[method],
        account: account.trim().slice(0, 200),
        status: 'pending',
        history: [{ status: 'pending', at: new Date().toISOString() }],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
      setAmount('');
      setAccount('');
      notify('تم إرسال طلب السحب للمراجعة بنجاح');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'withdrawals');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-[#111c1a]">
            {role === 'merchant' ? 'الأرباح والمحفظة' : 'العمولات والمحفظة'}
          </h2>
          <p className="text-sm text-[#4b5d59] mt-0.5">
            الحد الأدنى للسحب: <span className="font-semibold tabular-nums">{formatEGP(settings.minWithdraw)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          disabled={summary.available < settings.minWithdraw}
          className={btnPrimaryCls}
        >
          طلب سحب رصيد
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCell label="المتاح للسحب" value={formatEGP(summary.available)} />
        <StatCell label={role === 'merchant' ? 'المحقق' : 'المستحق'} value={formatEGP(summary.earned)} />
        <StatCell label={role === 'merchant' ? 'قيد التوصيل' : 'المعلّق'} value={formatEGP(summary.pending)} />
        <StatCell label="تم صرفه" value={formatEGP(summary.paidOut)} />
      </div>

      <div className="space-y-3">
        <h3 className="text-base font-bold text-[#111c1a]">سجل طلبات السحب</h3>
        {withdrawals.length === 0 ? (
          <EmptyState title="لا توجد طلبات سحب بعد" description="يمكنك تقديم طلب سحب عندما يصل رصيدك المتاح للحد الأدنى." />
        ) : (
          <div className="bg-white border border-[#e4ded0] rounded-2xl overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="border-b border-[#e4ded0] bg-[#fbfaf6] text-[#4b5d59]">
                <tr>
                  <th className="py-3 px-4 font-semibold">التاريخ</th>
                  <th className="py-3 px-4 font-semibold">المبلغ</th>
                  <th className="py-3 px-4 font-semibold">الطريقة</th>
                  <th className="py-3 px-4 font-semibold">بيانات الاستلام</th>
                  <th className="py-3 px-4 font-semibold">الحالة</th>
                  <th className="py-3 px-4 font-semibold">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#efeae0]">
                {withdrawals.map((w) => (
                  <tr key={w.id} className="hover:bg-[#fbfaf6]">
                    <td className="py-3 px-4 tabular-nums whitespace-nowrap">{formatDateAr(w.createdAt)}</td>
                    <td className="py-3 px-4 font-semibold tabular-nums whitespace-nowrap">{formatEGP(w.amount)}</td>
                    <td className="py-3 px-4 whitespace-nowrap">{w.methodLabel || WITHDRAWAL_METHOD_LABELS[w.method]}</td>
                    <td className="py-3 px-4 text-[#4b5d59] max-w-xs truncate">{w.account}</td>
                    <td className="py-3 px-4">
                      <StatusText
                        label={WITHDRAWAL_STATUS_LABELS[w.status]}
                        tone={w.status === 'paid' || w.status === 'approved' ? 'success' : w.status === 'rejected' ? 'danger' : 'warning'}
                      />
                    </td>
                    <td className="py-3 px-4">
                      {w.status === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => void deleteDoc(doc(db, 'withdrawals', w.id))}
                          className="text-xs font-medium text-[#b91c1c] hover:underline"
                        >
                          حذف
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {role === 'marketer' ? (
        <div className="space-y-3">
          <h3 className="text-base font-bold text-[#111c1a]">سجل العمولات</h3>
          {commissions.length === 0 ? (
            <EmptyState title="لا توجد عمولات مسجلة بعد" />
          ) : (
            <div className="bg-white border border-[#e4ded0] rounded-2xl overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="border-b border-[#e4ded0] bg-[#fbfaf6] text-[#4b5d59]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">رقم الطلب</th>
                    <th className="py-3 px-4 font-semibold">المنتج</th>
                    <th className="py-3 px-4 font-semibold">المبلغ</th>
                    <th className="py-3 px-4 font-semibold">التاريخ</th>
                    <th className="py-3 px-4 font-semibold">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efeae0]">
                  {commissions.map((c) => (
                    <tr key={c.id} className="hover:bg-[#fbfaf6]">
                      <td className="py-3 px-4 font-mono-num text-xs font-medium">{c.orderNo}</td>
                      <td className="py-3 px-4 max-w-xs truncate">{c.productName}</td>
                      <td className="py-3 px-4 font-semibold tabular-nums whitespace-nowrap">{formatEGP(c.amount)}</td>
                      <td className="py-3 px-4 tabular-nums whitespace-nowrap">{formatDateAr(c.createdAt)}</td>
                      <td className="py-3 px-4">
                        <StatusText
                          label={COMMISSION_STATUS_LABELS[c.status]}
                          tone={c.status === 'earned' ? 'success' : c.status === 'cancelled' ? 'danger' : 'warning'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="طلب سحب جديد" maxWidth="max-w-md">
        <form onSubmit={handleWithdraw} className="space-y-4">
          <div className="p-3 rounded-xl bg-[#efeae0] text-sm flex items-center justify-between">
            <span className="text-[#4b5d59]">المتاح للسحب</span>
            <span className="font-bold text-[#111c1a] tabular-nums">{formatEGP(summary.available)}</span>
          </div>
          <Field label="المبلغ المطلوب (ج.م)">
            <input
              type="number"
              min={settings.minWithdraw}
              max={summary.available}
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`${inputCls} tabular-nums`}
            />
          </Field>
          <Field label="طريقة الاستلام">
            <select value={method} onChange={(e) => setMethod(e.target.value as WithdrawalMethod)} className={inputCls}>
              <option value="vodafone">فودافون كاش</option>
              <option value="instapay">إنستاباي</option>
              <option value="bank">تحويل بنكي</option>
              <option value="paypal">PayPal</option>
            </select>
          </Field>
          <Field label="بيانات الاستلام (4 حروف على الأقل)">
            <input
              type="text"
              required
              minLength={4}
              maxLength={200}
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              className={inputCls}
              placeholder="رقم المحفظة / الحساب / عنوان إنستاباي / بريد PayPal"
            />
          </Field>
          <div className="flex items-center justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={btnSecondaryCls}>إلغاء</button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'جارٍ الإرسال...' : 'إرسال طلب السحب'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
