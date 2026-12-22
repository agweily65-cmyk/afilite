import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as fbSignOut,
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
import { ADMIN_EMAIL } from '../lib/constants';
import type { GlobalSettings, Profile } from '../types';

const DEFAULT_SETTINGS: GlobalSettings = {
  feePercent: 10,
  minWithdraw: 100,
  defaultShipFee: 0,
};

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  profile: Profile | null;
  profileLoading: boolean;
  isAdminEmail: boolean;
  settings: GlobalSettings;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [settings, setSettings] = useState<GlobalSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    void testConnection();
    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'main'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setSettings({
            feePercent: Number(d.feePercent ?? 10),
            minWithdraw: Number(d.minWithdraw ?? 100),
            defaultShipFee: Number(d.defaultShipFee ?? 0),
          });
        }
      },
      () => {},
    );
    return () => unsubSettings();
  }, []);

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
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOut = useCallback(async () => {
    await fbSignOut(auth);
  }, []);

  const isAdminEmail =
    Boolean(user?.emailVerified) && user?.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase();

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        profile,
        profileLoading,
        isAdminEmail,
        settings,
        signInWithGoogle,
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
