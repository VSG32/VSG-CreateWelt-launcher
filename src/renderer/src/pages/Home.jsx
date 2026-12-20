import React, { useEffect, useRef, useState } from 'react';
import {
  Play, MemoryStick, Wifi, WifiOff, ShieldCheck, ShieldAlert, RotateCcw, FolderOpen, Loader2, CircleHelp, Shirt, Zap
} from 'lucide-react';
import { t } from '../lib/i18n';
import { vsg } from '../lib/bridge';

import AccountHud from '../components/AccountHud';
import { clampRamMb, effectiveRamMb, memoryPatch } from '@shared/ram.mjs';

export default function Home({ background, state, server, anticheat, playState, onPlay, onAccount, onRestoreAnticheat, onRefresh, pushToast, updateBlocked, onGoTab }) {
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
  const disabled = launching || running || !settings.installed || updateBlocked;
  const hint = launching ? playState.title || 'Подготовка…'
    : running ? 'Minecraft уже запущен'
    : updateBlocked ? 'Сначала установите обновление лаунчера'
    : !settings.installed ? 'Устанавливаем файлы игры'
    : !account ? 'Выберите аккаунт перед запуском'
    : settings.game.autoConnect ? 'Автовход на сервер' : 'Запуск в главное меню';

  return (
    <div className="home-page">
      <section className="world-cover" style={{ backgroundImage: 'url("' + background + '")' }}>
        <div className="world-content">
          <div className="world-meta">MINECRAFT 1.21.1 <span /> NEOFORGE</div>
          <h1>Create<span>Welt</span></h1>
          <div className="world-server" title={server?.motd || ''}>
            {server?.online ? <Wifi size={16} /> : <WifiOff size={16} />}
            {settings.server.host}{settings.server.port !== 25565 && ':' + settings.server.port}
            <span className={'status-dot ' + (server?.online ? 'bg-emerald-400 text-emerald-400' : 'bg-amber-400 text-amber-400')} />
            {server?.online ? (server.players?.online ?? 0) + ' / ' + (server.players?.max ?? 0) + ' онлайн' : 'Нет связи'}
            {server?.online && server.latency != null ? ' · ' + Math.round(server.latency) + ' мс' : ''}
          </div>
          <div className="world-actions">
            <button type="button" className="launch-action" disabled={disabled} onClick={account ? onPlay : onAccount}>
              {launching ? <Loader2 className="animate-spin" size={22} /> : <Play fill="currentColor" size={21} />}
              {launching ? 'Запуск…' : running ? 'Игра запущена' : account ? 'Играть' : 'Войти'}
            </button>
            <div className="launch-info">
              <strong>{settings.instance || 'CreateWelt'}</strong>
              <span>{hint}</span>
            </div>
          </div>
        </div>
      </section>
      {playState?.error && <div role="alert" className="rounded-xl bg-rose-500/10 px-4 py-3 text-xs text-rose-200 whitespace-pre-line">{playState.error}</div>}
      <div className="home-panels">
        <section className="glass home-panel">
          <AccountHud accounts={state.accounts} onAccount={onAccount} onRefresh={onRefresh} pushToast={pushToast} />
          <button type="button" className="home-link" onClick={() => onGoTab('style')}><Shirt size={15} /> Скин и косметика</button>
        </section>
        <section className="glass home-panel">
          <div className="ram-control">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-white">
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
              <span className="text-[10px] text-cw-muted">1 ГБ</span>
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
                  aria-label="Автоподбор памяти"
                />
              </label>
              <span className="text-[10px] text-cw-muted">16 ГБ</span>
            </div>
          </div>

          <button type="button" className="home-link" onClick={() => onGoTab('boost')}><Zap size={15} /> Настроить производительность</button>
        </section>
      </div>
      <footer className="home-footer">
        {anticheat?.ok ? <ShieldCheck size={17} className="text-emerald-400" /> : <ShieldAlert size={17} className="text-amber-400" />}
        <span className="flex-1">{!anticheat ? 'Проверяем античит…' : anticheat.ok ? 'Античит активен' : anticheat.problems?.[0] || t('home.anticheatBad')}</span>
        {anticheat && !anticheat.ok && <button className="btn btn-ghost btn-sm" onClick={onRestoreAnticheat}>{t('home.restore')}</button>}
        <button type="button" onClick={() => vsg.shell.open('game')}><FolderOpen size={15} /> Папка игры</button>
        <button type="button" onClick={() => vsg.shell.open('logs')}><CircleHelp size={15} /> Логи</button>
        <button type="button" onClick={onRefresh}><RotateCcw size={14} /> Обновить</button>
      </footer>
    </div>
  );
}
