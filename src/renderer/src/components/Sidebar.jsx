import React from 'react';
import { Home, Package, Zap, Settings, ShieldCheck, ShieldAlert, Server } from 'lucide-react';
import { t } from '../lib/i18n';

const ITEMS = [
  { id: 'home', icon: Home, label: 'nav.home' },
  { id: 'mods', icon: Package, label: 'nav.mods' },
  { id: 'boost', icon: Zap, label: 'nav.boost' },
  { id: 'settings', icon: Settings, label: 'nav.settings' }
];

export default function Sidebar({ tab, onTab, anticheatOk, serverOnline, appVersion }) {
  return (
    <aside className="sidebar">
      <div className="px-2 pb-4 mb-2">
        <div className="text-[10px] uppercase tracking-[0.2em] text-cw-muted/70">VSG</div>
        <div className="text-[26px] leading-none font-black tracking-tight gradient-text">CreateWelt</div>
        <div className="mt-1 text-[10px] uppercase tracking-[0.16em] text-cw-muted/80">1.21.1 · NeoForge</div>
      </div>

      <nav className="flex flex-col gap-1">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${tab === item.id ? 'active' : ''}`}
              onClick={() => onTab(item.id)}
            >
              <Icon size={18} className="nav-icon" />
              {t(item.label)}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto space-y-2">
        <div className="glass !rounded-xl px-3 py-3">
          <div className="flex items-center gap-2 text-[11px]">
            {anticheatOk ? (
              <ShieldCheck size={15} className="text-emerald-400" />
            ) : (
              <ShieldAlert size={15} className="text-rose-400" />
            )}
            <span className="font-semibold text-cw-text">Античит</span>
            <span className={`ml-auto status-dot ${anticheatOk ? 'bg-emerald-400 text-emerald-400' : 'bg-rose-400 text-rose-400'}`} />
          </div>
          <div className="mt-1 text-[10px] text-cw-muted">
            {anticheatOk ? t('home.anticheatOk') : t('home.anticheatBad')}
          </div>
        </div>
        <div className="glass !rounded-xl px-3 py-3">
          <div className="flex items-center gap-2 text-[11px]">
            <Server size={15} className="text-cyan-300" />
            <span className="font-semibold text-cw-text">Сервер</span>
            <span className={`ml-auto status-dot ${serverOnline ? 'bg-emerald-400 text-emerald-400' : 'bg-amber-400 text-amber-400'}`} />
          </div>
          <div className="mt-1 text-[10px] text-cw-muted truncate">createwelt.play.ski</div>
        </div>
        <div className="px-2 pt-1 text-[10px] text-cw-muted/50 font-mono">launcher v{appVersion}</div>
      </div>
    </aside>
  );
}
