import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck, Trash2, Copy, Check, KeyRound, LogOut, UserRound,
  CalendarDays, Clock3, RefreshCw, Loader2, AlertTriangle, UserPlus, LogIn, Users
} from 'lucide-react';
import Modal from './Modal';
import Avatar from './Avatar';
import AuthForm from './AuthForm';
import { vsg } from '../lib/bridge';
import { t } from '../lib/i18n';

function fmtDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function AccountModal({ accounts, onClose, onDone, pushToast, initialMode = 'login' }) {
  const list = accounts?.accounts || [];
  const activeName = accounts?.active || '';
  const active = useMemo(() => list.find((a) => a.nick === activeName) || null, [list, activeName]);

  const [mode, setMode] = useState(() => (active ? 'manage' : initialMode));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');
  const [pwd, setPwd] = useState({ current: '', next: '', confirm: '' });
  const [pwdBusy, setPwdBusy] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  useEffect(() => {
    if (active && mode === 'register') setMode('manage');
  }, [active, mode]);

  async function switchTo(name) {
    setBusy(true);
    setError('');
    try {
      const res = await vsg.auth.switch(name);
      pushToast?.(`Аккаунт: ${name}`, 'success');
      await onDone?.(res);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(name) {
    if (confirmDelete !== name) {
      setConfirmDelete(name);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await vsg.auth.remove(name);
      setConfirmDelete('');
      pushToast?.(`Аккаунт ${name} удалён`, 'success');
      await onDone?.(res);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    setError('');
    try {
      await vsg.auth.logout();
      pushToast?.(t('home.logout'), 'info');
      setMode('login');
      await onDone?.({ active: '' });
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }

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

  async function changePassword(e) {
    e.preventDefault();
    setError('');
    if (!active) return;
    if (pwd.current.length < 1) {
      setError('Введите текущий пароль.');
      return;
    }
    if (pwd.next.length < 4) {
      setError('Новый пароль должен быть не короче 4 символов.');
      return;
    }
    if (pwd.next !== pwd.confirm) {
      setError('Новые пароли не совпадают.');
      return;
    }
    setPwdBusy(true);
    try {
      await vsg.auth.changePassword(active.nick, pwd.current, pwd.next);
      pushToast?.('Пароль изменён', 'success');
      setPwd({ current: '', next: '', confirm: '' });
      setMode('manage');
      await onDone?.({ active: active.nick });
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setPwdBusy(false);
    }
  }

  const tabs = [
    { id: 'manage', label: 'Аккаунты', icon: Users },
    { id: 'login', label: t('auth.login'), icon: LogIn },
    { id: 'register', label: t('auth.register'), icon: UserPlus }
  ];

  return (
    <Modal
      title="VSG-аккаунт"
      subtitle={t('auth.offlineNote')}
      onClose={onClose}
      maxWidth={700}
      icon={<ShieldCheck size={22} className="text-cyan-300" />}
    >
      <div className="acct-hero">
        <img src="./logo.png" alt="" className="acct-hero-logo" />
        <div className="min-w-0 flex-1">
          <div className="acct-hero-title">CreateWelt · профиль игрока</div>
          <div className="acct-hero-sub">
            {active ? `Вы вошли как ${active.nick}. UUID и пароль — только на этом ПК.` : 'Offline-вход: ник и пароль, без Mojang/Microsoft.'}
          </div>
        </div>
        <span className={`acct-status ${active ? 'on' : ''}`}>{active ? 'активен' : 'гость'}</span>
      </div>

      {active ? (
        <div className="acct-profile">
          <Avatar nick={active.nick} size={66} online />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="text-[18px] font-bold text-white truncate">{active.nick}</div>
              <span className="chip !text-[9px] !text-emerald-300 !border-emerald-400/30 !bg-emerald-400/10">offline · активен</span>
            </div>
            <button type="button" className="vsg-uuid" onClick={copyUuid} title="Скопировать UUID">
              <span className="truncate">{active.uuid}</span>
              {copied ? <Check size={12} className="text-emerald-300 shrink-0" /> : <Copy size={12} className="shrink-0" />}
            </button>
            <div className="vsg-profile-meta">
              <span><CalendarDays size={11} /> создан: {fmtDate(active.createdAt)}</span>
              <span><Clock3 size={11} /> вход: {fmtDate(active.lastLoginAt)}</span>
            </div>
          </div>
          <div className="flex flex-col gap-1.5 shrink-0">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode('password')}>
              <KeyRound size={12} /> Пароль
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={logout} disabled={busy}>
              <LogOut size={12} /> {t('home.logout')}
            </button>
          </div>
        </div>
      ) : (
        <div className="acct-empty">
          <div className="acct-empty-ic"><UserRound size={24} /></div>
          <div>
            <div className="text-[13px] font-semibold text-white">{t('home.noAccount')}</div>
            <div className="mt-1 text-[11px] text-cw-muted">{t('home.noAccountHint')}</div>
          </div>
          <button type="button" className="btn btn-primary btn-sm ml-auto" onClick={() => setMode(list.length ? 'login' : 'register')}>
            <UserPlus size={13} /> {list.length ? t('auth.login') : t('common.create')}
          </button>
        </div>
      )}

      <div className="acct-segs mt-4">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`acct-seg ${mode === id || (mode === 'password' && id === 'manage') ? 'on' : ''}`}
            onClick={() => { setMode(id); setError(''); setConfirmDelete(''); }}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      {mode === 'manage' ? (
        <div className="space-y-2 mt-3">
          {list.length ? list.map((a) => (
            <div key={a.nick} className={`vsg-account-row ${accounts?.active === a.nick ? 'on' : ''}`}>
              <Avatar nick={a.nick} size={38} online={accounts?.active === a.nick} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold text-white truncate">{a.nick}</span>
                  {accounts?.active === a.nick ? <span className="chip !text-[8px] !text-emerald-300 !border-emerald-400/30 !bg-emerald-400/10">активен</span> : null}
                </div>
                <div className="text-[9px] font-mono text-cw-muted truncate">{a.uuid}</div>
              </div>
              {accounts?.active === a.nick ? (
                <span className="text-[10px] text-emerald-300 flex items-center gap-1"><Check size={12} /> выбран</span>
              ) : (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => switchTo(a.nick)} disabled={busy}>
                  <RefreshCw size={12} /> {t('home.switch')}
                </button>
              )}
              <button
                type="button"
                className={`win-btn !w-8 !h-8 ${confirmDelete === a.nick ? '!bg-rose-500/20' : ''}`}
                onClick={() => remove(a.nick)}
                disabled={busy}
                title={confirmDelete === a.nick ? 'Нажмите ещё раз для удаления' : t('common.remove')}
              >
                {confirmDelete === a.nick ? <AlertTriangle size={13} className="text-rose-300" /> : <Trash2 size={13} className="text-rose-300" />}
              </button>
            </div>
          )) : (
            <div className="acct-empty !py-6">
              <div className="acct-empty-ic"><UserRound size={20} /></div>
              <div>
                <div className="text-[12px] font-semibold text-white">Пока нет аккаунтов</div>
                <div className="mt-1 text-[11px] text-cw-muted">Создайте первый offline-аккаунт на вкладке «Регистрация».</div>
              </div>
            </div>
          )}
        </div>
      ) : null}

      {(mode === 'login' || mode === 'register') ? (
        <div className="mt-3">
          <AuthForm
            mode={mode}
            onMode={setMode}
            autoFocus
            pushToast={pushToast}
            onDone={async (res) => {
              setMode('manage');
              await onDone?.(res);
            }}
          />
        </div>
      ) : null}

      {mode === 'password' ? (
        active ? (
          <form onSubmit={changePassword} className="space-y-3 mt-3">
            <div className="acct-note">
              Пароль для аккаунта <span className="font-semibold text-white">{active.nick}</span>. Он не связан с Mojang/Microsoft и хранится как bcrypt-хэш.
            </div>
            <div className="acct-field">
              <label className="label">Текущий пароль</label>
              <input className="input" type="password" value={pwd.current} onChange={(e) => setPwd((p) => ({ ...p, current: e.target.value }))} placeholder="••••••••" autoFocus />
            </div>
            <div className="acct-field">
              <label className="label">Новый пароль</label>
              <input className="input" type="password" value={pwd.next} onChange={(e) => setPwd((p) => ({ ...p, next: e.target.value }))} placeholder="••••••••" />
            </div>
            <div className="acct-field">
              <label className="label">Повторите новый пароль</label>
              <input className="input" type="password" value={pwd.confirm} onChange={(e) => setPwd((p) => ({ ...p, confirm: e.target.value }))} placeholder="••••••••" />
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" className="btn btn-ghost" onClick={() => setMode('manage')}>{t('common.cancel')}</button>
              <button type="submit" className="btn btn-primary" disabled={pwdBusy}>
                {pwdBusy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Сохранить пароль
              </button>
            </div>
          </form>
        ) : (
          <div className="acct-note mt-3">Сначала войдите в аккаунт.</div>
        )
      ) : null}

      {error ? <div className="acct-error mt-3">{error}</div> : null}
    </Modal>
  );
}
