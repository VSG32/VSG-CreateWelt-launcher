import React, { useEffect, useState } from 'react';
import {
  UserRound, UserPlus, LogOut, Cpu, MemoryStick, FolderOpen, Server,
  KeyRound, ShieldCheck, ShieldAlert, RotateCcw, RefreshCw, DownloadCloud,
  HardDrive, FileText, Info, CheckCircle2, XCircle, Loader2, Monitor, Save,
  Trash2, Wrench, Globe, Eye, EyeOff, Copy, Check, Shirt
} from 'lucide-react';
import { t } from '../lib/i18n';
import { vsg } from '../lib/bridge';
import { effectiveRamMb, memoryPatch } from '@shared/ram.mjs';
import Modal from '../components/Modal';
import Avatar from '../components/Avatar';

function Section({ icon: Icon, title, children, right = null }) {
  return (
    <section className="glass p-5">
      <div className="flex items-center gap-2 mb-4">
        <Icon size={16} className="text-cyan-300" />
        <div className="section-title !text-[15px]">{title}</div>
        <div className="ml-auto">{right}</div>
      </div>
      {children}
    </section>
  );
}

function Row({ label, hint, children }) {
  return (
    <div className="flex items-center gap-4 py-2.5 border-b border-white/[0.04] last:border-0">
      <div className="min-w-0 flex-1">
        <div className="text-[12px] font-semibold text-white">{label}</div>
        {hint ? <div className="mt-0.5 text-[10px] leading-relaxed text-cw-muted">{hint}</div> : null}
      </div>
      <div className="shrink-0 flex items-center gap-2">{children}</div>
    </div>
  );
}

