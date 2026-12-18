import React, { useState } from 'react';
import { UserPlus, LogIn, ShieldCheck, Trash2 } from 'lucide-react';
import Modal from './Modal';
import { vsg } from '../lib/bridge';
import { t } from '../lib/i18n';

export default function AccountModal({ accounts, onClose, onDone, pushToast, initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode);
  const [nick, setNick] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const fn = mode === 'register' ? vsg.auth.register : vsg.auth.login;
      const res = await fn(nick.trim(), password);
      pushToast?.(mode === 'register' ? `Аккаунт ${nick} создан` : `Вход выполнен: ${nick}`, 'success');
      await onDone?.(res);
      onClose?.();
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function switchTo(name) {
    setBusy(true);
    try {
      const res = await vsg.auth.switch(name);
      await onDone?.(res);
      pushToast?.(`Аккаунт: ${name}`, 'success');
      onClose?.();
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(name) {
    setBusy(true);
    try {
      const res = await vsg.auth.remove(name);
      await onDone?.(res);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={mode === 'register' ? t('auth.register') : t('auth.login')}
      subtitle={t('auth.offlineNote')}
      onClose={onClose}
      icon={<ShieldCheck size={22} className="text-cyan-300" />}
    >
      <div className="flex gap-2 p-1 rounded-xl bg-black/30 border border-white/5 mb-4">
        <button
          type="button"
          className={`flex-1 btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-ghost !border-transparent'}`}
          onClick={() => setMode('login')}
        >
          <LogIn size={13} /> {t('auth.login')}
        </button>
        <button
          type="button"
          className={`flex-1 btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-ghost !border-transparent'}`}
          onClick={() => setMode('register')}
        >
          <UserPlus size={13} /> {t('auth.register')}
        </button>
      </div>

      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="label">{t('auth.nick')}</label>
          <input
            className="input font-mono"
            value={nick}
            onChange={(e) => setNick(e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16))}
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
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
          <div className="mt-1 text-[10px] text-cw-muted">{t('auth.passwordHint')}</div>
        </div>
        {error ? <div className="text-[12px] text-rose-300 bg-rose-500/10 border border-rose-500/20 rounded-lg px-3 py-2">{error}</div> : null}
        <button type="submit" className="btn btn-primary w-full !py-3" disabled={busy || nick.length < 3 || password.length < 4}>
          {mode === 'register' ? t('auth.submitRegister') : t('auth.submitLogin')}
        </button>
      </form>

      {accounts?.accounts?.length ? (
        <div className="mt-5">
          <div className="divider mb-3" />
          <div className="label">{t('home.account')}</div>
          <div className="space-y-1.5">
            {accounts.accounts.map((a) => (
              <div key={a.nick} className="flex items-center gap-2 rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cyan-400 to-violet-500 flex items-center justify-center text-[11px] font-black text-black">
                  {a.nick.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] font-semibold text-white truncate">{a.nick}</div>
                  <div className="text-[9px] font-mono text-cw-muted truncate">{a.uuid}</div>
                </div>
                {accounts.active === a.nick ? (
                  <span className="chip !text-[9px] !text-emerald-300 !border-emerald-400/30 !bg-emerald-400/10">активен</span>
                ) : (
                  <button type="button" className="btn btn-sm btn-ghost" onClick={() => switchTo(a.nick)} disabled={busy}>
                    {t('home.switch')}
                  </button>
                )}
                <button type="button" className="win-btn" onClick={() => remove(a.nick)} disabled={busy} title={t('common.remove')}>
                  <Trash2 size={14} className="text-rose-300" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
