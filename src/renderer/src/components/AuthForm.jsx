import React, { useState } from 'react';
import { UserPlus, LogIn, Loader2 } from 'lucide-react';
import { vsg } from '../lib/bridge';
import { t } from '../lib/i18n';

export const NICK_RE = /^[A-Za-z0-9_]{3,16}$/;

export default function AuthForm({ mode = 'login', onMode, onDone, pushToast, big = false, autoFocus = true }) {
  const [form, setForm] = useState({ nick: '', password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function setField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function switchMode(next) {
    setError('');
    setForm({ nick: '', password: '', confirm: '' });
    onMode?.(next);
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    const nick = form.nick.trim();
    if (!NICK_RE.test(nick)) {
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
        ? await vsg.auth.register(nick, form.password)
        : await vsg.auth.login(nick, form.password);
      pushToast?.(
        mode === 'register' ? `Аккаунт ${res.account?.nick || nick} создан` : `Вход выполнен: ${res.account?.nick || nick}`,
        'success'
      );
      setForm({ nick: '', password: '', confirm: '' });
      await onDone?.(res);
    } catch (err) {
      setError(err?.message || String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={`acct-form ${big ? 'big' : ''}`}>
      <div className="acct-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={`acct-tab ${mode === 'login' ? 'on' : ''}`}
          onClick={() => switchMode('login')}
        >
          <LogIn size={14} /> {t('auth.login')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={`acct-tab ${mode === 'register' ? 'on' : ''}`}
          onClick={() => switchMode('register')}
        >
          <UserPlus size={14} /> {t('auth.register')}
        </button>
      </div>

      <div className="acct-field">
        <label className="label">{t('auth.nick')}</label>
        <input
          className="input font-mono"
          value={form.nick}
          onChange={(e) => setField('nick', e.target.value.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16))}
          placeholder="Steve"
          autoFocus={autoFocus}
          spellCheck={false}
          autoComplete="username"
        />
        <div className="acct-hint">{t('auth.nickHint')}</div>
      </div>

      <div className="acct-field">
        <label className="label">{t('auth.password')}</label>
        <input
          className="input"
          type="password"
          value={form.password}
          onChange={(e) => setField('password', e.target.value)}
          placeholder="••••••••"
          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
        />
        <div className="acct-hint">{t('auth.passwordHint')}</div>
      </div>

      {mode === 'register' ? (
        <div className="acct-field">
          <label className="label">Повторите пароль</label>
          <input
            className="input"
            type="password"
            value={form.confirm}
            onChange={(e) => setField('confirm', e.target.value)}
            placeholder="••••••••"
            autoComplete="new-password"
          />
        </div>
      ) : null}

      {error ? <div className="acct-error">{error}</div> : null}

      <button
        type="submit"
        className={`btn btn-primary w-full ${big ? 'acct-submit' : '!py-3'}`}
        disabled={busy || form.nick.length < 3 || form.password.length < 4}
      >
        {busy ? <Loader2 size={15} className="animate-spin" /> : mode === 'register' ? <UserPlus size={15} /> : <LogIn size={15} />}
        {mode === 'register' ? t('auth.submitRegister') : t('auth.submitLogin')}
      </button>
    </form>
  );
}
