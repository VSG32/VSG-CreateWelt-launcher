import React, { useState } from 'react';
import { ShieldCheck, LogIn, ArrowRight, UserRound, Server, Cpu } from 'lucide-react';
import AuthForm from './AuthForm';
import Avatar from './Avatar';
import { vsg } from '../lib/bridge';
import { t } from '../lib/i18n';

export default function AccountOnboarding({ accounts = [], server, version, background, onSkip, onDone, pushToast }) {
  const [mode, setMode] = useState(accounts.length ? 'login' : 'register');
  const [busy, setBusy] = useState('');

  async function quickSwitch(nick) {
    setBusy(nick);
    try {
      const res = await vsg.auth.switch(nick);
      pushToast?.(`Аккаунт: ${nick}`, 'success');
      await onDone?.(res);
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="acct-onboard" role="dialog" aria-modal="true" aria-label="Вход в аккаунт">
      <div className="acct-onboard-bg" style={{ backgroundImage: `url("${background}")` }} />
      <div className="acct-onboard-wrap">
        <div className="acct-login-card">
          <img src="./logo.png" alt="" className="acct-logo" />
          <h1>
            Вход в <span className="gradient-text">CreateWelt</span>
          </h1>
          <p className="acct-sub">
            Offline-аккаунт: ник и пароль. Mojang/Microsoft не используются, пароль хранится локально в виде bcrypt-хэша.
          </p>

          {accounts.length ? (
            <div className="acct-quick">
              <div className="acct-quick-title">Сохранённые аккаунты</div>
              <div className="acct-quick-list">
                {accounts.slice(0, 4).map((a) => (
                  <button
                    key={a.nick}
                    type="button"
                    className="acct-quick-btn"
                    onClick={() => quickSwitch(a.nick)}
                    disabled={Boolean(busy)}
                  >
                    <Avatar nick={a.nick} size={26} />
                    <span>{a.nick}</span>
                    {busy === a.nick ? <span className="acct-quick-busy" /> : <ArrowRight size={13} />}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <AuthForm
            mode={mode}
            onMode={setMode}
            big
            autoFocus={!accounts.length}
            pushToast={pushToast}
            onDone={async (res) => {
              await onDone?.(res);
            }}
          />

          <button type="button" className="acct-skip" onClick={onSkip}>
            Продолжить без входа
          </button>

          <div className="acct-trust">
            <ShieldCheck size={15} />
            <span>Античит и подписи Ed25519 остаются включёнными. Аккаунт нужен только для offline-входа.</span>
          </div>
        </div>

        <div className="acct-art">
          <div className="acct-art-glow" />
          <img src="./logo.png" alt="" className="acct-art-logo" />
          <div className="acct-art-name">VSG · CreateWelt</div>
          <div className="acct-art-tag">Minecraft 1.21.1 · NeoForge</div>
          <div className="acct-art-facts">
            <div>
              <Server size={14} />
              <span>{server || 'createwelt.play.ski:25565'}</span>
            </div>
            <div>
              <Cpu size={14} />
              <span>Буст клиента и античит</span>
            </div>
            <div>
              <UserRound size={14} />
              <span>Несколько offline-аккаунтов</span>
            </div>
          </div>
          <div className="acct-art-version">{version ? `v${version}` : ''}</div>
        </div>
      </div>
    </div>
  );
}
