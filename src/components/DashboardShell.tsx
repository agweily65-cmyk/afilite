import React from 'react';
import {
  LogOut,
  ExternalLink,
  LayoutDashboard,
  CheckSquare,
  ShoppingBag,
  Store,
  Wallet,
  Package,
  MapPin,
  User,
  Layers,
  Settings,
  Globe,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_LABELS } from '../lib/constants';
import { getStoreUrl } from '../lib/utils';
import { SafeImage } from './ui';

export interface DashTab {
  id: string;
  label: string;
}

function getTabIcon(id: string) {
  switch (id) {
    case 'overview':
      return LayoutDashboard;
    case 'approvals':
      return CheckSquare;
    case 'orders':
      return ShoppingBag;
    case 'stores':
    case 'mystore':
      return Store;
    case 'finance':
    case 'wallet':
    case 'commissions':
      return Wallet;
    case 'products':
      return Package;
    case 'catalog':
      return Layers;
    case 'zones':
      return MapPin;
    case 'account':
      return User;
    case 'store':
      return Settings;
    case 'site':
      return Globe;
    default:
      return LayoutDashboard;
  }
}

export function DashboardShell({
  title,
  tabs,
  activeTab,
  onTabChange,
  showStoreLink = false,
  children,
}: {
  title: string;
  tabs: DashTab[];
  activeTab: string;
  onTabChange: (id: string) => void;
  showStoreLink?: boolean;
  children: React.ReactNode;
}) {
  const { profile, settings, signOut } = useAuth();
  const siteName = settings.siteName || 'Affiliate Hub';
  const siteLogo = settings.siteLogo || '';

  return (
    <div className="min-h-screen bg-[#f6f4ee] flex flex-col md:flex-row">
      {/* Desktop / Tablet Sidebar (RTL Right Side) */}
      <aside className="hidden md:flex md:flex-col md:w-64 md:shrink-0 bg-white border-l border-[#e4ded0] sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-[#efeae0] flex items-center gap-2.5">
          {siteLogo ? (
            <SafeImage
              src={siteLogo}
              alt={siteName}
              className="w-8 h-8 rounded-lg object-cover border border-[#e4ded0] shrink-0"
            />
          ) : null}
          <a href="#/dash" className="font-display text-lg font-extrabold brand-text truncate">
            {siteName}
          </a>
        </div>

        <div className="px-5 py-4 border-b border-[#efeae0]">
          <p className="text-xs text-[#6e7f7b]">{title}</p>
          <p className="text-sm font-bold text-[#111c1a] truncate mt-0.5">{profile?.storeName || profile?.name}</p>
          <p className="text-xs text-[#6e7f7b] mt-0.5">{profile ? ROLE_LABELS[profile.role] : ''}</p>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            const Icon = getTabIcon(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#e7f3f1] brand-text font-bold'
                    : 'text-[#4b5d59] hover:bg-[#f6f4ee] hover:text-[#111c1a]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#efeae0] space-y-2">
          {showStoreLink && profile ? (
            <a
              href={getStoreUrl(profile.uid)}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#0d6e64] bg-[#e7f3f1] hover:bg-[#d7ebe7] transition-colors whitespace-nowrap"
            >
              <span>عرض متجري</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : null}
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#4b5d59] border border-[#e4ded0] hover:bg-[#f6f4ee] hover:text-[#111c1a] transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Header */}
        <header className="md:hidden sticky top-0 z-30 bg-white border-b border-[#e4ded0] h-14 px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {siteLogo ? (
              <SafeImage
                src={siteLogo}
                alt={siteName}
                className="w-7 h-7 rounded-lg object-cover border border-[#e4ded0] shrink-0"
              />
            ) : null}
            <span className="font-display text-base font-extrabold brand-text truncate">{siteName}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {showStoreLink && profile ? (
              <a
                href={getStoreUrl(profile.uid)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0d6e64] bg-[#e7f3f1] rounded-lg whitespace-nowrap"
              >
                <span>متجري</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => void signOut()}
              aria-label="تسجيل الخروج"
              className="p-2 rounded-lg border border-[#e4ded0] text-[#4b5d59]"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 md:pb-10">
          {children}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#e4ded0] flex items-center justify-around h-16 px-1 overflow-x-auto gap-0.5">
          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            const Icon = getTabIcon(tab.id);
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`min-w-[58px] flex-1 flex flex-col items-center justify-center gap-1 py-1 text-[11px] font-medium whitespace-nowrap ${
                  active ? 'brand-text font-bold' : 'text-[#6e7f7b]'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[68px]">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
