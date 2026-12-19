import React, { useEffect, useRef, useState } from 'react';
import {
  Zap, Gauge, CloudOff, Sparkles, Layers, EyeOff, MonitorSmartphone,
  ListChecks, Eraser, Cpu, Bot, Check, Save, Gamepad2, ExternalLink, Wand2, PackagePlus, Loader2, AlertTriangle
} from 'lucide-react';
import { t } from '../lib/i18n';
import { vsg } from '../lib/bridge';
import Modal from '../components/Modal';

const PRESET_META = [
  { id: 'maxfps', label: 'boost.maxfps', desc: 'boost.maxfpsDesc', icon: Gauge, accent: 'from-cw-accent-soft to-cw-accent-strong' },
  { id: 'balanced', label: 'boost.balanced', desc: 'boost.balancedDesc', icon: Zap, accent: 'from-cw-accent to-cw-pink' },
  { id: 'quality', label: 'boost.quality', desc: 'boost.qualityDesc', icon: Sparkles, accent: 'from-cw-accent-soft to-emerald-500' },
  { id: 'off', label: 'boost.off', desc: 'boost.offDesc', icon: EyeOff, accent: 'from-slate-500 to-slate-700' }
];

const TOGGLES = [
  { key: 'fpsJvm', label: 'boost.jvm', desc: 'boost.jvmDesc', icon: Cpu },
  { key: 'particles', label: 'boost.particles', desc: 'boost.particlesDesc', icon: Sparkles },
  { key: 'noClouds', label: 'boost.clouds', desc: 'boost.cloudsDesc', icon: CloudOff },
  { key: 'fastGraphics', label: 'boost.graphics', desc: 'boost.graphicsDesc', icon: MonitorSmartphone },
  { key: 'noAnimations', label: 'boost.animations', desc: 'boost.animationsDesc', icon: Bot },
  { key: 'noVsync', label: 'boost.vsync', desc: 'boost.vsyncDesc', icon: Gauge },
  { key: 'disableAo', label: 'boost.ao', desc: 'boost.aoDesc', icon: EyeOff },
  { key: 'highPriority', label: 'boost.priority', desc: 'boost.priorityDesc', icon: Zap },
  { key: 'cleanCache', label: 'boost.cleanCache', desc: 'boost.cleanCacheDesc', icon: Eraser }
];

