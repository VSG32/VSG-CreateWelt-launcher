import React, { useEffect, useState } from 'react';
import { UserRound, Copy, Check, CalendarDays, Clock3, Settings2, UserPlus, RefreshCw } from 'lucide-react';
import Avatar from './Avatar';
import { vsg } from '../lib/bridge';
import { t } from '../lib/i18n';

function fmtDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('ru-RU');
}

export default function AccountHud({ accounts, onAccount, onRefresh, pushToast }) {
  const list = accounts?.accounts || [];
  const active = list.find((a) => a.nick === accounts?.active) || null;
  const others = list.filter((a) => a.nick !== accounts?.active);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copyUuid() {
    if (!active?.uuid) return;
    try {
      if (vsg.clipboard?.write) await vsg.clipboard.write(active.uuid);
      else await navigator.clipboard.writeText(active.uuid);
      setCopied(true);
      pushToast?.('UUID скопирован', 'success');
    } catch {
      pushToast?.('Не удалось скопировать UUID', 'error');
    }
  }

  async function quickSwitch(nick) {
    setBusy(nick);
    try {
      await vsg.auth.switch(nick);
      pushToast?.(`Аккаунт: ${nick}`, 'success');
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="acct-hud">
      <div className="acct-hud-top">
        <div className="section-title !text-[14px]">Аккаунт</div>
        <span className={`acct-status ml-auto ${active ? 'on' : ''}`}>{active ? 'offline · активен' : 'гость'}</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onAccount}>
          {active ? <Settings2 size={12} /> : <UserPlus size={12} />}
          {active ? 'Управление' : t('home.login')}
        </button>
      </div>

      {active ? (
        <div className="acct-hud-body">
          <Avatar nick={active.nick} size={62} online />
          <div className="min-w-0 flex-1">
            <div className="acct-hud-nick">{active.nick}</div>
            <button type="button" className="vsg-uuid" onClick={copyUuid} title="Скопировать UUID">
              <span className="truncate">{active.uuid}</span>
              {copied ? <Check size={11} className="text-emerald-300 shrink-0" /> : <Copy size={11} className="shrink-0" />}
            </button>
            <div className="vsg-profile-meta">
              <span><CalendarDays size={10} /> с {fmtDate(active.createdAt)}</span>
              <span><Clock3 size={10} /> вход: {fmtDate(active.lastLoginAt)}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="acct-hud-empty">
          <div className="acct-hud-ic"><UserRound size={22} /></div>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-white">{t('home.noAccount')}</div>
            <div className="text-[10px] text-cw-muted mt-0.5">{t('home.noAccountHint')}</div>
          </div>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAccount}>
            <UserPlus size={13} /> Создать
          </button>
        </div>
      )}

      {others.length ? (
        <div className="acct-hud-switch">
          <span className="acct-hud-switch-label">Быстрое переключение</span>
          {others.slice(0, 4).map((a) => (
            <button
              key={a.nick}
              type="button"
              className="acct-switch-chip"
              onClick={() => quickSwitch(a.nick)}
              disabled={Boolean(busy)}
              title={`Переключиться на ${a.nick}`}
            >
              <Avatar nick={a.nick} size={18} />
              <span>{a.nick}</span>
              {busy === a.nick ? <RefreshCw size={11} className="animate-spin" /> : null}
            </button>
          ))}
          <button type="button" className="acct-switch-add" onClick={onAccount} title="Добавить аккаунт">
            <UserPlus size={12} />
          </button>
        </div>
      ) : null}
    </div>
  );
}
