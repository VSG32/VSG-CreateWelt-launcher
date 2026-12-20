import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ShieldAlert, ShieldCheck, Sparkles, Trash2, CheckCircle2 } from 'lucide-react';
import TitleBar from './components/TitleBar';
import Sidebar from './components/Sidebar';
import SplashOverlay from './components/SplashOverlay';
import AccountModal from './components/AccountModal';
import AccountOnboarding from './components/AccountOnboarding';
import Modal from './components/Modal';
import Toast from './components/Toast';
import UpdateBanner from './components/UpdateBanner';
import WhatsNewModal from './components/WhatsNewModal';
import Home from './pages/Home';
import Mods from './pages/Mods';
import Boost from './pages/Boost';
import Style from './pages/Style';
import Settings from './pages/Settings';
import Updates from './pages/Updates';
import { vsg } from './lib/bridge';
import { t } from './lib/i18n';
import { BACKGROUNDS, bgUrl, pickBackground } from './lib/format';
import changelogData from '@changelog';
import {
  hasUnreadUpdates,
  markSeenPatch,
  shouldShowWhatsNew,
  sortReleases
} from '@shared/changelog.mjs';

const INITIAL_PROGRESS = { title: 'Проверка файлов…', percent: 0, detail: '' };

export default function App() {
  const [appState, setAppState] = useState(null);
  const [tab, setTab] = useState('home');
  const [server, setServer] = useState(null);
  const [anticheat, setAnticheat] = useState(null);
  const [toast, setToast] = useState(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [onboardingSkips, setOnboardingSkips] = useState(0);
  const [accountMode, setAccountMode] = useState('register');
  const [install, setInstall] = useState({ active: false, progress: INITIAL_PROGRESS, error: null });
  const [playState, setPlayState] = useState({ active: false, title: '', error: '', running: false });
  const [playReport, setPlayReport] = useState(null);
  const [modWarnings, setModWarnings] = useState(null);
  const [updateState, setUpdateState] = useState(null);
  const [updateProgress, setUpdateProgress] = useState(null);
  const [updating, setUpdating] = useState(false);
  const [boostPrompt, setBoostPrompt] = useState(false);
  const [whitelistTarget, setWhitelistTarget] = useState(null);
  const [understand, setUnderstand] = useState(false);
  const [whatsNew, setWhatsNew] = useState(null);
  const toastTimer = useRef(null);
  const startedRef = useRef(false);
  const whatsNewChecked = useRef(false);

  const releases = useMemo(() => sortReleases(changelogData?.releases), []);
  const lastSeenVersion = appState?.settings?.updates?.lastSeenVersion || '';
  const unreadUpdates = useMemo(
    () => hasUnreadUpdates(releases, lastSeenVersion),
    [releases, lastSeenVersion]
  );

  const background = useMemo(() => {
    const ui = appState?.settings?.ui;
    return bgUrl(pickBackground(ui?.backgroundMode, ui?.background, BACKGROUNDS));
  }, [appState?.settings?.ui?.backgroundMode, appState?.settings?.ui?.background]);

  const pushToast = useCallback((message, type = 'info') => {
    setToast({ message, type, id: Date.now() });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const state = await vsg.getState();
      setAppState(state);
      vsg.anticheat.status().then(setAnticheat).catch(console.error);
      vsg.server.status(false).then(setServer).catch(console.error);
      setPlayState((p) => ({ ...p, running: Boolean(state.gameRunning) }));
      return state;
    } catch (err) {
      console.error(err);
      return null;
    }
  }, []);

  const startInstall = useCallback(async (force = false) => {
    setInstall({ active: true, progress: INITIAL_PROGRESS, error: null });
    try {
      await vsg.install.start(force);
      const state = await refresh();
      setInstall((s) => ({ ...s, active: false, progress: { ...s.progress, percent: 100 } }));
      setAccountMode(state?.accounts?.accounts?.length ? 'login' : 'register');
      if (state && !state.settings.boost.askApplied) setBoostPrompt(true);
      return true;
    } catch (err) {
      setInstall((s) => ({ ...s, active: false, error: err?.message || String(err) }));
      return false;
    }
  }, [refresh]);

  useEffect(() => {
    refresh().then((state) => {
      if (!state) return;
      if (state.settings.updates?.auto_check !== false) {
        vsg.update.check().then(setUpdateState).catch(() => {});
      }
      setAccountMode(state.accounts.accounts.length ? 'login' : 'register');
      if (state.firstRun && !startedRef.current) {
        startedRef.current = true;
        startInstall(false);
      }
    });

    const offInstall = vsg.on('install:progress', (p) => {
      setInstall((s) => ({ ...s, active: !p.done && !p.error, progress: { ...s.progress, ...p }, error: p.error ? p.detail || p.title : null }));
      if (p.done) setInstall((s) => ({ ...s, active: false }));
    });
    const offPlay = vsg.on('play:progress', (p) => {
      setPlayState((s) => ({ ...s, active: !p.error, title: p.title || s.title, error: p.error ? p.detail || p.title : s.error }));
    });
    const offPlayState = vsg.on('play:state', (p) => {
      setPlayState((s) => ({ ...s, running: Boolean(p.running) }));
      if (!p.running) refresh();
    });
    const offExit = vsg.on('game-exit', () => {
      setPlayState({ active: false, title: '', error: '', running: false });
      refresh();
    });

    const offUpdate = vsg.on('update:available', (p) => setUpdateState(p));
    const offUpdateProgress = vsg.on('update:progress', (p) => {
      setUpdateProgress(p);
      if (p?.phase === 'download' || p?.phase === 'launch') setUpdating(true);
    });

    const interval = setInterval(() => {
      vsg.server.status(false).then(setServer);
    }, 60000);
    return () => {
      offInstall();
      offPlay();
      offPlayState();
      offExit();
      offUpdate();
      offUpdateProgress();
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const launchPlay = useCallback(async (bypassModWarnings = false) => {
    setPlayState({ active: true, title: 'Проверка античита…', error: '', running: false });
    try {
      const res = await vsg.play(bypassModWarnings);
      if (!res?.ok) {
        if (res?.error === 'MOD_WARNINGS' && res.warnings?.length) {
          setModWarnings(res.warnings);
          setPlayState({ active: false, title: '', error: '', running: false });
          return;
        }
        setPlayState((s) => ({ ...s, active: false, error: res?.message || 'Не удалось запустить игру' }));
        pushToast(res?.message || t('play.blocked'), 'error');
        refresh();
        return;
      }
      setPlayState({ active: false, title: '', error: '', running: true });
      const r = res.report || {};
      if ((r.removed?.length || 0) + (r.quarantined?.length || 0) + (r.suspicious?.length || 0) > 0) {
        setPlayReport(r);
      }
      refresh();
    } catch (err) {
      setPlayState({ active: false, error: err?.message || String(err), running: false });
      pushToast(err?.message || String(err), 'error');
    }
  }, [pushToast, refresh]);

  const onPlay = useCallback(() => launchPlay(false), [launchPlay]);

  useEffect(() => {
    if (!appState || whatsNewChecked.current) return;
    if (!appState.settings?.installed) return;
    whatsNewChecked.current = true;
    const decision = shouldShowWhatsNew({
      currentVersion: appState.appVersion,
      lastSeenVersion: appState.settings?.updates?.lastSeenVersion,
      releases
    });
    if (decision.show) setWhatsNew(decision.release);
  }, [appState, releases]);

  const acceptWhatsNew = useCallback(async () => {
    const version = appState?.appVersion;
    setWhatsNew(null);
    if (!version) return;
    try {
      const saved = await vsg.saveSettings(markSeenPatch(version));
      if (saved) setAppState((state) => (state ? { ...state, settings: saved } : state));
    } catch (err) {
      pushToast?.(err?.message || 'Не удалось сохранить прочитанную версию', 'error');
    }
  }, [appState?.appVersion, pushToast]);

  const disableConflictAndPlay = useCallback(async () => {
    const target = (modWarnings || []).find((w) => w.disable);
    try {
      if (target?.disable) {
        await vsg.mods.disable(target.disable);
        pushToast(`Мод отключён: ${target.disableName || target.disable}`, 'info');
      }
      setModWarnings(null);
      await refresh();
      await launchPlay(true);
    } catch (err) {
      pushToast(err?.message || 'Не удалось отключить мод', 'error');
    }
  }, [modWarnings, launchPlay, refresh, pushToast]);

  const installUpdate = useCallback(async () => {
    setUpdating(true);
    setUpdateProgress({ percent: 0, title: 'Скачивание обновления…' });
    try {
      const res = await vsg.update.install();
      if (!res?.ok) {
        setUpdating(false);
        setUpdateProgress(null);
        pushToast(res?.message || 'Не удалось запустить обновление', 'error');
      } else {
        pushToast('Обновление скачано. Лаунчер будет перезапущен.', 'info');
      }
    } catch (err) {
      setUpdating(false);
      setUpdateProgress(null);
      pushToast(err?.message || String(err), 'error');
    }
  }, [pushToast]);

  const restoreAnticheat = useCallback(async () => {
    const res = await vsg.anticheat.restore();
    if (res?.ok) {
      pushToast?.('Античит восстановлен и проверен', 'success');
      await refresh();
    } else {
      pushToast?.(res?.message || 'Не удалось восстановить античит', 'error');
    }
  }, [pushToast, refresh]);

  async function approveBoost() {
    await vsg.boost.applyPreset('balanced');
    await vsg.boost.apply();
    setBoostPrompt(false);
    pushToast('Буст «Баланс» применён', 'success');
    refresh();
  }

  async function skipBoost() {
    await vsg.saveSettings({ boost: { askApplied: true } });
    setBoostPrompt(false);
    refresh();
  }

  async function addWhitelist() {
    if (!whitelistTarget || !understand) return;
    try {
      await vsg.anticheat.whitelist({ filename: whitelistTarget.file, reason: 'Подтверждено пользователем' });
      pushToast(`Добавлен в whitelist: ${whitelistTarget.file}`, 'success');
      setWhitelistTarget(null);
      setUnderstand(false);
    } catch (err) {
      pushToast(err?.message || String(err), 'error');
    }
  }

  if (!appState) {
    return (
      <div className="app-shell">
        <div className="splash" style={{ backgroundImage: `url("${bgUrl(BACKGROUNDS[0])}")` }}>
          <div className="splash-card">
            <img src="./logo.png" alt="" className="w-20 h-20 mx-auto rounded-2xl" />
            <div className="mt-4 text-[12px] text-cw-muted animate-pulse">{t('common.loading')}</div>
          </div>
        </div>
      </div>
    );
  }

  const splashVisible = Boolean(install.active || install.error || !appState.settings.installed);
  const onboardingVisible = Boolean(
    !splashVisible &&
      appState.settings.installed &&
      !appState.accounts?.active &&
      !onboardingSkips &&
      !accountOpen
  );

  return (
    <div className="app-shell">
      <div className="app-bg" style={{ backgroundImage: `url("${background}")` }} />

      <TitleBar
        appVersion={appState.appVersion}
        onMinimize={() => vsg.window.minimize()}
        onMaximize={() => vsg.window.maximize()}
        onClose={() => vsg.window.close()}
      />

      <UpdateBanner
        update={updateState}
        onInstall={installUpdate}
        installing={updating}
        progress={updateProgress}
      />

      <div className="layout">
        <Sidebar
          tab={tab}
          onTab={setTab}
          anticheatOk={anticheat?.ok}
          serverHost={appState.settings.server.host}
          serverOnline={Boolean(server?.online)}
          appVersion={appState.appVersion}
          hasUnreadUpdates={unreadUpdates}
        />
        <main key={tab} className="content">
          {tab === 'home' ? (
            <Home
              background={background}
              state={appState}
              server={server}
              anticheat={anticheat}
              playState={playState}
              onPlay={onPlay}
              onAccount={() => setAccountOpen(true)}
              onRestoreAnticheat={restoreAnticheat}
              onRefresh={refresh}
              pushToast={pushToast}
              updateBlocked={Boolean(updateState?.blockPlay)}
              onGoTab={setTab}
            />
          ) : null}
          {tab === 'mods' ? (
            <Mods state={appState} onRefresh={refresh} pushToast={pushToast} onGoSettings={() => setTab('settings')} />
          ) : null}
          {tab === 'boost' ? <Boost state={appState} onRefresh={refresh} pushToast={pushToast} /> : null}
          {tab === 'style' ? <Style pushToast={pushToast} /> : null}
          {tab === 'updates' ? <Updates releases={releases} appVersion={appState.appVersion} /> : null}
          {tab === 'settings' ? (
            <Settings
              state={appState}
              anticheat={anticheat}
              onRefresh={refresh}
              onAccount={() => setAccountOpen(true)}
              onRestoreAnticheat={restoreAnticheat}
              pushToast={pushToast}
            />
          ) : null}
        </main>
      </div>

      {accountOpen ? (
        <AccountModal
          accounts={appState.accounts}
          initialMode={accountMode}
          onClose={() => setAccountOpen(false)}
          onDone={async (res) => {
            await refresh();
            if (res?.active) setAccountMode('login');
          }}
          pushToast={pushToast}
        />
      ) : null}

      {onboardingVisible ? (
        <AccountOnboarding
          accounts={appState.accounts?.accounts || []}
          server={`${appState.settings.server.host}:${appState.settings.server.port}`}
          version={appState.appVersion}
          background={background}
          onSkip={() => setOnboardingSkips((n) => n + 1)}
          onDone={async (res) => {
            await refresh();
            if (res?.active) setOnboardingSkips((n) => n + 1);
          }}
          pushToast={pushToast}
        />
      ) : null}

      {boostPrompt ? (
        <Modal
          title={t('home.firstBoostTitle')}
          subtitle={t('home.firstBoostText')}
          icon={<Sparkles size={22} className="text-cw-accent-soft" />}
          maxWidth={480}
        >
          <div className="flex gap-2 justify-end">
            <button type="button" className="btn btn-ghost" onClick={skipBoost}>{t('home.firstBoostNo')}</button>
            <button type="button" className="btn btn-primary" onClick={approveBoost}>{t('home.firstBoostYes')}</button>
          </div>
        </Modal>
      ) : null}

      {modWarnings ? (
        <Modal
          title="Проверка модов перед запуском"
          subtitle="Найдены проблемы совместимости. Запуск не заблокирован — выберите действие."
          icon={<AlertTriangle size={22} className="text-amber-300" />}
          onClose={() => setModWarnings(null)}
          maxWidth={620}
        >
          <div className="space-y-2">
            {modWarnings.map((w, i) => (
              <div key={`${w.code}-${w.filename}-${i}`} className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2 text-[11px] text-amber-100">
                <div className="font-semibold">{w.mod || w.filename}</div>
                <div className="mt-0.5">{w.reason}</div>
                {w.advice ? <div className="mt-1 text-[10px] text-amber-100/70">{w.advice}</div> : null}
              </div>
            ))}
          </div>
          <div className="flex gap-2 justify-end mt-4">
            <button type="button" className="btn btn-ghost" onClick={() => setModWarnings(null)}>Отмена</button>
            {(modWarnings || []).some((w) => w.disable) ? (
              <button type="button" className="btn btn-danger" onClick={disableConflictAndPlay}>
                <Trash2 size={14} /> Отключить конфликтующий мод
              </button>
            ) : null}
            <button type="button" className="btn btn-primary" onClick={() => { setModWarnings(null); launchPlay(true); }}>
              <ShieldCheck size={14} /> Запустить всё равно
            </button>
          </div>
        </Modal>
      ) : null}

      {playReport ? (
        <Modal
          title={t('play.removedTitle')}
          subtitle="Античит проверил папку mods перед запуском."
          icon={<ShieldAlert size={22} className="text-amber-300" />}
          onClose={() => setPlayReport(null)}
          maxWidth={620}
        >
          {playReport.removed?.length ? (
            <div className="mb-3">
              <div className="label text-rose-300">Удалено</div>
              {playReport.removed.map((r) => (
                <div key={r.file} className="flex items-center gap-2 text-[11px] text-cw-muted py-1 border-b border-white/5">
                  <Trash2 size={12} className="text-rose-300" /> <span className="font-mono">{r.file}</span>
                  <span className="ml-auto">{r.reason}</span>
                </div>
              ))}
            </div>
          ) : null}
          {playReport.quarantined?.length ? (
            <div className="mb-3">
              <div className="label text-amber-300">Карантин</div>
              {playReport.quarantined.map((r) => (
                <div key={r.file} className="flex items-center gap-2 text-[11px] text-cw-muted py-1 border-b border-white/5">
                  <AlertTriangle size={12} className="text-amber-300" /> <span className="font-mono">{r.file}</span>
                  <span className="ml-auto">{r.reason}</span>
                </div>
              ))}
            </div>
          ) : null}
          {playReport.suspicious?.length ? (
            <div>
              <div className="label text-fuchsia-300">{t('play.suspiciousTitle')}</div>
              <div className="text-[10px] text-cw-muted mb-2">{t('play.suspiciousHint')}</div>
              {playReport.suspicious.map((r) => (
                <div key={r.file} className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-white truncate">{r.file}</span>
                    <button type="button" className="btn btn-ghost btn-sm ml-auto" onClick={() => { setWhitelistTarget(r); setUnderstand(false); }}>
                      <ShieldCheck size={12} /> whitelist
                    </button>
                  </div>
                  <div className="mt-1 text-[9px] text-cw-muted">{r.reasons?.join(', ')}</div>
                </div>
              ))}
            </div>
          ) : null}
          <div className="mt-4 text-right">
            <button type="button" className="btn btn-primary" onClick={() => setPlayReport(null)}>{t('common.close')}</button>
          </div>
        </Modal>
      ) : null}

      {whitelistTarget ? (
        <Modal
          title="Подтвердите whitelist"
          subtitle={`Мод «${whitelistTarget.file}» будет исключён из проверок античита.`}
          icon={<AlertTriangle size={22} className="text-amber-300" />}
          onClose={() => setWhitelistTarget(null)}
          maxWidth={500}
        >
          <label className="flex items-start gap-2 text-[12px] text-cw-muted cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={understand} onChange={(e) => setUnderstand(e.target.checked)} />
            Я понимаю, что этот мод помечен эвристикой и может быть читом. Я добавляю его в whitelist на свой риск.
          </label>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" className="btn btn-ghost" onClick={() => setWhitelistTarget(null)}>{t('common.cancel')}</button>
            <button type="button" className="btn btn-primary" disabled={!understand} onClick={addWhitelist}>
              <CheckCircle2 size={14} /> {t('common.apply')}
            </button>
          </div>
        </Modal>
      ) : null}

      {whatsNew ? (
        <WhatsNewModal
          release={whatsNew}
          currentVersion={appState.appVersion}
          onAccept={acceptWhatsNew}
          onViewAll={() => {
            setWhatsNew(null);
            acceptWhatsNew();
            setTab('updates');
          }}
        />
      ) : null}

      {splashVisible ? (
        <SplashOverlay
          progress={install.progress}
          background={bgUrl(BACKGROUNDS[0])}
          error={install.error}
          onRetry={() => startInstall(true)}
        />
      ) : null}

      <Toast toast={toast} />
    </div>
  );
}