export default function Boost({ state, onRefresh, pushToast }) {
  const [draft, setDraft] = useState(state.settings.boost);
  const [autoRam, setAutoRam] = useState(Boolean(state.settings.memory.auto));
  const [savedFlash, setSavedFlash] = useState(false);
  const [boostModsBusy, setBoostModsBusy] = useState(false);
  const [boostModsCount, setBoostModsCount] = useState(0);
  const timer = useRef(null);
  const BOOST_MATCH = ['entityculling', 'modernfix', 'immediatelyfast', 'badoptimizations', 'clumps', 'saturn', 'ferritecore'];

  useEffect(() => {
    setDraft(state.settings.boost);
    setAutoRam(Boolean(state.settings.memory.auto));
  }, [state.settings.boost, state.settings.memory.auto]);

  async function refreshBoostMods() {
    try {
      const res = await vsg.mods.list(state.settings.instance);
      const names = (res.mods || []).map((m) => String(m.filename || '').toLowerCase());
      setBoostModsCount(BOOST_MATCH.filter((key) => names.some((n) => n.includes(key))).length);
    } catch {
      setBoostModsCount(0);
    }
  }

  useEffect(() => {
    refreshBoostMods();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.settings.instance]);

  async function installBoostMods() {
    setBoostModsBusy(true);
    try {
      const res = await vsg.boost.installMods();
      if (res?.ok) {
        const installed = res.installed?.length || 0;
        const errors = res.errors?.length || 0;
        const text = installed
          ? `Оптимизаторы установлены: ${installed}${errors ? `, ошибок: ${errors}` : ''}`
          : 'Оптимизаторы уже установлены';
        pushToast?.(errors ? `${text}. Ошибок: ${errors}` : text, errors ? 'error' : 'success');
      } else {
        pushToast?.(res?.message || 'Не удалось установить оптимизаторы', 'error');
      }
      await refreshBoostMods();
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setBoostModsBusy(false);
    }
  }

  function persist(nextDraft, nextAuto = autoRam) {
    setDraft(nextDraft);
    setAutoRam(nextAuto);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      await vsg.saveSettings({ boost: nextDraft, memory: { auto: nextAuto, ramMb: state.settings.memory.ramMb } });
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1200);
      onRefresh?.();
    }, 250);
  }

  function setToggle(key, value) {
    persist({ ...draft, [key]: value, preset: 'custom' });
  }

  async function choosePreset(id) {
    const settings = await vsg.boost.applyPreset(id);
    if (settings?.boost) {
      setDraft(settings.boost);
      pushToast?.(`Пресет: ${t(`boost.${id === 'off' ? 'off' : id}`)}`, 'success');
      onRefresh?.();
    }
  }

  async function applyNow() {
    try {
      await vsg.saveSettings({ boost: draft, memory: { auto: autoRam } });
      await vsg.boost.apply();
      pushToast?.(t('boost.applied'), 'success');
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || 'Не удалось применить буст', 'error');
    }
  }

  return (
    <div className="space-y-5 fade-in">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="h1">{t('boost.title')}</div>
          <div className="mt-1 text-[12px] text-cw-muted">{t('boost.subtitle')}</div>
        </div>
        <div className="flex items-center gap-2">
          {savedFlash ? <span className="chip !text-emerald-300 !border-emerald-400/30 !bg-emerald-400/10"><Check size={11} /> {t('common.saved')}</span> : null}
          <button type="button" className="btn btn-primary btn-sm" onClick={applyNow}>
            <Wand2 size={14} /> {t('boost.apply')}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3">
        {PRESET_META.map((p) => {
          const Icon = p.icon;
          const active = draft.preset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              className={`glass mod-card p-4 text-left ${active ? '!border-violet-400/60 !shadow-glow' : ''}`}
              onClick={() => choosePreset(p.id)}
            >
              <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${p.accent} flex items-center justify-center text-black mb-3`}>
                <Icon size={19} />
              </div>
              <div className="text-[12px] font-bold text-white">{t(p.label)}</div>
              <div className="mt-1 text-[10px] leading-relaxed text-cw-muted">{t(p.desc)}</div>
              {active ? <div className="mt-2 chip !text-[9px] !text-cyan-200 !border-cyan-400/30 !bg-cyan-400/10">выбран</div> : null}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-[1.6fr_1fr] gap-5 items-start">
        <section className="glass p-5">
          <div className="flex items-center gap-2 mb-4">
            <ListChecks size={16} className="text-cyan-300" />
            <div className="section-title !text-[15px]">Клиентские оптимизации</div>
            <span className="ml-auto chip !text-[9px]">{draft.preset === 'custom' ? 'custom' : draft.preset}</span>
          </div>

          <div className="space-y-1">
            {TOGGLES.map((row) => {
              const Icon = row.icon;
              return (
                <div key={row.key} className="flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-white/[0.03] transition-colors">
                  <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/5 flex items-center justify-center">
                    <Icon size={15} className="text-violet-300" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-semibold text-white">{t(row.label)}</div>
                    <div className="text-[10px] text-cw-muted">{t(row.desc)}</div>
                  </div>
                  <button
                    type="button"
                    className={`toggle ${draft[row.key] ? 'on' : ''}`}
                    onClick={() => setToggle(row.key, !draft[row.key])}
                    aria-label={row.key}
                  />
                </div>
              );
            })}

            <div className="flex items-center gap-3 rounded-xl px-2 py-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/5 flex items-center justify-center">
                <Layers size={15} className="text-cyan-300" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <div className="text-[12px] font-semibold text-white">{t('boost.renderDistance')}</div>
                  <span className="chip !text-[9px]">{draft.renderDistance}</span>
                </div>
                <div className="text-[10px] text-cw-muted">{t('boost.renderDistanceDesc')}</div>
                <input
                  type="range"
                  className="range mt-2"
                  min={4}
                  max={16}
                  step={1}
                  value={draft.renderDistance}
                  disabled={!draft.limitRenderDistance}
                  onChange={(e) => persist({ ...draft, renderDistance: Number(e.target.value), preset: 'custom' })}
                />
              </div>
              <button
                type="button"
                className={`toggle ${draft.limitRenderDistance ? 'on' : ''}`}
                onClick={() => setToggle('limitRenderDistance', !draft.limitRenderDistance)}
                aria-label="limit render distance"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-xl px-2 py-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/5 flex items-center justify-center">
              <EyeOff size={15} className="text-fuchsia-300" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <div className="text-[12px] font-semibold text-white">{t('boost.entityDistance')}</div>
                <span className="chip !text-[9px]">{Math.round((draft.entityDistance ?? 1) * 100)}%</span>
              </div>
              <div className="text-[10px] text-cw-muted">{t('boost.entityDistanceDesc')}</div>
              <input
                type="range"
                className="range mt-2"
                min={0.5}
                max={1}
                step={0.05}
                value={draft.entityDistance ?? 1}
                onChange={(e) => persist({ ...draft, entityDistance: Number(e.target.value), preset: 'custom' })}
              />
            </div>
          </div>

          <div className="divider my-3" />
          <div className="flex items-start gap-2 text-[10px] leading-relaxed text-cw-muted">
            <Save size={13} className="mt-0.5 text-cw-muted/70 shrink-0" />
            {t('boost.hint')}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="glass p-4">
            <div className="flex items-center gap-2 mb-2">
              <Cpu size={15} className="text-cyan-300" />
              <div className="section-title !text-[14px]">{t('boost.autoRam')}</div>
              <button type="button" className={`toggle ml-auto ${autoRam ? 'on' : ''}`} onClick={() => persist(draft, !autoRam)} aria-label="auto ram" />
            </div>
            <div className="text-[10px] leading-relaxed text-cw-muted">{t('boost.autoRamDesc')}</div>
            <div className="mt-2 font-mono text-[11px] text-cyan-200">
              {autoRam ? `-Xmx${Math.min(12288, Math.floor((state.totalRamMb || 16384) * 0.6))}M` : `-Xmx${state.settings.memory.ramMb}M`}
            </div>
          </section>

          <section className="glass p-4 !border-cyan-400/30">
            <div className="flex items-center gap-2 mb-2">
              <PackagePlus size={15} className="text-cyan-300" />
              <div className="section-title !text-[14px]">{t('boost.modsTitle')}</div>
              <span className="ml-auto chip !text-[9px]">{boostModsCount}/7</span>
            </div>
            <div className="text-[10px] leading-relaxed text-cw-muted">{t('boost.modsDesc')}</div>
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-amber-400/20 bg-amber-400/10 px-2.5 py-2 text-[9px] leading-relaxed text-amber-100/90">
              <AlertTriangle size={12} className="mt-0.5 shrink-0" />
              {t('boost.sodiumBlocked')}
            </div>
            <button type="button" className="btn btn-primary btn-sm w-full mt-3" onClick={installBoostMods} disabled={boostModsBusy}>
              {boostModsBusy ? <Loader2 size={13} className="animate-spin" /> : <PackagePlus size={13} />}
              {boostModsBusy ? t('boost.modsInstalling') : t('boost.installMods')}
            </button>
            <button type="button" className="btn btn-ghost btn-sm w-full mt-2" onClick={refreshBoostMods}>
              {t('common.refresh')}
            </button>
          </section>

          <section className="glass p-4">
            <div className="flex items-center gap-2 mb-2">
              <Gamepad2 size={15} className="text-violet-300" />
              <div className="section-title !text-[14px]">{t('boost.background')}</div>
            </div>
            <div className="text-[10px] leading-relaxed text-cw-muted">{t('boost.backgroundDesc')}</div>
            <button
              type="button"
              className="btn btn-ghost btn-sm w-full mt-3"
              onClick={() => vsg.shell.openUrl?.('ms-settings:gaming-gamedvr')}
            >
              <ExternalLink size={12} /> {t('boost.openDvr')}
            </button>
          </section>

          <section className="glass p-4">
            <div className="text-[10px] uppercase tracking-wider text-cw-muted mb-2">JVM-флаги</div>
            <div className="font-mono text-[9px] leading-relaxed text-cw-muted/80 break-words">
              {draft.fpsJvm
                ? '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+DisableExplicitGC …'
                : '— (FPS Boost выключен)'}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
