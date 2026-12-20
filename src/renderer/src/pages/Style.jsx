import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check, Crown, FolderOpen, Layers, Loader2, Palette,
  RefreshCw, RotateCcw, ShieldCheck, Shirt, Sparkles, Upload, Wind
} from 'lucide-react';
import { vsg } from '../lib/bridge';
import SkinViewer3D from '../components/SkinViewer3D';

const TABS = [
  { id: 'skin', label: 'Скин', icon: Shirt },
  { id: 'cosmetics', label: 'Косметика', icon: Sparkles },
  { id: 'shaders', label: 'Шейдеры', icon: Layers }
];

const ICONS = { halo: Crown, wings: Wind, hat: Crown, aura: Sparkles };

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });
}


export default function Style({ pushToast }) {
  const [tab, setTab] = useState('skin');
  const [skins, setSkins] = useState(null);
  const [cosmetics, setCosmetics] = useState(null);
  const [shaders, setShaders] = useState(null);
  const [busy, setBusy] = useState('');
  const [pendingSkin, setPendingSkin] = useState(null);
  const [pendingCape, setPendingCape] = useState(null);
  const [model, setModel] = useState('classic');
  const [selected, setSelected] = useState([]);
  const [cosmeticEnabled, setCosmeticEnabled] = useState(true);
  const skinInput = useRef(null);
  const capeInput = useRef(null);

  async function loadAll() {
    const [skinState, cosmeticState, shaderState] = await Promise.all([
      vsg.skins.state(),
      vsg.cosmetics.state(),
      vsg.shaders.state()
    ]);
    setSkins(skinState);
    setModel(skinState.model || 'classic');
    setCosmetics(cosmeticState);
    setSelected(cosmeticState.items || []);
    setCosmeticEnabled(cosmeticState.enabled !== false);
    setShaders(shaderState);
  }

  useEffect(() => {
    loadAll().catch((err) => pushToast?.(err?.message || String(err), 'error'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const catalog = cosmetics?.catalog?.items || [];
  const maxCosmetics = cosmetics?.catalog?.max || 3;

  const previewSkin = pendingSkin ?? skins?.skin ?? '';
  const previewCape = pendingCape ?? skins?.cape ?? '';

  async function pickFile(event, kind) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/image\/png/i.test(file.type)) {
      pushToast?.('Выберите PNG-файл', 'error');
      return;
    }
    if (file.size > 2_000_000) {
      pushToast?.('PNG больше 2 МБ', 'error');
      return;
    }
    try {
      const dataUrl = await readFile(file);
      if (kind === 'cape') setPendingCape(dataUrl);
      else setPendingSkin(dataUrl);
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    }
  }

  async function saveSkin() {
    setBusy('skin');
    try {
      const payload = { model };
      if (pendingSkin !== null) payload.skin = pendingSkin;
      if (pendingCape !== null) payload.cape = pendingCape;
      const next = await vsg.skins.save(payload);
      setSkins(next);
      setPendingSkin(null);
      setPendingCape(null);
      pushToast?.(next.upload?.message || 'Скин сохранён и применён', next.upload?.ok ? 'success' : 'info');
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setBusy('');
    }
  }

  async function resetSkin() {
    setBusy('reset');
    try {
      const next = await vsg.skins.reset();
      setSkins(next);
      setPendingSkin(null);
      setPendingCape(null);
      pushToast?.('Скин сброшен', 'success');
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setBusy('');
    }
  }

  function toggleCosmetic(id) {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      const item = catalog.find((entry) => entry.id === id);
      if (!item) return current;
      const withoutSlot = current.filter((entryId) => catalog.find((entry) => entry.id === entryId)?.slot !== item.slot);
      if (withoutSlot.length >= maxCosmetics) {
        pushToast?.(`Можно выбрать не больше ${maxCosmetics} предметов`, 'info');
        return current;
      }
      return [...withoutSlot, id];
    });
  }

  async function saveCosmetics() {
    setBusy('cosmetics');
    try {
      const next = await vsg.cosmetics.save({ items: selected, enabled: cosmeticEnabled });
      setCosmetics(next);
      setSelected(next.items || []);
      pushToast?.(next.sync?.remote?.message || 'Косметика сохранена', next.sync?.remote?.ok === false ? 'info' : 'success');
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setBusy('');
    }
  }

  async function toggleCosmeticsEnabled() {
    const next = !cosmeticEnabled;
    setCosmeticEnabled(next);
    try {
      const state = await vsg.cosmetics.setEnabled(next);
      setCosmetics(state);
    } catch (err) {
      setCosmeticEnabled(!next);
      pushToast?.(err?.message || String(err), 'error');
    }
  }

  async function toggleShaders() {
    if (!shaders) return;
    setBusy('shaders');
    try {
      const next = await vsg.shaders.setEnabled(!shaders.enabled);
      setShaders(next);
      pushToast?.(next.enabled ? 'Шейдеры включены' : 'Шейдеры отключены', 'success');
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setBusy('');
    }
  }

  async function refreshShaders() {
    setBusy('shader-refresh');
    try {
      setShaders(await vsg.shaders.refresh());
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setBusy('');
    }
  }

  async function selectPack(event) {
    try {
      const next = await vsg.shaders.selectPack(event.target.value);
      setShaders(next);
      pushToast?.(event.target.value ? 'Шейдерпак выбран' : 'Шейдерпак не выбран', 'success');
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    }
  }

  const dirty = selected.join(',') !== (cosmetics?.items || []).join(',');
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  return (
    <div className="space-y-5 fade-in style-page">
      <div className="page-head">
        <div>
          <div className="page-kicker">Внешний вид</div>
          <div className="h1 mt-1">Стиль</div>
          <div className="mt-1.5 text-[12px] text-cw-muted">Выберите скин, примерьте аксессуары и настройте шейдеры.</div>
        </div>
        <div className="page-actions">
          <span className="chip"><ShieldCheck size={13} /> На этом устройстве</span>
        </div>
      </div>

      <div className="cat-tabs">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button key={item.id} type="button" className={`cat-tab ${tab === item.id ? 'on' : ''}`} onClick={() => setTab(item.id)}>
              <Icon size={14} /> {item.label}
            </button>
          );
        })}
        <div className="cat-tabs-hint">VSG</div>
      </div>

      <div className="style-workbench" style={{ display: (tab === 'skin' || tab === 'cosmetics') ? undefined : 'none' }}>
          <section className="glass p-4 style-preview">
            <div className="flex items-center gap-2 mb-2">
              {tab === 'skin' ? <Shirt size={16} className="text-cw-accent-soft" /> : <Sparkles size={16} className="text-cw-accent-soft" />}
              <div className="section-title !text-[15px]">{tab === 'skin' ? 'Предпросмотр' : 'Живое превью'}</div>
              <span className="chip ml-auto"><Check size={12} /> 3D</span>
            </div>
            <SkinViewer3D
              skin={previewSkin}
              cape={previewCape}
              model={model}
              cosmetics={tab === 'cosmetics' ? selected : []}
              className="skin-viewer"
            />
            <div className="mt-3 flex items-center justify-between text-[10px] text-cw-muted">
              <span>{skins?.nick ? `Аккаунт: ${skins.nick}` : 'Аккаунт не выбран'}</span>
              {tab === 'skin' ? (
                <span className={skins?.applied ? 'text-emerald-400' : 'text-cw-muted'}>
                  {pendingSkin !== null || pendingCape !== null ? 'Изменения не сохранены' : skins?.applied ? 'Применён в игре' : 'Стандартный скин'}
                </span>
              ) : <span>{dirty ? 'Примерка' : cosmeticEnabled ? 'Сохранено' : 'Отключено в игре'}</span>}
            </div>
            <div className="mt-1 text-[9px] leading-relaxed text-cw-muted">
              {tab === 'skin'
                ? 'Скин и плащ применяются сразу после сохранения.'
                : 'Перетаскивайте мышью для вращения. Колесо меняет масштаб.'}
            </div>
          </section>

          {tab === 'skin' ? (
            <section className="glass p-5 space-y-4 min-w-0">
              <div>
                <div className="label">Модель скина</div>
                <div className="acct-segs">
                  <button type="button" className={`acct-seg ${model === 'classic' ? 'on' : ''}`} onClick={() => setModel('classic')}>Classic (4px)</button>
                  <button type="button" className={`acct-seg ${model === 'slim' ? 'on' : ''}`} onClick={() => setModel('slim')}>Slim (3px)</button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button type="button" className="btn btn-ghost" onClick={() => skinInput.current?.click()}>
                  <Upload size={14} /> Загрузить скин
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => capeInput.current?.click()}>
                  <Upload size={14} /> Загрузить плащ
                </button>
                <input ref={skinInput} type="file" accept="image/png" className="hidden" onChange={(e) => pickFile(e, 'skin')} />
                <input ref={capeInput} type="file" accept="image/png" className="hidden" onChange={(e) => pickFile(e, 'cape')} />
              </div>

              <div className="acct-note">
                PNG 64×64 или 64×32, до 2 МБ. Скин по нику сохраняется в
                <span className="font-mono"> CustomSkinLoader/LocalSkin</span> и подхватывается модом CustomSkinLoader.
                Если skin-endpoint недоступен — скин останется локальным для вашего клиента.
              </div>

              <div>
                <label className="label">Skin-endpoint (CustomSkinAPI)</label>
                <div className="input font-mono !text-[10px] url-input !py-2">{skins?.endpoint || 'не задан'}</div>
                <div className="mt-1 text-[9px] text-cw-muted">Endpoint настраивается в Настройках. Он нужен, чтобы скин видели игроки без лаунчера.</div>
              </div>

              <div className="flex gap-2 justify-end flex-wrap">
                <button type="button" className="btn btn-ghost" onClick={resetSkin} disabled={busy === 'reset'}>
                  {busy === 'reset' ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Сбросить
                </button>
                <button type="button" className="btn btn-primary" onClick={saveSkin} disabled={busy === 'skin' || !skins?.nick}>
                  {busy === 'skin' ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Сохранить и применить
                </button>
              </div>
            </section>
          ) : (
            <div className="space-y-4 min-w-0">
              <section className="glass p-4 flex items-center gap-3">
                <div className="updates-toolbar-icon"><Sparkles size={16} /></div>
                <div className="min-w-0 flex-1">
                  <div className="updates-toolbar-title">Показывать косметику в игре</div>
                  <div className="updates-toolbar-sub">Для каждого места можно выбрать один предмет. Примерка доступна до сохранения.</div>
                </div>
                <button type="button" className={`toggle ${cosmeticEnabled ? 'on' : ''}`} onClick={toggleCosmeticsEnabled} aria-label="Косметика" />
              </section>

              <div className="cosmetic-grid">
                {catalog.map((item) => {
                  const Icon = ICONS[item.slot] || Sparkles;
                  const active = selectedSet.has(item.id);
                  return (
                    <button key={item.id} type="button" aria-pressed={active} className={`cosmetic-card ${active ? 'on' : ''}`} onClick={() => toggleCosmetic(item.id)}>
                      <div className="cosmetic-swatch" style={{ background: `linear-gradient(135deg, ${item.colors[0]}, ${item.colors[1]})` }}>
                        <Icon size={20} />
                      </div>
                      <div className="min-w-0">
                        <div className="cosmetic-name">{item.name}</div>
                        <div className="cosmetic-desc">{item.description}</div>
                      </div>
                      {active ? <Check size={14} className="ml-auto text-emerald-400 shrink-0" /> : null}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 justify-between flex-wrap">
                <div className="text-[10px] text-cw-muted">Выбрано {selected.length} / {maxCosmetics} · синхронизировано профилей: {cosmetics?.synced ?? 0}</div>
                <div className="flex gap-2">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => vsg.shell.open('cosmetics')}>
                    <FolderOpen size={13} /> Папка
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={saveCosmetics} disabled={busy === 'cosmetics' || !skins?.nick}>
                    {busy === 'cosmetics' ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Сохранить
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

      {tab === 'shaders' ? (
        <div className="grid grid-cols-[1.1fr_1fr] gap-5">
          <section className="glass p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Palette size={16} className="text-cw-accent-soft" />
              <div className="section-title !text-[15px]">Шейдеры</div>
              <button type="button" className={`toggle ml-auto ${shaders?.enabled ? 'on' : ''}`} onClick={toggleShaders} disabled={busy === 'shaders'} aria-label="Шейдеры" />
            </div>
            <div className="acct-note">
              Включает совместимый набор: Sable с Veil 4.6.0, Sodium 0.8.14 и Iris 1.8.14-beta.1.
              Конфликт Sable/Veil 4.3.2 устранён патчем сборки — всё клиентское, сервер не затрагивается.
            </div>
            <div className="space-y-2">
              {(shaders?.mods || []).map((mod) => (
                <div key={mod.id} className="shader-row">
                  <span className={`status-dot ${mod.enabled ? 'bg-emerald-400 text-emerald-400' : 'bg-rose-400 text-rose-400'}`} />
                  <span className="text-[11px] font-semibold text-cw-text">{mod.label}</span>
                  <span className="ml-auto text-[9px] font-mono text-cw-muted truncate max-w-[190px]">{mod.file || 'не установлен'}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={refreshShaders} disabled={busy === 'shader-refresh'}>
                {busy === 'shader-refresh' ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Обновить
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => vsg.shell.open('shaderpacks')}>
                <FolderOpen size={13} /> Папка шейдеров
              </button>
            </div>
          </section>

          <section className="glass p-5 space-y-4">
            <div className="section-title !text-[15px]">Шейдерпак</div>
            {(shaders?.shaderpacks || []).length ? (
              <select className="select" value={shaders?.selectedPack || ''} onChange={selectPack}>
                <option value="">Не выбран</option>
                {(shaders?.shaderpacks || []).map((pack) => <option key={pack} value={pack}>{pack}</option>)}
              </select>
            ) : (
              <div className="acct-empty">
                <div className="acct-empty-ic"><Layers size={20} /></div>
                <div>
                  <div className="text-[12px] font-semibold text-white">Папка шейдеров пуста</div>
                  <div className="text-[10px] text-cw-muted">Скопируйте .zip шейдерпак в shaderpacks и нажмите «Обновить».</div>
                </div>
              </div>
            )}
            <div className="acct-note">
              Выбор шейдерпака записывается в Iris. Игра запускается с шейдерами без краша; если пак несовместим — Iris покажет ошибку в игре.
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
