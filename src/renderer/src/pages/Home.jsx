import React, { useEffect, useRef, useState } from 'react';
import {
  Play, MemoryStick, Wifi, WifiOff, ShieldCheck, ShieldAlert,
  RotateCcw, FolderOpen, Loader2, ChevronRight, Server, Cpu, CircleHelp,
  Check
} from 'lucide-react';
import { t } from '../lib/i18n';
import { vsg } from '../lib/bridge';
import { formatBytes } from '../lib/format';
import AccountHud from '../components/AccountHud';
import { clampRamMb, effectiveRamMb, memoryPatch } from '@shared/ram.mjs';

function StatPill({ icon: Icon, label, value, color = 'text-cyan-300' }) {
  return (
    <div className="flex items-center gap-2">
      <Icon size={14} className={color} />
      <span className="text-[10px] uppercase tracking-wider text-cw-muted">{label}</span>
      <span className="text-[11px] font-semibold text-white ml-auto">{value}</span>
    </div>
  );
}

export default function Home({ state, server, anticheat, playState, onPlay, onAccount, onRestoreAnticheat, onRefresh, pushToast, updateBlocked, onGoTab }) {
  const settings = state.settings;
  const account = state.accounts.accounts.find((a) => a.nick === state.accounts.active) || null;
  const [ram, setRam] = useState(settings.memory.ramMb);
  const [autoRam, setAutoRam] = useState(Boolean(settings.memory.auto));
  const saveTimer = useRef(null);

  useEffect(() => {
    setRam(settings.memory.ramMb);
    setAutoRam(Boolean(settings.memory.auto));
  }, [settings.memory.ramMb, settings.memory.auto]);

  function persistMemory(nextRam, nextAuto) {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      vsg.saveSettings(memoryPatch({ auto: nextAuto, ramMb: nextRam, totalRamMb: state.totalRamMb })).then(() => onRefresh?.());
    }, 300);
  }

  const effectiveRam = effectiveRamMb({ auto: autoRam, ramMb: ram }, state.totalRamMb);
  const launching = playState?.active;
  const running = playState?.running || state.gameRunning;
  const onboarded = [Boolean(account), Boolean(settings.installed), Boolean(settings.boost?.askApplied), running].filter(Boolean).length;
  const steps = [
    {
      label: account ? `Аккаунт: ${account.nick}` : 'Создайте offline-аккаунт',
      done: Boolean(account),
      action: onAccount
    },
    {
      label: settings.installed ? 'Файлы игры установлены' : 'Дождитесь установки файлов',
      done: Boolean(settings.installed),
      action: () => onRefresh?.()
    },
    {
      label: settings.boost?.askApplied ? `Буст: ${settings.boost?.preset || 'off'}` : 'Настройте буст',
      done: Boolean(settings.boost?.askApplied),
      action: () => onGoTab?.('boost')
    },
    {
      label: running ? 'Игра запущена' : 'Нажмите «Играть»',
      done: running,
      action: () => {
        if (account && settings.installed && !updateBlocked) onPlay?.();
      }
    }
  ];

  return (
    <div className="space-y-5 fade-in">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="text-[10px] uppercase tracking-[0.25em] text-cyan-300/80">Добро пожаловать</div>
          <div className="h1 mt-1">
            Добро пожаловать в <span className="gradient-text">CreateWelt</span>
          </div>
          <div className="mt-1.5 text-[12px] text-cw-muted">
            Minecraft 1.21.1 · NeoForge · offline-режим · сервер {settings.server.host}:{settings.server.port}
          </div>
        </div>
        <div className="chip !py-1.5">
          <span className={`status-dot ${server?.online ? 'bg-emerald-400 text-emerald-400' : 'bg-amber-400 text-amber-400'}`} />
          {server?.online ? `${server.players?.online ?? 0} / ${server.players?.max ?? 0} онлайн` : t('home.offline')}
        </div>
      </div>

      <div className="grid grid-cols-[1.35fr_1fr] gap-5">
        <section className="glass p-5">
          <div className="flex items-center gap-2 mb-3">
            <Cpu size={16} className="text-violet-300" />
            <div className="section-title !text-[15px]">Запуск игры</div>
            <span className="ml-auto chip !text-[9px]">{settings.instance || 'CreateWelt'}</span>
          </div>

          <div className="rounded-2xl border border-white/5 bg-black/20 p-4 mb-4">
            <AccountHud
              accounts={state.accounts}
              onAccount={onAccount}
              onRefresh={onRefresh}
              pushToast={pushToast}
            />
          </div>

          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-[12px] font-semibold text-white">
                <MemoryStick size={14} className="text-cyan-300" /> {t('home.ram')}
              </div>
              <div className="font-mono text-[12px] text-cyan-200">
                {autoRam ? `AUTO · ${effectiveRam} МБ` : `${ram} МБ`}
              </div>
            </div>
            <input
              type="range"
              className="range"
              min={1024}
              max={16384}
              step={512}
              value={autoRam ? effectiveRam : ram}
              disabled={autoRam}
              onChange={(e) => {
                const v = clampRamMb(Number(e.target.value));
                setRam(v);
                persistMemory(v, autoRam);
              }}
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-[10px] text-cw-muted">1024 МБ</span>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <span className="text-[10px] text-cw-muted">{t('home.ramAuto')}</span>
                <button
                  type="button"
                  className={`toggle ${autoRam ? 'on' : ''}`}
                  onClick={() => {
                    const next = !autoRam;
                    setAutoRam(next);
                    persistMemory(ram, next);
                  }}
                  aria-label="auto ram"
                />
              </label>
              <span className="text-[10px] text-cw-muted">16384 МБ</span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-play"
            disabled={!account || launching || running || !state.settings.installed || updateBlocked}
            onClick={onPlay}
          >
            {launching ? <Loader2 size={22} className="animate-spin" /> : running ? <Play size={22} /> : <Play size={22} />}
            {launching ? t('home.launching') : running ? t('home.gameRunning') : t('common.play')}
          </button>

          <div className="mt-3 min-h-[18px] text-center text-[11px] text-cw-muted">
            {launching
              ? playState?.title || 'Подготовка…'
              : running
                ? 'Minecraft уже запущен. Приятной игры!'
                : updateBlocked
                  ? 'Требуется обновление лаунчера — нажмите «Обновить» в баннере.'
                  : !state.settings.installed
                    ? 'Сначала завершите установку файлов.'
                    : t('home.hint')}
          </div>

          {playState?.error ? (
            <div className="mt-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200 whitespace-pre-line">
              {playState.error}
            </div>
          ) : null}

          <div className="mt-4 grid grid-cols-3 gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => vsg.shell.open('game')}>
              <FolderOpen size={13} /> {t('home.openFolder')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRefresh?.()}>
              <RotateCcw size={13} /> {t('common.refresh')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => vsg.shell.open('logs')}>
              <CircleHelp size={13} /> Логи
            </button>
          </div>
        </section>

        <section className="space-y-4">
          <div className="glass p-5">
            <div className="flex items-center gap-2 mb-3">
              <Server size={16} className="text-cyan-300" />
              <div className="section-title !text-[15px]">{t('home.serverStatus')}</div>
              <span className="ml-auto chip !text-[9px]">{server?.online ? t('home.online') : t('home.offline')}</span>
            </div>
            <div className="space-y-2.5">
              <StatPill icon={server?.online ? Wifi : WifiOff} label={t('home.players')} value={server?.online ? `${server.players?.online ?? 0} / ${server.players?.max ?? 0}` : '—'} color={server?.online ? 'text-emerald-300' : 'text-rose-300'} />
              <StatPill icon={Server} label={t('home.serverVersion')} value={server?.version || '—'} />
              <StatPill icon={Wifi} label={t('home.latency')} value={server?.latency ? `${Math.round(server.latency)} мс` : '—'} />
            </div>
            <div className="mt-3 text-[10px] font-mono text-cw-muted truncate">{settings.server.host}:{settings.server.port}</div>
            {server?.motd ? <div className="mt-2 text-[10px] text-cw-muted line-clamp-2">{server.motd}</div> : null}
          </div>

          <div className="glass p-5">
            <div className="flex items-center gap-2 mb-2">
              {anticheat?.ok ? <ShieldCheck size={16} className="text-emerald-300" /> : <ShieldAlert size={16} className="text-rose-300" />}
              <div className="section-title !text-[15px]">{t('home.anticheat')}</div>
              <span className={`ml-auto chip !text-[9px] ${anticheat?.ok ? '!text-emerald-300 !border-emerald-400/30 !bg-emerald-400/10' : '!text-rose-300 !border-rose-400/30 !bg-rose-400/10'}`}>
                {anticheat?.ok ? 'OK' : 'BLOCK'}
              </span>
            </div>
            <div className="text-[11px] leading-relaxed text-cw-muted">
              {anticheat?.ok ? t('home.anticheatOk') : (anticheat?.problems?.[0] || t('home.anticheatBad'))}
            </div>
            <div className="mt-1.5 text-[9px] font-mono text-cw-muted/70 truncate">
              {anticheat?.sha256 ? anticheat.sha256.slice(0, 24) : '—'} · blocklist: {anticheat?.blocklistEntries ?? 0}
            </div>
            {!anticheat?.ok ? (
              <button type="button" className="btn btn-primary btn-sm mt-3 w-full" onClick={onRestoreAnticheat}>
                <RotateCcw size={13} /> {t('home.restore')}
              </button>
            ) : null}
          </div>

          <div className="glass p-5">
            <div className="flex items-center gap-2 mb-3">
              <div className="section-title !text-[15px]">{t('home.quickTitle')}</div>
              <span className="ml-auto chip !text-[9px]">{onboarded} / 4</span>
            </div>
            <ol className="space-y-2.5">
              {steps.map((step, i) => (
                <li key={step.label}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 text-left text-[11px] text-cw-muted rounded-lg px-1 py-0.5 hover:text-white transition-colors"
                    onClick={step.action}
                  >
                    <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black ${step.done ? 'bg-emerald-400/15 text-emerald-300 border border-emerald-400/30' : i === onboarded ? 'bg-gradient-to-br from-cyan-400 to-violet-500 text-black' : 'bg-white/5 text-cw-muted border border-white/10'}`}>
                      {step.done ? <Check size={13} /> : i + 1}
                    </span>
                    <span className={step.done ? 'text-cw-muted' : ''}>{step.label}</span>
                    <ChevronRight size={13} className="ml-auto opacity-30" />
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>
    </div>
  );
}
