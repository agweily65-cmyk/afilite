import React, { useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { Send } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { formatDateAr, toDateObj } from '../lib/constants';
import type { OrderMessage } from '../types';
import { btnPrimaryCls, inputCls, useToast } from './ui';

export function OrderMessagesPanel({
  orderNo,
  marketerId,
  senderRole,
  senderName,
}: {
  orderNo: string;
  marketerId: string;
  senderRole: 'admin' | 'marketer';
  senderName: string;
}) {
  const { user } = useAuth();
  const { notify } = useToast();
  const [messages, setMessages] = useState<OrderMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!orderNo || !marketerId) return;
    const q = query(
      collection(db, 'orderMessages'),
      where('orderNo', '==', orderNo),
      where('marketerId', '==', marketerId),
      limit(100),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<OrderMessage, 'id'>),
        }));
        list.sort((a, b) => {
          const da = toDateObj(a.createdAt)?.getTime() ?? 0;
          const dbTime = toDateObj(b.createdAt)?.getTime() ?? 0;
          return da - dbTime;
        });
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orderMessages'),
    );
    return () => unsub();
  }, [orderNo, marketerId]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean || !user) return;
    setSending(true);
    try {
      await addDoc(collection(db, 'orderMessages'), {
        orderNo,
        marketerId,
        senderRole,
        senderName: (senderName || (senderRole === 'admin' ? 'الإدارة' : 'المسوّق')).slice(0, 80),
        senderId: user.uid,
        text: clean.slice(0, 1000),
        createdAt: serverTimestamp(),
      });
      setDraft('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'orderMessages');
      notify('تعذر إرسال الرسالة', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-[#efeae0] pt-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-[#111c1a]">
          الرسائل بخصوص الطلب ({messages.length})
        </h4>
      </div>

      <div className="max-h-60 overflow-y-auto space-y-2 p-3 rounded-xl bg-[#fbfaf6] border border-[#efeae0]">
        {messages.length === 0 ? (
          <p className="text-xs text-[#6e7f7b] text-center py-4">
            لا توجد رسائل بعد على هذا الطلب.
          </p>
        ) : (
          messages.map((m) => {
            const isMine = m.senderRole === senderRole;
            const isAdminMsg = m.senderRole === 'admin';
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMine ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                    isAdminMsg
                      ? 'bg-[#e7f3f1] text-[#0b4b44] border border-[#cce5e0]'
                      : 'bg-white text-[#111c1a] border border-[#e4ded0]'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-0.5 text-[10px] font-bold opacity-80">
                    <span>{isAdminMsg ? 'الإدارة' : m.senderName || 'المسوّق'}</span>
                    <span>·</span>
                    <span>{formatDateAr(m.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-line">{m.text}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleSend} className="flex gap-2">
        <input
          type="text"
          maxLength={1000}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className={`${inputCls} flex-1 py-2 text-xs`}
          placeholder={
            senderRole === 'admin'
              ? 'اكتب رسالة أو ملاحظة للمسوّق بخصوص هذا الطلب...'
              : 'اكتب ردك للإدارة بخصوص هذا الطلب...'
          }
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className={`${btnPrimaryCls} py-2 px-3.5 text-xs`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>إرسال</span>
        </button>
      </form>
    </div>
  );
}
