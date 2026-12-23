import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Mail } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { validateEmail } from '../lib/constants';
import { getAuthErrorMessage } from '../lib/firebase';
import { Field, Modal, btnPrimaryCls, btnSecondaryCls, inputCls, useToast } from './ui';

type AuthMode = 'login' | 'signup' | 'reset';

export function EmailAuthModal({
  open,
  onClose,
  initialMode = 'login',
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  initialMode?: AuthMode;
  onSuccess?: () => void;
}) {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, resetPassword } = useAuth();
  const { notify } = useToast();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [resetSent, setResetSent] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
      setResetSent(false);
      setPassword('');
      setConfirmPassword('');
    }
  }, [open, initialMode]);

  const handleGoogle = async () => {
    setError('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResetSent(false);

    const cleanEmail = email.trim();
    if (!validateEmail(cleanEmail)) {
      setError('يرجى إدخال بريد إلكتروني صحيح.');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await resetPassword(cleanEmail);
        setResetSent(true);
        notify('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني');
      } catch (err) {
        setError(getAuthErrorMessage(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      return;
    }

    if (mode === 'signup') {
      if (!name.trim()) {
        setError('يرجى إدخال الاسم.');
        return;
      }
      if (password !== confirmPassword) {
        setError('كلمتا المرور غير متطابقتين.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(cleanEmail, password);
        notify('تم تسجيل الدخول بنجاح');
      } else {
        await registerWithEmail(cleanEmail, password, name.trim());
        notify('تم إنشاء الحساب بنجاح وتم إرسال رسالة تأكيد لبريدك الإلكتروني');
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      setError(getAuthErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const titleMap: Record<AuthMode, string> = {
    login: 'تسجيل الدخول',
    signup: 'إنشاء حساب جديد',
    reset: 'استعادة كلمة المرور',
  };

  return (
    <Modal open={open} onClose={onClose} title={titleMap[mode]} maxWidth="max-w-md">
      <div className="space-y-5">
        {mode !== 'reset' ? (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#f6f4ee] border border-[#e4ded0]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-sm font-semibold rounded-lg transition-colors ${
                mode === 'login' ? 'bg-white text-[#0d6e64] shadow-sm' : 'text-[#4b5d59] hover:text-[#111c1a]'
              }`}
            >
              تسجيل الدخول
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`py-2 text-sm font-semibold rounded-lg transition-colors ${
                mode === 'signup' ? 'bg-white text-[#0d6e64] shadow-sm' : 'text-[#4b5d59] hover:text-[#111c1a]'
              }`}
            >
              حساب جديد
            </button>
          </div>
        ) : null}

        {error ? (
          <div className="p-3 rounded-xl bg-[#fef2f2] border border-[#fecaca] text-xs font-medium text-[#991b1b] leading-relaxed">
            {error}
          </div>
        ) : null}

        {resetSent ? (
          <div className="p-3 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] text-xs font-medium text-[#047857] leading-relaxed">
            تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني. افحص صندوق الوارد أو الرسائل غير المرغوب فيها.
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' ? (
            <Field label="الاسم الكامل">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputCls}
                placeholder="مثال: أحمد محمد"
                autoComplete="name"
              />
            </Field>
          ) : null}

          <Field label="البريد الإلكتروني">
            <input
              type="email"
              dir="ltr"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputCls}
              placeholder="name@example.com"
              autoComplete="email"
            />
          </Field>

          {mode !== 'reset' ? (
            <Field label="كلمة المرور">
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${inputCls} pl-10`}
                  placeholder="••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[#6e7f7b] hover:text-[#111c1a]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </Field>
          ) : null}

          {mode === 'signup' ? (
            <Field label="تأكيد كلمة المرور">
              <input
                type={showPassword ? 'text' : 'password'}
                dir="ltr"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className={inputCls}
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </Field>
          ) : null}

          {mode === 'login' ? (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setMode('reset');
                  setError('');
                  setResetSent(false);
                }}
                className="text-xs font-semibold text-[#0d6e64] hover:underline"
              >
                نسيت كلمة المرور؟
              </button>
            </div>
          ) : null}

          <button type="submit" disabled={submitting} className={`${btnPrimaryCls} w-full py-3`}>
            <Mail className="w-4 h-4" />
            <span>
              {submitting
                ? 'جارٍ التنفيذ...'
                : mode === 'login'
                  ? 'دخول بالبريد الإلكتروني'
                  : mode === 'signup'
                    ? 'إنشاء الحساب'
                    : 'إرسال رابط الاستعادة'}
            </span>
          </button>
        </form>

        {mode === 'reset' ? (
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
              setResetSent(false);
            }}
            className={`${btnSecondaryCls} w-full`}
          >
            العودة لتسجيل الدخول
          </button>
        ) : (
          <>
            <div className="flex items-center gap-3 text-xs text-[#6e7f7b]">
              <div className="h-px flex-1 bg-[#e4ded0]" />
              <span>أو</span>
              <div className="h-px flex-1 bg-[#e4ded0]" />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleGoogle()}
              className={`${btnSecondaryCls} w-full py-3 font-semibold`}
            >
              <span>المتابعة بحساب Google</span>
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}
