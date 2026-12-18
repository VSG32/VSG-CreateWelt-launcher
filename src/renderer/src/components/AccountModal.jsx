import React, { useEffect, useMemo, useState } from 'react';
import {
  UserPlus, LogIn, ShieldCheck, Trash2, Copy, Check, KeyRound, LogOut, UserRound,
  CalendarDays, Clock3, RefreshCw, Loader2, AlertTriangle
} from 'lucide-react';
import Modal from './Modal';
import Avatar from './Avatar';
import { vsg } from '../lib/bridge';
import { t } from '../lib/i18n';

const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

function fmtDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function emptyForm() {
  return { nick: '', password: '', confirm: '', current: '' };
}

export default function AccountModal({ accounts, onClose, onDone, pushToast, initialMode = 'login' }) {
  const list = accounts?.accounts || [];
  const activeName = accounts?.active || '';
  const active = useMemo(() => list.find((a) => a.nick === activeName) || null, [list, activeName]);

  const [mode, setMode] = useState(() => (active ? 'manage' : initialMode));
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState('');

  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function clearForm() {
    setForm(emptyForm());
    setError('');
  }

  function switchMode(next) {
    setMode(next);
    setError('');
    if (next !== 'password') setForm((prev) => ({ ...prev, password: '', confirm: '', current: '' }));
  }

  async function submitAuth(e) {
    e.preventDefault();
    setError('');
    if (!NICK_RE.test(form.nick.trim())) {
      setError('Ник: 3–16 символов, латиница, цифры и _.');
      return;
    }
    if (form.password.length < 4) {
      setError('Пароль должен быть не короче 4 символов.');
      return;
    }
    if (mode === 'register' && form.password !== form.confirm) {
      setError('Пароли не совпадают.');
      return;
    }
    setBusy(true);
    try {
      const res = mode === 'register'
        ? await vsg.auth.register(form.nick.trim(), form.password)
        : await vsg.auth.login(form.nick.trim(), form.password);
      pushToast?.(mode === 'register' ? `Аккаунт ${res.account?.nick || form.nick} создан` : `Вход выполнен: ${res.account?.nick || form.nick}`, 'success');
      clearForm();
      setMode('manage');
      await onDone?.(res);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setError('');
    if (!active) return;
    if (form.current.length < 1) {
      setError('Введите текущий пароль.');
      return;
    }
    if (form.password.length < 4) {
      setError('Новый пароль должен быть не короче 4 символов.');
      return;
    }
    if (form.password !== form.confirm) {
      setError('Новые пароли не совпадают.');
      return;
    }
    setBusy(true);
    try {
      await vsg.auth.changePassword(active.nick, form.current, form.password);
      pushToast?.('Пароль изменён', 'success');
      clearForm();
      setMode('manage');
      await onDone?.({ active: active.nick });
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }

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

  const tabs = [
    { id: 'manage', label: 'Аккаунты', icon: UserRound },
    { id: 'login', label: t('auth.login'), icon: LogIn },
    { id: 'register', label: t('auth.register'), icon: UserPlus }
  ];

  return (
    <Modal
      title={active ? 'Профиль и аккаунты' : t('auth.title')}
      subtitle={t('auth.offlineNote')}
      onClose={onClose}
      maxWidth={640}
      icon={<ShieldCheck size={22} className="text-cyan-300" />}
    >
      {active ? (
        <div className="vsg-profile-card">
          <Avatar nick={active.nick} size={64} online />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <div className="text-[17px] font-bold text-white truncate">{active.nick}</div>
              <span className="chip !text-[9px] !text-emerald-300 !border-emerald-400/30 !bg-emerald-400/10">активен · offline</span>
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
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => switchMode('password')}>
              <KeyRound size={12} /> Пароль
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={logout} disabled={busy}>
              <LogOut size={12} /> {t('home.logout')}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-white/10 bg-white/[0.02] px-4 py-4 text-center">
          <div className="text-[13px] font-semibold text-white">{t('home.noAccount')}</div>
          <div className="mt-1 text-[11px] text-cw-muted">{t('home.noAccountHint')}</div>
        </div>
      )}

      <div className="flex gap-2 p-1 rounded-xl bg-black/30 border border-white/5 mt-4 mb-4">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`flex-1 btn btn-sm ${mode === id ? 'btn-primary' : 'btn-ghost !border-transparent'}`}
            onClick={() => switchMode(id)}
          >
            <Icon size={13} /> {label}
          </button>
        ))}
      </div>

      {mode === 'manage' ? (
        <div className="space-y-2">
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
            <div className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center text-[11px] text-cw-muted">
              {t('home.noAccountHint')}
            </div>
          )}
        </div>
      ) : null}

      {(mode === 'login' || mode === 'register') ? (
        <form onSubmit={submitAuth} className="space-y-3">
          <div>
            <label className="label">{t('auth.nick')}</label>
            <input
              className="input font-mono"
              value={form.nick}
              onChange={(e) => setField('nick', e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16))}
              placeholder="Steve"
              autoFocus
              spellCheck={false}
            />
            <div className="mt-1 text-[10px] text-cw-muted">{t('auth.nickHint')}</div>
          </div>
          <div>
            <label className="label">{t('auth.password')}</label>
            <input
              className="input"
              type="password"
              value={form.password}
              onChange={(e) => setField('password', e.target.value)}
              placeholder="••••••••"
            />
            <div className="mt-1 text-[10px] text-cw-muted">{t('auth.passwordHint')}</div>
          </div>
          {mode === 'register' ? (
            <div>
              <label className="label">Повторите пароль</label>
              <input
                className="input"
                type="password"
                value={form.confirm}
                onChange={(e) => setField('confirm', e.target.value)}
                placeholder="••••••••"
              />
            </div>
          ) : null}
          <button type="submit" className="btn btn-primary w-full !py-3" disabled={busy || form.nick.length < 3 || form.password.length < 4}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : mode === 'register' ? <UserPlus size={15} /> : <LogIn size={15} />}
            {mode === 'register' ? t('auth.submitRegister') : t('auth.submitLogin')}
          </button>
        </form>
      ) : null}

      {mode === 'password' ? (
        active ? (
          <form onSubmit={changePassword} className="space-y-3">
            <div className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-[11px] text-cw-muted">
              Пароль для аккаунта <span className="font-semibold text-white">{active.nick}</span>. Он не связан с Mojang/Microsoft.
            </div>
            <div>
              <label className="label">Текущий пароль</label>
              <input className="input" type="password" value={form.current} onChange={(e) => setField('current', e.target.value)} placeholder="••••••••" autoFocus />
            </div>
            <div>
              <label className="label">Новый пароль</label>
              <input className="input" type="password" value={form.password} onChange={(e) => setField('password', e.target.value)} placeholder="••••••••" />
            </div>
            <div>
              <label className="label">Повторите новый пароль</label>
              <input className="input" type="password" value={form.confirm} onChange={(e) => setField('confirm', e.target.value)} placeholder="••••••••" />
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" className="btn btn-ghost" onClick={() => switchMode('manage')}>{t('common.cancel')}</button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? <Loader2 size={14} className="animate-spin" /> : <KeyRound size={14} />} Сохранить пароль
              </button>
            </div>
          </form>
        ) : (
          <div className="text-[12px] text-cw-muted">Сначала войдите в аккаунт.</div>
        )
      ) : null}

      {error ? (
        <div className="mt-3 text-[12px] text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2 whitespace-pre-line">
          {error}
        </div>
      ) : null}
    </Modal>
  );
}
