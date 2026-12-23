import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  testConnection,
} from '../lib/firebase';
import { ADMIN_EMAIL, HERO_IMAGE } from '../lib/constants';
import type { GlobalSettings, Profile } from '../types';

export const DEFAULT_SETTINGS: GlobalSettings = {
  feePercent: 10,
  minWithdraw: 100,
  defaultShipFee: 0,
  siteName: 'Affiliate Hub',
  siteLogo: '',
  brandColor: '#0d6e64',
  heroEyebrow: 'سوق التسويق بالعمولة العربي',
  heroTitle: 'منصة واحدة تجمع التجار والمسوّقين وشركات الشحن',
  heroSubtitle:
    'ابدأ كمسوّق بمتجر جاهز باسمك، أو كتاجر يعرض منتجاته لآلاف العملاء، أو كشركة شحن تدير التوصيل عبر محافظات مصر الـ 27 بدقة ووضوح.',
  heroImage: HERO_IMAGE,
  footerText: 'Affiliate Hub — سوق التسويق بالعمولة',
  supportWhatsapp: '',
  supportEmail: '',
};

function darkenHexLocal(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#09544c';
  const r = Math.max(0, Math.floor(parseInt(clean.slice(0, 2), 16) * 0.82));
  const g = Math.max(0, Math.floor(parseInt(clean.slice(2, 4), 16) * 0.82));
  const b = Math.max(0, Math.floor(parseInt(clean.slice(4, 6), 16) * 0.82));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

interface AuthContextValue {
  user: User | null;
  emailVerified: boolean;
  authReady: boolean;
  profile: Profile | null;
  profileLoading: boolean;
  isAdminEmail: boolean;
  settings: GlobalSettings;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string, name?: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshUser: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    void testConnection();
    void getRedirectResult(auth).catch((err) => {
      console.error('Google redirect sign-in error:', err);
    });
    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'main'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setSettings({
            feePercent: Number(d.feePercent ?? 10),
            minWithdraw: Number(d.minWithdraw ?? 100),
            defaultShipFee: Number(d.defaultShipFee ?? 0),
            siteName: typeof d.siteName === 'string' && d.siteName.trim() ? d.siteName : DEFAULT_SETTINGS.siteName,
            siteLogo: typeof d.siteLogo === 'string' ? d.siteLogo : '',
            brandColor:
              typeof d.brandColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(d.brandColor)
                ? d.brandColor
                : DEFAULT_SETTINGS.brandColor,
            heroEyebrow:
              typeof d.heroEyebrow === 'string' && d.heroEyebrow.trim()
                ? d.heroEyebrow
                : DEFAULT_SETTINGS.heroEyebrow,
            heroTitle:
              typeof d.heroTitle === 'string' && d.heroTitle.trim() ? d.heroTitle : DEFAULT_SETTINGS.heroTitle,
            heroSubtitle:
              typeof d.heroSubtitle === 'string' && d.heroSubtitle.trim()
                ? d.heroSubtitle
                : DEFAULT_SETTINGS.heroSubtitle,
            heroImage:
              typeof d.heroImage === 'string' && d.heroImage.trim() ? d.heroImage : DEFAULT_SETTINGS.heroImage,
            footerText:
              typeof d.footerText === 'string' && d.footerText.trim() ? d.footerText : DEFAULT_SETTINGS.footerText,
            supportWhatsapp: typeof d.supportWhatsapp === 'string' ? d.supportWhatsapp : '',
            supportEmail: typeof d.supportEmail === 'string' ? d.supportEmail : '',
          });
        }
      },
      () => {},
    );
    return () => unsubSettings();
  }, []);

  useEffect(() => {
    const brand = settings.brandColor || '#0d6e64';
    document.documentElement.style.setProperty('--brand', brand);
    document.documentElement.style.setProperty('--brand-hover', darkenHexLocal(brand));
    if (!window.location.hash.startsWith('#/s/')) {
      document.title = settings.siteName || 'Affiliate Hub';
    }
  }, [settings.brandColor, settings.siteName]);

  const ensureAdminBootstrap = useCallback(async (u: User) => {
    if (u.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase() || !u.emailVerified) return;
    try {
      await setDoc(
        doc(db, 'admins', u.uid),
        { uid: u.uid, email: u.email, createdAt: serverTimestamp() },
        { merge: true },
      );
      await setDoc(
        doc(db, 'profiles', u.uid),
        {
          uid: u.uid,
          userId: u.uid,
          role: 'admin',
          status: 'approved',
          name: u.displayName || 'الإدارة',
          storeName: 'Affiliate Hub',
          bio: 'إدارة منصة Affiliate Hub',
          color: '#0d6e64',
          logo: '',
          visits: 0,
          clicks: 0,
          storeMode: 'affiliate',
          subUntil: '',
          about: '',
          policies: '',
          gallery: [],
          videos: [],
          shipMode: 'platform',
          shipFee: 0,
          whatsapp: '',
          waCountry: 'EG',
          waForm: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await setDoc(
        doc(db, 'settings', 'main'),
        {
          feePercent: 10,
          minWithdraw: 100,
          defaultShipFee: 0,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch {
      // ignore if already initialized
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setEmailVerified(Boolean(u?.emailVerified));
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setProfileLoading(false);
        return;
      }
      setProfileLoading(true);
      if (u.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase() && u.emailVerified) {
        void ensureAdminBootstrap(u);
      }
    });
    return () => unsub();
  }, [ensureAdminBootstrap]);

  useEffect(() => {
    if (!authReady || !user) return;
    const path = `profiles/${user.uid}`;
    const unsub = onSnapshot(
      doc(db, 'profiles', user.uid),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as Profile;
          setProfile({ ...d, uid: d.uid || d.userId || user.uid });
        } else {
          setProfile(null);
        }
        setProfileLoading(false);
      },
      (error) => {
        setProfileLoading(false);
        handleFirestoreError(error, OperationType.GET, path);
      },
    );
    return () => unsub();
  }, [authReady, user]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code || '')
          : '';
      const isTopWindow = typeof window !== 'undefined' && window.self === window.top;
      if (code === 'auth/popup-blocked' && isTopWindow) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw error;
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(async (email: string, password: string, name?: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const cleanName = (name || '').trim();
    if (cleanName) {
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => {});
    }
    await sendEmailVerification(cred.user).catch(() => {});
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const refreshUser = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) {
      setEmailVerified(false);
      return false;
    }
    await reload(current);
    const verified = Boolean(auth.currentUser?.emailVerified);
    setEmailVerified(verified);
    if (verified && auth.currentUser) {
      await auth.currentUser.getIdToken(true).catch(() => {});
      if (auth.currentUser.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
        await ensureAdminBootstrap(auth.currentUser);
      }
    }
    return verified;
  }, [ensureAdminBootstrap]);

  const signOut = useCallback(async () => {
    await fbSignOut(auth);
  }, []);

  const isAdminEmail =
    emailVerified && user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  return (
    <AuthContext.Provider
      value={{
        user,
        emailVerified,
        authReady,
        profile,
        profileLoading,
        isAdminEmail,
        settings,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        resetPassword,
        refreshUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