export default function Settings({ state, anticheat, onRefresh, onAccount, onRestoreAnticheat, pushToast }) {
  const s = state.settings;
  const effectiveRam = effectiveRamMb(s.memory, state.totalRamMb);
  const [jvm, setJvm] = useState(s.java.jvmArgs || '');
  const [cfKey, setCfKey] = useState(s.mods.curseforgeApiKey || '');
  const [cfVisible, setCfVisible] = useState(false);
  const [cfStatus, setCfStatus] = useState(null);
  const [cfBusy, setCfBusy] = useState(false);
  const [copiedUuid, setCopiedUuid] = useState('');
  const [updateUrl, setUpdateUrl] = useState(s.update.url || '');
  const [blocklistUrl, setBlocklistUrl] = useState(s.anticheat?.blocklistUrl || '');
  const [acUpdateUrl, setAcUpdateUrl] = useState(s.anticheat?.updateUrl || '');
  const [skinEndpoint, setSkinEndpoint] = useState(s.skins?.endpoint || '');
  const [publishCode, setPublishCode] = useState('');
  const [cosmeticsEndpoint, setCosmeticsEndpoint] = useState(s.cosmetics?.endpoint || '');
  const [blocklistBusy, setBlocklistBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [updateResult, setUpdateResult] = useState(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [confirmReinstall, setConfirmReinstall] = useState(false);
  const [reinstalling, setReinstalling] = useState(false);

  useEffect(() => {
    setJvm(s.java.jvmArgs || '');
    setCfKey(s.mods.curseforgeApiKey || '');
    setUpdateUrl(s.update.url || '');
    setBlocklistUrl(s.anticheat?.blocklistUrl || '');
    setAcUpdateUrl(s.anticheat?.updateUrl || '');
    setSkinEndpoint(s.skins?.endpoint || '');
    setCosmeticsEndpoint(s.cosmetics?.endpoint || '');
  }, [s.java.jvmArgs, s.mods.curseforgeApiKey, s.update.url, s.anticheat?.blocklistUrl, s.anticheat?.updateUrl, s.skins?.endpoint, s.cosmetics?.endpoint]);

  async function save(patch, message = t('settings.saved')) {
    await vsg.saveSettings(patch);
    onRefresh?.();
    if (message) pushToast?.(message, 'success');
  }

  async function connectCosmetics(code) {
    try {
      await vsg.cosmetics.code({ endpoint: cosmeticsEndpoint.trim(), code });
      setPublishCode('');
      pushToast(code ? 'Код сохранён. Для публикации сохраните образ в гардеробе.' : 'Код удалён с этого устройства.', 'success');
      onRefresh?.();
    } catch (error) {
      pushToast(error.message, 'error');
    }
  }

  async function pickJava() {
    const p = await vsg.dialog.java();
    if (p) save({ java: { customPath: p } }, 'Путь к Java обновлён');
  }

  async function saveCfKey() {
    const value = cfKey.trim();
    if (value.length && value.length < 20) {
      setCfStatus({ ok: false, message: 'Ключ слишком короткий. Проверьте значение.' });
      return;
    }
    await save({ mods: { curseforgeApiKey: value } }, value ? 'Ключ CurseForge сохранён' : 'Ключ CurseForge удалён');
    setCfStatus(null);
  }

  async function validateCfKey() {
    setCfBusy(true);
    setCfStatus(null);
    try {
      const res = await vsg.mods.validateKey(cfKey.trim());
      setCfStatus(res);
    } catch (err) {
      setCfStatus({ ok: false, message: err?.message || String(err) });
    } finally {
      setCfBusy(false);
    }
  }

  async function copyUuid(uuid) {
    if (!uuid) return;
    try {
      if (vsg.clipboard?.write) await vsg.clipboard.write(uuid);
      else await navigator.clipboard.writeText(uuid);
      setCopiedUuid(uuid);
      setTimeout(() => setCopiedUuid(''), 1600);
      pushToast?.('UUID скопирован', 'success');
    } catch {
      pushToast?.('Не удалось скопировать UUID', 'error');
    }
  }

  async function pickGameDir() {
    const p = await vsg.dialog.gameDir();
    if (p) save({ paths: { gameDir: p } }, 'Папка игры изменена');
  }

  async function verify() {
    setVerifying(true);
    setVerifyResult(null);
    try {
      const res = await vsg.install.verify();
      setVerifyResult(res);
      pushToast?.(res.ok ? t('settings.verifyOk') : t('settings.verifyBad'), res.ok ? 'success' : 'error');
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setVerifying(false);
    }
  }

  async function reinstall() {
    setReinstalling(true);
    try {
      await vsg.install.reinstallModpack();
      setConfirmReinstall(false);
      pushToast?.(t('settings.saved'), 'success');
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setReinstalling(false);
    }
  }

  async function updateBlocklist() {
    setBlocklistBusy(true);
    try {
      await save({ anticheat: { blocklistUrl: blocklistUrl.trim(), updateUrl: acUpdateUrl.trim() } }, null);
      const res = await vsg.anticheat.updateBlocklist(blocklistUrl.trim());
      if (res?.ok) {
        pushToast(`Blocklist обновлён: ${res.entries} записей`, 'success');
        onRefresh?.();
      } else {
        pushToast(res?.message || 'Не удалось обновить blocklist', 'error');
      }
    } catch (err) {
      pushToast(err?.message || String(err), 'error');
    } finally {
      setBlocklistBusy(false);
    }
  }

  async function checkUpdates() {
    setCheckingUpdate(true);
    setUpdateResult(null);
    try {
      await save({ update: { url: updateUrl.trim() } }, null);
      const res = await vsg.update.check({ force: true });
      setUpdateResult(res);
      if (res?.ignored || res?.error) {
        pushToast?.(res.message || 'Проверка обновлений не удалась', 'error');
      } else if (res?.updateAvailable || res?.blockPlay) {
        pushToast?.(`Доступна версия ${res.latest}`, 'info');
      } else {
        pushToast?.(`У вас последняя версия (${res?.current || state.appVersion})`, 'success');
      }
    } catch (err) {
      setUpdateResult({ error: err?.message || String(err) });
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function installUpdate() {
    setInstallingUpdate(true);
    try {
      const res = await vsg.update.install();
      if (!res?.ok) {
        pushToast?.(res?.message || 'Не удалось запустить обновление', 'error');
        return;
      }
      pushToast?.('Обновление скачано. Лаунчер будет перезапущен.', 'success');
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setInstallingUpdate(false);
    }
  }

  return (
    <div className="space-y-5 fade-in">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="h1">{t('settings.title')}</div>
          <div className="mt-1 text-[12px] text-cw-muted">{t('settings.subtitle')}</div>
        </div>
        <span className="chip !py-1.5"><Info size={12} /> v{state.appVersion}</span>
      </div>

      <div className="grid grid-cols-2 gap-5 items-start">
        <div className="space-y-5">
          <Section
            icon={UserRound}
            title={t('settings.accounts')}
            right={<button type="button" className="btn btn-primary btn-sm" onClick={onAccount}><UserRound size={13} /> {state.accounts.active ? 'Управление' : t('home.addAccount')}</button>}
          >
            <div className="space-y-2">
              {state.accounts.accounts.length ? state.accounts.accounts.map((a) => (
                <div key={a.nick} className={`vsg-account-row ${state.accounts.active === a.nick ? 'on' : ''}`}>
                  <Avatar nick={a.nick} size={38} online={state.accounts.active === a.nick} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <div className="text-[12px] font-semibold text-white">{a.nick}</div>
                      {state.accounts.active === a.nick ? <span className="chip !text-[8px] !text-emerald-300 !border-emerald-400/30 !bg-emerald-400/10">активен</span> : null}
                    </div>
                    <button type="button" className="vsg-uuid !mt-0.5 !text-[9px]" onClick={() => copyUuid(a.uuid)} title="Скопировать UUID">
                      <span className="truncate">{a.uuid}</span>
                      {copiedUuid === a.uuid ? <Check size={10} className="text-emerald-300" /> : <Copy size={10} />}
                    </button>
                  </div>
                  {state.accounts.active === a.nick ? null : (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={async () => { await vsg.auth.switch(a.nick); onRefresh?.(); }}
                    >
                      {t('home.switch')}
                    </button>
                  )}
                  <button
                    type="button"
                    className="win-btn !w-7 !h-7"
                    title={t('common.remove')}
                    onClick={async () => {
                      if (!window.confirm(`Удалить аккаунт ${a.nick}?`)) return;
                      await vsg.auth.remove(a.nick);
                      onRefresh?.();
                    }}
                  >
                    <Trash2 size={12} className="text-rose-300" />
                  </button>
                </div>
              )) : (
                <div className="rounded-xl border border-dashed border-white/10 px-4 py-5 text-center text-[11px] text-cw-muted">
                  {t('home.noAccountHint')}
                </div>
              )}
              {state.accounts.active ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm w-full"
                  onClick={async () => { await vsg.auth.logout(); onRefresh?.(); }}
                >
                  <LogOut size={13} /> {t('home.logout')}
                </button>
              ) : null}
            </div>
          </Section>

          <Section icon={MemoryStick} title={t('settings.performance')}>
            <Row label={t('home.ram')} hint={`Всего на ПК: ${state.totalRamMb} МБ${s.memory.auto ? ` · авто: ${effectiveRam} МБ` : ''}`}>
              <div className="flex items-center gap-2">
                <input
                  className="input !w-28 !py-1.5 text-right font-mono"
                  type="number"
                  min={1024}
                  max={16384}
                  step={512}
                  value={s.memory.auto ? effectiveRam : s.memory.ramMb}
                  readOnly={s.memory.auto}
                  onChange={(e) => save(memoryPatch({ auto: false, ramMb: Number(e.target.value), totalRamMb: state.totalRamMb }), null)}
                />
                <span className="text-[10px] text-cw-muted">{s.memory.auto ? 'Авто' : 'МБ'}</span>
              </div>
            </Row>
            <Row label={t('boost.autoRam')} hint={t('boost.autoRamDesc')}>
              <button
                type="button"
                className={`toggle ${s.memory.auto ? 'on' : ''}`}
                onClick={() => save(memoryPatch({ auto: !s.memory.auto, ramMb: s.memory.ramMb, totalRamMb: state.totalRamMb }), null)}
              />
            </Row>
            <div className="pt-3">
              <label className="label">{t('settings.jvmArgs')}</label>
              <input
                className="input font-mono !text-[11px]"
                value={jvm}
                onChange={(e) => setJvm(e.target.value)}
                onBlur={() => save({ java: { jvmArgs: jvm } })}
                placeholder="-Dfile.encoding=UTF-8"
              />
              <div className="mt-1 text-[10px] text-cw-muted">{t('settings.jvmHint')}</div>
            </div>
            <div className="pt-3">
              <label className="label">{t('settings.javaPath')}</label>
              <div className="flex gap-2">
                <input className="input font-mono !text-[11px]" value={s.java.customPath || ''} readOnly placeholder="Портативная Java 21 (авто)" />
                <button type="button" className="btn btn-ghost btn-sm" onClick={pickJava}>{t('settings.choose')}</button>
                {s.java.customPath ? (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => save({ java: { customPath: '' } }, null)}>
                    <RotateCcw size={12} />
                  </button>
                ) : null}
              </div>
            </div>
          </Section>

          <Section icon={Server} title={t('settings.game')}>
            <div className="pt-1">
              <label className="label">{t('settings.gameFolder')}</label>
              <div className="flex gap-2">
                <input className="input font-mono !text-[10px]" value={s.paths.gameDir || state.gameDir} readOnly />
                <button type="button" className="btn btn-ghost btn-sm" onClick={pickGameDir}>{t('settings.choose')}</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => vsg.shell.open('game')}><FolderOpen size={13} /></button>
              </div>
            </div>
            <div className="pt-3">
              <label className="label">Сервер CreateWelt</label>
              <input className="input font-mono !text-[12px]" value={s.server.host} readOnly />
            </div>
            <div className="grid grid-cols-2 gap-2 pt-3">
              <div>
                <label className="label">Ширина окна</label>
                <input className="input font-mono !text-[12px]" type="number" value={s.game.windowWidth} onChange={(e) => save({ game: { windowWidth: Number(e.target.value) || 1280 } }, null)} />
              </div>
              <div>
                <label className="label">Высота окна</label>
                <input className="input font-mono !text-[12px]" type="number" value={s.game.windowHeight} onChange={(e) => save({ game: { windowHeight: Number(e.target.value) || 720 } }, null)} />
              </div>
            </div>
            <Row label={t('settings.closeOnLaunch')}>
              <button type="button" className={`toggle ${s.game.closeOnLaunch ? 'on' : ''}`} onClick={() => save({ game: { closeOnLaunch: !s.game.closeOnLaunch } }, null)} />
            </Row>
            <Row label={t('settings.reopenAfterExit')}>
              <button type="button" className={`toggle ${s.game.reopenAfterExit ? 'on' : ''}`} onClick={() => save({ game: { reopenAfterExit: !s.game.reopenAfterExit } }, null)} />
            </Row>
            <Row label="Автоподключение к серверу" hint="Через 5 секунд после загрузки ресурсов. Esc отменяет вход.">
              <button type="button" className={`toggle ${s.game.autoConnect ? 'on' : ''}`} onClick={() => save({ game: { autoConnect: !s.game.autoConnect } }, null)} />
            </Row>
          </Section>
        </div>

        <div className="space-y-5">
          <Section icon={HardDrive} title={t('settings.security')}>
            <div className={`rounded-xl border px-3 py-3 ${anticheat?.ok ? 'border-emerald-400/25 bg-emerald-400/[0.06]' : 'border-rose-400/25 bg-rose-400/[0.06]'}`}>
              <div className="flex items-center gap-2">
                {anticheat?.ok ? <ShieldCheck size={16} className="text-emerald-300" /> : <ShieldAlert size={16} className="text-rose-300" />}
                <span className="text-[12px] font-semibold text-white">{t('settings.anticheatStatus')}</span>
                <span className={`ml-auto chip !text-[9px] ${anticheat?.ok ? '!text-emerald-300 !border-emerald-400/30 !bg-emerald-400/10' : '!text-rose-300 !border-rose-400/30 !bg-rose-400/10'}`}>
                  {anticheat?.ok ? 'OK' : 'BLOCK'}
                </span>
              </div>
              <div className="mt-2 space-y-1 text-[10px] font-mono text-cw-muted">
                <div>version: {anticheat?.version || '—'}</div>
                <div className="truncate">sha256: {anticheat?.sha256 || '—'}</div>
                <div>blocklist: {anticheat?.blocklistEntries ?? 0} записей</div>
                <div>key id: {anticheat?.publicKeyId || '—'}</div>
              </div>
              {anticheat?.problems?.length ? (
                <ul className="mt-2 space-y-0.5 text-[10px] text-rose-200">
                  {anticheat.problems.map((p) => <li key={p}>• {p}</li>)}
                </ul>
              ) : null}
              <div className="mt-2 text-[9px] text-cw-muted">{t('settings.anticheatRequired')}</div>
            </div>
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button type="button" className="btn btn-primary btn-sm" onClick={onRestoreAnticheat}>
                <RotateCcw size={13} /> {t('settings.restoreAc')}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => vsg.shell.open('anticheat')}>
                <FolderOpen size={13} /> {t('settings.openAc')}
              </button>
            </div>
            <div className="pt-3">
              <label className="label">URL blocklist (JSON + .sig)</label>
              <textarea
                className="input font-mono !text-[10px] url-input"
                rows={2}
                value={blocklistUrl}
                onChange={(e) => setBlocklistUrl(e.target.value)}
                onBlur={() => save({ anticheat: { blocklistUrl: blocklistUrl.trim() } }, null)}
                placeholder="https://…/blocklist.json"
                spellCheck={false}
              />
              <button type="button" className="btn btn-ghost btn-sm w-full mt-2" onClick={updateBlocklist} disabled={blocklistBusy || !blocklistUrl.trim()}>
                {blocklistBusy ? <Loader2 size={13} className="animate-spin" /> : <DownloadCloud size={13} />} Обновить blocklist
              </button>
            </div>
            <div className="pt-2">
              <label className="label">URL сервера обновлений античита</label>
              <textarea
                className="input font-mono !text-[10px] url-input"
                rows={2}
                value={acUpdateUrl}
                onChange={(e) => setAcUpdateUrl(e.target.value)}
                onBlur={() => save({ anticheat: { updateUrl: acUpdateUrl.trim() } }, null)}
                placeholder="https://…/anticheat.json"
                spellCheck={false}
              />
              <div className="mt-1 text-[9px] text-cw-muted">Используется, если файлы античита в комплекте повреждены.</div>
            </div>
          </Section>

          <Section icon={KeyRound} title={t('settings.mods')}>
            <label className="label">{t('settings.cfKey')}</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  className="input font-mono !text-[11px] !pr-10"
                  type={cfVisible ? 'text' : 'password'}
                  value={cfKey}
                  onChange={(e) => setCfKey(e.target.value)}
                  onBlur={saveCfKey}
                  placeholder="CurseForge API key"
                  spellCheck={false}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="win-btn !w-8 !h-8 absolute right-0.5 top-1/2 -translate-y-1/2"
                  onClick={() => setCfVisible((v) => !v)}
                  title={cfVisible ? 'Скрыть ключ' : 'Показать ключ'}
                >
                  {cfVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              <button type="button" className="btn btn-ghost btn-sm shrink-0" onClick={validateCfKey} disabled={cfBusy || !cfKey.trim()}>
                {cfBusy ? <Loader2 size={13} className="animate-spin" /> : <KeyRound size={13} />} Проверить
              </button>
            </div>
            <div className="mt-1 text-[10px] text-cw-muted">
              {cfKey.trim() ? `Ключ задан (${cfKey.trim().length} символов). Хранится локально в launcher.json.` : 'Ключ не задан — поиск только по Modrinth.'}
            </div>
            {cfStatus ? (
              <div className={`mt-2 rounded-lg border px-3 py-2 text-[10px] ${cfStatus.ok ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200' : 'border-rose-400/25 bg-rose-400/10 text-rose-200'}`}>
                {cfStatus.message}
              </div>
            ) : null}
            <Row label={t('settings.autoDeps')}>
              <button type="button" className={`toggle ${s.mods.autoDependencies ? 'on' : ''}`} onClick={() => save({ mods: { autoDependencies: !s.mods.autoDependencies } }, null)} />
            </Row>
            <div className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2 text-[10px] text-cw-muted mt-1">
              Modrinth API: без ключа · User-Agent: VSG-CreateWelt/1.0 · кэш 1 час · ключи не логируются
            </div>
          </Section>

          <Section icon={Shirt} title="Скин и косметика">
            <label className="label">Skin-endpoint (CustomSkinAPI)</label>
            <textarea
              className="input font-mono !text-[10px] url-input"
              rows={2}
              value={skinEndpoint}
              onChange={(e) => setSkinEndpoint(e.target.value)}
              onBlur={() => save({ skins: { endpoint: skinEndpoint.trim() } }, null)}
              placeholder="https://…/skins/"
              spellCheck={false}
            />
            <div className="mt-1 text-[9px] text-cw-muted">
              Нужен, чтобы скин по нику видели игроки без лаунчера. Если endpoint недоступен, скин применяется локально.
            </div>
            <div className="pt-3">
              <label className="label">Сервис косметики</label>
              <textarea
                className="input font-mono !text-[10px] url-input"
                rows={2}
                value={cosmeticsEndpoint}
                onChange={(e) => setCosmeticsEndpoint(e.target.value)}
                onBlur={() => save({ cosmetics: { endpoint: cosmeticsEndpoint.trim() } }, null)}
                placeholder="https://…/cosmetics.json"
                spellCheck={false}
              />
              <div className="mt-1 text-[9px] text-cw-muted">
                Укажите общий адрес для просмотра образов других игроков с VSG-Cosmetics.
              </div>
              <label className="label mt-3">Код публикации для {state.accounts.active || 'игрока'}</label>
              <input className="input" type="password" autoComplete="off" value={publishCode}
                placeholder="Выдаёт администратор сервиса" onChange={e => setPublishCode(e.target.value.trim())} />
              <div className="mt-2 flex gap-2">
                <button className="btn btn-primary btn-sm" disabled={!publishCode || !cosmeticsEndpoint}
                  onClick={() => connectCosmetics(publishCode)}>Подключить</button>
                <button className="btn btn-ghost btn-sm" disabled={!cosmeticsEndpoint}
                  onClick={() => connectCosmetics('')}>Забыть код</button>
              </div>
              <p className="mt-2 text-[11px] text-cw-muted">После подключения при сохранении на сервис отправляются ник и выбранные предметы. Чтобы убрать образ, снимите все предметы и сохраните.</p>
            </div>
          </Section>

          <Section icon={DownloadCloud} title={t('settings.updates')}>
            <label className="label">{t('settings.updateUrl')}</label>
            <textarea
              className="input font-mono !text-[10px] url-input"
              rows={2}
              value={updateUrl}
              onChange={(e) => setUpdateUrl(e.target.value)}
              onBlur={() => save({ update: { url: updateUrl.trim() } })}
              placeholder="https://…/launcher.json"
              spellCheck={false}
            />
            <button type="button" className="btn btn-ghost btn-sm w-full mt-2" onClick={checkUpdates} disabled={checkingUpdate}>
              {checkingUpdate ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} {t('settings.checkUpdates')}
            </button>
            {updateResult && (updateResult.updateAvailable || updateResult.blockPlay) ? (
              <button type="button" className="btn btn-primary btn-sm w-full mt-2" onClick={installUpdate} disabled={installingUpdate}>
                {installingUpdate ? <Loader2 size={13} className="animate-spin" /> : <DownloadCloud size={13} />} Обновить до {updateResult.latest}
              </button>
            ) : null}
            {updateResult ? (
              <div className="mt-2 text-[10px] text-cw-muted">
                {updateResult.enabled === false
                  ? updateResult.message || 'Не настроено'
                  : updateResult.ignored
                    ? updateResult.message || 'Обновление проигнорировано: недействительная подпись.'
                    : updateResult.error
                      ? `Ошибка: ${updateResult.error}`
                      : updateResult.updateAvailable
                        ? `${updateResult.blockPlay ? 'Требуется обновление' : 'Доступна версия'} ${updateResult.latest} (у вас ${updateResult.current})`
                        : `У вас последняя версия (${updateResult.current || state.appVersion})`}
              </div>
            ) : null}
          </Section>

          <Section icon={Wrench} title={t('settings.integrity')}>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={verify} disabled={verifying}>
                {verifying ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} {t('settings.verify')}
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmReinstall(true)}>
                <RefreshCw size={13} /> {t('settings.reinstall')}
              </button>
            </div>
            {verifyResult ? (
              <div className="mt-3 space-y-1.5 text-[10px]">
                {[
                  ['Minecraft', verifyResult.vanilla],
                  ['NeoForge', verifyResult.neoforge],
                  ['Сборка', verifyResult.modpack],
                  ['Античит', verifyResult.anticheat]
                ].map(([label, r]) => (
                  <div key={label} className="flex items-center gap-2">
                    {r?.ok ? <CheckCircle2 size={12} className="text-emerald-300" /> : <XCircle size={12} className="text-rose-300" />}
                    <span className="text-cw-muted">{label}</span>
                    <span className="ml-auto text-cw-muted">
                      {r?.ok ? 'OK' : (r?.missing?.length ? `${r.missing.length} проблем` : 'ошибка')}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}
          </Section>

          <Section icon={Info} title={t('settings.about')}>
            <Row label={t('settings.version')}><span className="font-mono text-[11px] text-cw-muted">v{state.appVersion}</span></Row>
            <Row label={t('settings.dataDir')}>
              <span className="font-mono text-[9px] text-cw-muted truncate max-w-[220px]">{state.dataDir}</span>
            </Row>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => vsg.shell.open('data')}><FolderOpen size={12} /> {t('common.open')}</button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => vsg.shell.open('logs')}><FileText size={12} /> {t('settings.logs')}</button>
            </div>
            <div className="mt-3 text-[9px] leading-relaxed text-cw-muted/70">
              Только offline-режим. Пароли хранятся в bcrypt-хэше. Античит — клиентская защита; серверные плагины не затрагиваются.
            </div>
          </Section>
        </div>
      </div>

      {confirmReinstall ? (
        <Modal title={t('settings.reinstall')} subtitle={t('settings.reinstallConfirm')} onClose={() => setConfirmReinstall(false)} maxWidth={460} icon={<RefreshCw size={22} className="text-rose-300" />}>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmReinstall(false)}>{t('common.cancel')}</button>
            <button type="button" className="btn btn-danger" onClick={reinstall} disabled={reinstalling}>
              {reinstalling ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} {t('common.apply')}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
