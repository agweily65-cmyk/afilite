import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './components/ui';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  PartnerLanding,
  PartnerRegistration,
  StatusGateScreen,
} from './pages/PartnerPortal';
import { AdminDashboard } from './pages/AdminDashboard';
import { MerchantDashboard } from './pages/MerchantDashboard';
import { MarketerAffiliateDashboard } from './pages/MarketerAffiliateDashboard';
import { PrivateStoreDashboard } from './pages/PrivateStoreDashboard';
import { ShippingDashboard } from './pages/ShippingDashboard';
import { StorefrontPage } from './pages/StorefrontPage';
import { getLastStore } from './lib/utils';

type ParsedRoute =
  | { kind: 'dash' }
  | {
      kind: 'store';
      marketerId: string;
      sub:
        | { page: 'home' }
        | { page: 'product'; productId: string }
        | { page: 'track'; orderNo?: string }
        | { page: 'about' }
        | { page: 'policies' };
    };

function parseHashRoute(hash: string): { route: ParsedRoute; redirect?: string } {
  const raw = hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = raw.split('?');
  const path = pathPart.startsWith('/') ? pathPart : `/${pathPart}`;
  const params = new URLSearchParams(queryPart);

  if (path === '/' || path === '') {
    return { route: { kind: 'dash' }, redirect: '#/dash' };
  }

  // Legacy route: /p/:pid?ref=xxx -> /s/xxx/p/pid
  const legacyProd = path.match(/^\/p\/([^/]+)$/);
  if (legacyProd) {
    const ref = params.get('ref') || getLastStore();
    if (ref) {
      return {
        route: { kind: 'store', marketerId: ref, sub: { page: 'product', productId: legacyProd[1] } },
        redirect: `#/s/${ref}/p/${legacyProd[1]}`,
      };
    }
    return { route: { kind: 'dash' }, redirect: '#/dash' };
  }

  // Legacy route: /track/:no -> /s/:lastStore/track/:no
  const legacyTrack = path.match(/^\/track\/([^/]+)$/);
  if (legacyTrack) {
    const last = getLastStore();
    if (last) {
      return {
        route: { kind: 'store', marketerId: last, sub: { page: 'track', orderNo: legacyTrack[1] } },
        redirect: `#/s/${last}/track/${legacyTrack[1]}`,
      };
    }
    return { route: { kind: 'dash' }, redirect: '#/dash' };
  }

  // Storefront route: /s/:id/*
  const storeMatch = path.match(/^\/s\/([^/]+)(?:\/(.*))?$/);
  if (storeMatch) {
    const marketerId = decodeURIComponent(storeMatch[1]);
    const rest = (storeMatch[2] || '').replace(/\/+$/, '');
    if (!rest) return { route: { kind: 'store', marketerId, sub: { page: 'home' } } };
    if (rest === 'about') return { route: { kind: 'store', marketerId, sub: { page: 'about' } } };
    if (rest === 'policies') return { route: { kind: 'store', marketerId, sub: { page: 'policies' } } };
    if (rest === 'track') return { route: { kind: 'store', marketerId, sub: { page: 'track' } } };
    const trackNoMatch = rest.match(/^track\/([^/]+)$/);
    if (trackNoMatch) {
      return {
        route: { kind: 'store', marketerId, sub: { page: 'track', orderNo: decodeURIComponent(trackNoMatch[1]) } },
      };
    }
    const prodMatch = rest.match(/^p\/([^/]+)$/);
    if (prodMatch) {
      return {
        route: { kind: 'store', marketerId, sub: { page: 'product', productId: decodeURIComponent(prodMatch[1]) } },
      };
    }
    return { route: { kind: 'store', marketerId, sub: { page: 'home' } } };
  }

  return { route: { kind: 'dash' } };
}

function DashboardRouter() {
  const { user, authReady, profile, profileLoading, isAdminEmail } = useAuth();

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f8f7]">
        <p className="text-sm font-medium text-[#4b5d59]">جارٍ التحقق من الحساب...</p>
      </div>
    );
  }

  if (!user) return <PartnerLanding />;

  if (isAdminEmail || profile?.role === 'admin') {
    return <AdminDashboard />;
  }

  if (!profile) return <PartnerRegistration />;

  if (profile.status !== 'approved') {
    return <StatusGateScreen status={profile.status} />;
  }

  if (profile.role === 'merchant') return <MerchantDashboard />;
  if (profile.role === 'shipping') return <ShippingDashboard />;
  if (profile.role === 'marketer') {
    return profile.storeMode === 'private' ? <PrivateStoreDashboard /> : <MarketerAffiliateDashboard />;
  }

  return <PartnerRegistration />;
}

function AppRouter() {
  const [parsed, setParsed] = useState(() => parseHashRoute(window.location.hash));

  useEffect(() => {
    const sync = () => {
      const next = parseHashRoute(window.location.hash);
      if (next.redirect && window.location.hash !== next.redirect) {
        window.location.replace(next.redirect);
      }
      setParsed(next);
    };
    sync();
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);

  if (parsed.route.kind === 'store') {
    return <StorefrontPage marketerId={parsed.route.marketerId} subRoute={parsed.route.sub} />;
  }

  return <DashboardRouter />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AppRouter />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
