import React from 'react';
import { Home, Package, Zap, Settings, ShieldCheck, ShieldAlert, Server, History, Shirt } from 'lucide-react';
import { t } from '../lib/i18n';

const ITEMS = [
  { id: 'home', icon: Home, label: 'nav.home' },
  { id: 'mods', icon: Package, label: 'nav.mods' },
  { id: 'style', icon: Shirt, label: 'nav.style' },
  { id: 'boost', icon: Zap, label: 'nav.boost' },
  { id: 'updates', icon: History, label: 'nav.updates' },
  { id: 'settings', icon: Settings, label: 'nav.settings' }
];

export default function Sidebar({ tab, onTab, anticheatOk, serverOnline, serverHost, appVersion, hasUnreadUpdates }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <img src="./logo.png" alt="" className="sidebar-brand-logo" draggable={false} />
        <div className="min-w-0">
          <div className="sidebar-brand-kicker">VSG</div>
          <div className="sidebar-brand-name">CreateWelt</div>
          <div className="sidebar-brand-sub">1.21.1 · NeoForge</div>
        </div>
      </div>

      <div className="sidebar-nav-label">Лаунчер</div>
      <nav className="flex flex-col gap-1">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${tab === item.id ? 'active' : ''}`}
              aria-current={tab === item.id ? 'page' : undefined}
              onClick={() => onTab(item.id)}
            >
              <Icon size={17} className="nav-icon" />
              <span>{t(item.label)}</span>
              {item.id === 'updates' && hasUnreadUpdates ? <span className="nav-badge">Новое</span> : null}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2">
        <div className="sidebar-status">
          <div className="sidebar-status-row">
            {anticheatOk == null ? <ShieldCheck size={15} /> : anticheatOk ? (
              <ShieldCheck size={15} className="text-emerald-400" />
            ) : (
              <ShieldAlert size={15} className="text-rose-400" />
            )}
            <span className="font-semibold text-cw-text">Античит</span>
            <span className={`ml-auto status-dot ${anticheatOk == null ? 'bg-slate-400' : anticheatOk ? 'bg-emerald-400 text-emerald-400' : 'bg-rose-400 text-rose-400'}`} />
          </div>
          <div className="sidebar-status-hint">
            {anticheatOk == null ? 'Проверяем…' : anticheatOk ? t('home.anticheatOk') : t('home.anticheatBad')}
          </div>
        </div>
        <div className="sidebar-status">
          <div className="sidebar-status-row">
            <Server size={15} className="text-cw-accent-soft" />
            <span className="font-semibold text-cw-text">Сервер</span>
            <span className={`ml-auto status-dot ${serverOnline ? 'bg-emerald-400 text-emerald-400' : 'bg-amber-400 text-amber-400'}`} />
          </div>
          <div className="sidebar-status-hint truncate">{serverHost}</div>
        </div>
        <div className="sidebar-footer">launcher v{appVersion}</div>
      </div>
    </aside>
  );
}
