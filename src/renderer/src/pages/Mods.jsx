import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, Package, Download, Trash2, Plus, FolderPlus, Layers, RefreshCw,
  AlertTriangle, Loader2, ExternalLink, Sparkles, CheckCircle2, ChevronDown,
  ArrowUpCircle, Info, X, Copy, Check
} from 'lucide-react';
import { t } from '../lib/i18n';
import { vsg } from '../lib/bridge';
import { formatDownloads } from '../lib/format';
import Modal from '../components/Modal';

function fmtSize(bytes) {
  if (!bytes) return '';
  const mb = bytes / 1048576;
  return mb >= 1 ? `${mb.toFixed(1)} МБ` : `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

function fmtDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('ru-RU');
}

function SourceBadge({ source }) {
  return <span className={`mod-source-badge ${source}`}>{source === 'curseforge' ? 'CurseForge' : 'Modrinth'}</span>;
}

function normKey(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\.jar$/i, '')
    .replace(/(neoforge|forge|fabric|quilt)/gi, '')
    .replace(/[-_+ ]v?(mc)?\d+(?:\.\d+)+.*$/i, '')
    .replace(/[^a-z0-9а-я]+/gi, '');
}

function matchesInstalled(mod, installedProjectIds, installedKeys) {
  if (installedProjectIds.has(String(mod.id))) return true;
  const slug = normKey(mod.slug);
  const title = normKey(mod.title);
  if (title && installedKeys.has(title)) return true;
  if (slug) {
    for (const key of installedKeys) {
      if (key === slug) return true;
      if (slug.length >= 4 && (key.startsWith(slug) || slug.startsWith(key))) return true;
    }
  }
  return false;
}

export default function Mods({ state, onRefresh, pushToast, onGoSettings }) {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('modrinth');
  const [sort, setSort] = useState('relevance');
  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [installed, setInstalled] = useState({ mods: [] });
  const [installing, setInstalling] = useState({});
  const [instances, setInstances] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [updates, setUpdates] = useState({});
  const [updating, setUpdating] = useState({});
  const [updatingAll, setUpdatingAll] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [clone, setClone] = useState(true);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(null);
  const [conflict, setConflict] = useState(null);
  const [optionalOffer, setOptionalOffer] = useState(null);
  const [optionalBusy, setOptionalBusy] = useState(false);

  const activeInstance = state.settings.instance || 'CreateWelt';
  const currentInstance = useMemo(() => instances.find((i) => i.name === activeInstance), [instances, activeInstance]);
  const skipFilterEffect = useRef(true);

  const installedProjectIds = useMemo(() => {
    const ids = new Set();
    for (const mod of installed.mods || []) {
      if (mod.projectId) ids.add(String(mod.projectId));
    }
    return ids;
  }, [installed]);

  const installedKeys = useMemo(() => {
    const keys = new Set();
    for (const mod of installed.mods || []) {
      if (mod.filename) keys.add(normKey(mod.filename));
      if (mod.title) keys.add(normKey(mod.title));
    }
    return keys;
  }, [installed]);

  const updateByFilename = updates || {};
  const updatesCount = Object.keys(updateByFilename).length;

  async function loadInstalled() {
    const res = await vsg.mods.list(activeInstance);
    setInstalled(res || { mods: [] });
  }

  async function loadInstances() {
    const list = await vsg.instances.list();
    setInstances(Array.isArray(list) ? list : []);
  }

  async function loadUpdates() {
    try {
      const res = await vsg.mods.updates();
      const map = {};
      for (const item of res?.updates || []) map[item.filename] = item;
      setUpdates(map);
    } catch {
      setUpdates({});
    }
  }

  useEffect(() => {
    loadInstalled();
    loadInstances();
    loadUpdates();
    vsg.mods.recommended().then((r) => setRecommended(Array.isArray(r) ? r : []));
    search('', 0, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInstance]);

  useEffect(() => {
    if (skipFilterEffect.current) {
      skipFilterEffect.current = false;
      return;
    }
    search(query, 0, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, sort]);

  async function search(q = query, nextOffset = 0, replace = true, src = source, sortValue = sort) {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await vsg.mods.search({ query: q, source: src, sort: sortValue, offset: nextOffset, limit: 20 });
      if (res?.error) {
        setError(res);
        if (replace) setResults([]);
        return;
      }
      setResults((prev) => (replace ? res.results : [...prev, ...(res.results || [])]));
      setTotal(res.total || 0);
      setOffset(nextOffset);
      if (res.notice) setNotice({ code: res.notice, message: res.noticeMessage });
    } catch (err) {
      setError({ message: err?.message || String(err) });
    } finally {
      setLoading(false);
    }
  }

  async function doInstall(mod, versionId = null, allowConflicts = false) {
    const key = String(mod.id);
    setInstalling((s) => ({ ...s, [key]: true }));
    try {
      const res = await vsg.mods.install({ projectId: mod.id, source: mod.source, versionId, allowConflicts });
      if (!res?.ok) {
        if (res?.error === 'CONFLICT') {
          setConflict({ mod, versionId, conflicts: res.conflicts || [], message: res.message });
          return;
        }
        if (res?.error === 'MANUAL_DOWNLOAD' && res.url) {
          pushToast?.(`${t('mods.manualDownload')}: ${res.url}`, 'error');
        } else {
          pushToast?.(res?.message || t('mods.installError'), 'error');
        }
        return;
      }
      const installedCount = res.installed?.length || 0;
      const skipped = res.skipped?.length || 0;
      pushToast?.(
        installedCount ? `Установлено модов: ${installedCount}${skipped ? `, пропущено: ${skipped}` : ''}` : 'Мод уже установлен',
        'success'
      );
      setConflict(null);
      if (res.optional?.length) setOptionalOffer({ items: res.optional, mod });
      setDetails(null);
      await Promise.all([loadInstalled(), loadUpdates()]);
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || t('mods.installError'), 'error');
    } finally {
      setInstalling((s) => ({ ...s, [key]: false }));
    }
  }

  async function openDetails(mod) {
    setDetails({ mod, loading: true, data: null, error: '' });
    try {
      const res = await vsg.mods.details({ projectId: mod.id, source: mod.source });
      if (!res?.ok) {
        setDetails({ mod, loading: false, data: null, error: res?.message || 'Не удалось загрузить версии.' });
        return;
      }
      setDetails({ mod, loading: false, data: res, error: '' });
    } catch (err) {
      setDetails({ mod, loading: false, data: null, error: err?.message || String(err) });
    }
  }

  async function updateOne(filename) {
    setUpdating((s) => ({ ...s, [filename]: true }));
    try {
      const res = await vsg.mods.update({ filename });
      if (!res?.ok) {
        pushToast?.(res?.message || 'Не удалось обновить мод', 'error');
        return;
      }
      pushToast?.(res.updated ? `Обновлено: ${res.filename}` : 'Обновление не требуется', res.updated ? 'success' : 'info');
      await Promise.all([loadInstalled(), loadUpdates()]);
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setUpdating((s) => ({ ...s, [filename]: false }));
    }
  }

  async function updateAll() {
    setUpdatingAll(true);
    try {
      const res = await vsg.mods.updateAll();
      if (!res?.ok) {
        pushToast?.(res?.message || 'Не удалось обновить моды', 'error');
        return;
      }
      pushToast?.(res.updated ? `Обновлено модов: ${res.updated}` : 'Обновлений нет', res.updated ? 'success' : 'info');
      if (res.errors?.length) pushToast?.(`Ошибок: ${res.errors.length}`, 'error');
      await Promise.all([loadInstalled(), loadUpdates()]);
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || String(err), 'error');
    } finally {
      setUpdatingAll(false);
    }
  }

  async function installOptional() {
    if (!optionalOffer?.items?.length) return;
    setOptionalBusy(true);
    try {
      let done = 0;
      for (const item of optionalOffer.items) {
        const res = await vsg.mods.install({ projectId: item.projectId, source: item.source || 'modrinth' });
        if (res?.ok) done += 1;
      }
      pushToast?.(done ? `Установлено необязательных: ${done}` : 'Не удалось установить необязательные зависимости', done ? 'success' : 'error');
      setOptionalOffer(null);
      await Promise.all([loadInstalled(), loadUpdates()]);
      onRefresh?.();
    } finally {
      setOptionalBusy(false);
    }
  }

  async function removeMod(filename) {
    setBusy(true);
    try {
      await vsg.mods.remove(filename);
      pushToast?.(`Удалён: ${filename}`, 'success');
      setConfirmRemove(null);
      await Promise.all([loadInstalled(), loadUpdates()]);
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || 'Не удалось удалить мод', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function createInstance() {
    setBusy(true);
    try {
      await vsg.instances.create(newName.trim(), clone ? activeInstance : '');
      pushToast?.(`Сборка «${newName.trim()}» создана`, 'success');
      setShowCreate(false);
      setNewName('');
      await loadInstances();
    } catch (err) {
      pushToast?.(err?.message || 'Не удалось создать сборку', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function switchInstance(name) {
    await vsg.instances.switch(name);
    pushToast?.(`Сборка: ${name}`, 'success');
    await loadInstances();
    onRefresh?.();
  }

  async function deleteInstance() {
    if (!currentInstance || currentInstance.name === 'CreateWelt') return;
    setBusy(true);
    try {
      await vsg.instances.remove(currentInstance.name);
      await vsg.instances.switch('CreateWelt');
      pushToast?.('Сборка удалена', 'success');
      await loadInstances();
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || 'Не удалось удалить сборку', 'error');
    } finally {
      setBusy(false);
    }
  }

  const installedNames = new Set((installed.mods || []).map((m) => m.filename));

  return (
    <div className="space-y-5 fade-in">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="h1">{t('mods.title')}</div>
          <div className="mt-1 text-[12px] text-cw-muted">{t('mods.subtitle')}</div>
        </div>
        <div className="chip !py-1.5">
          <Layers size={13} className="text-violet-300" /> {installed.mods?.length || 0} модов · {activeInstance}
          {updatesCount ? <span className="text-amber-300">· {updatesCount} обн.</span> : null}
        </div>
      </div>

      <div className="glass p-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2">
          <Layers size={14} className="text-violet-300 ml-1" />
          <select className="select !w-auto !py-1.5 !text-[11px]" value={activeInstance} onChange={(e) => switchInstance(e.target.value)}>
            {instances.map((i) => (
              <option key={i.name} value={i.name}>{i.name} ({i.mods})</option>
            ))}
            {!instances.length ? <option value="CreateWelt">CreateWelt</option> : null}
          </select>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowCreate(true)}>
          <Plus size={13} /> {t('mods.createInstance')}
        </button>
        {currentInstance && currentInstance.name !== 'CreateWelt' ? (
          <button type="button" className="btn btn-danger btn-sm" onClick={deleteInstance} disabled={busy}>
            <Trash2 size={13} /> {t('mods.deleteInstance')}
          </button>
        ) : null}
        <div className="ml-auto flex items-center gap-2 text-[10px] text-cw-muted">
          <span className="filter-chip on">1.21.1</span>
          <span className="filter-chip on">NeoForge</span>
          <span className="opacity-40">·</span>
          <span>{updatesCount ? `обновлений: ${updatesCount}` : 'обновлений нет'}</span>
        </div>
      </div>

      <div className="glass p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-cw-muted" />
            <input
              className="input !pl-9"
              placeholder={t('mods.searchPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && search(query, 0, true)}
            />
          </div>
          <select className="select !w-auto" value={source} onChange={(e) => setSource(e.target.value)}>
            <option value="modrinth">Modrinth</option>
            <option value="curseforge">CurseForge</option>
            <option value="all">Все источники</option>
          </select>
          <select className="select !w-auto" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="relevance">{t('mods.relevance')}</option>
            <option value="downloads">{t('mods.downloads')}</option>
            <option value="newest">{t('mods.newest')}</option>
            <option value="updated">Обновлённые</option>
          </select>
          <button type="button" className="btn btn-primary btn-sm !px-5" onClick={() => search(query, 0, true)} disabled={loading}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} {t('common.search')}
          </button>
        </div>

        {notice ? (
          <div className="mt-3 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.06] px-3 py-2.5 text-[11px] text-cyan-100 flex items-start gap-2">
            <Info size={15} className="mt-0.5 shrink-0" />
            <div className="flex-1">
              <div className="font-semibold">CurseForge недоступен — показаны результаты Modrinth</div>
              <div className="mt-0.5 text-cyan-100/75">{notice.message || 'Добавьте API-ключ CurseForge в настройках.'}</div>
              {onGoSettings ? <button type="button" className="mt-1.5 text-cyan-300 underline" onClick={onGoSettings}>{t('mods.apiKeyHint')}</button> : null}
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2.5 text-[11px] text-amber-100 flex items-start gap-2">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <div className="flex-1">
              <div className="font-semibold">{error.error === 'NO_API_KEY' ? t('mods.apiKeyMissing') : t('common.error')}</div>
              <div className="mt-0.5 text-amber-100/80">{error.message || error.error}</div>
              {error.error === 'NO_API_KEY' && onGoSettings ? (
                <button type="button" className="mt-2 text-cyan-300 underline text-[11px]" onClick={onGoSettings}>{t('mods.apiKeyHint')}</button>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-[1.6fr_1fr] gap-5 items-start">
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-[11px] text-cw-muted px-1">
            <Package size={14} className="text-cyan-300" />
            {total ? `${total.toLocaleString('ru-RU')} результатов` : t('mods.searchHint')}
            {loading ? <Loader2 size={13} className="animate-spin ml-auto" /> : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {results.map((mod) => {
              const key = String(mod.id);
              const isInstalling = installing[key];
              const isInstalled = matchesInstalled(mod, installedProjectIds, installedKeys);
              return (
                <article key={`${mod.source}-${mod.id}`} className="glass mod-card p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-start gap-2.5">
                    {mod.icon ? (
                      <img src={mod.icon} alt="" className="w-11 h-11 rounded-xl object-cover border border-white/10" loading="lazy" />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400/30 to-violet-500/30 border border-white/10 flex items-center justify-center">
                        <Package size={18} className="text-cyan-200" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-bold text-white truncate" title={mod.title}>{mod.title}</div>
                      <div className="text-[10px] text-cw-muted truncate">
                        {t('mods.by')} {mod.author || '—'}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[9px] text-cw-muted flex-wrap">
                        <span className="flex items-center gap-1"><Download size={10} /> {formatDownloads(mod.downloads)}</span>
                        <SourceBadge source={mod.source} />
                      </div>
                    </div>
                  </div>
                  <p className="text-[10px] leading-relaxed text-cw-muted line-clamp-2 min-h-[28px]">{mod.description}</p>
                  <div className="flex items-center gap-1.5 text-[8px] text-cw-muted flex-wrap">
                    {(mod.loaders || []).slice(0, 2).map((l) => <span key={l} className="chip !text-[8px] !py-0.5">{l}</span>)}
                    {(mod.categories || []).slice(0, 2).map((c) => <span key={c} className="chip !text-[8px] !py-0.5">{c}</span>)}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className={`btn btn-sm flex-1 ${isInstalled ? 'btn-ghost' : 'btn-primary'}`}
                      onClick={() => (isInstalled ? openDetails(mod) : doInstall(mod))}
                      disabled={isInstalling}
                    >
                      {isInstalling ? <Loader2 size={13} className="animate-spin" /> : isInstalled ? <CheckCircle2 size={13} /> : <Download size={13} />}
                      {isInstalling ? t('common.installing') : isInstalled ? t('common.installed') : t('common.install')}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => openDetails(mod)} title="Версии и зависимости">
                      <Info size={13} /> Версии
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {!loading && !results.length && !error ? (
            <div className="glass p-8 text-center text-[12px] text-cw-muted">{t('mods.noResults')}</div>
          ) : null}

          {results.length > 0 && results.length < total ? (
            <button
              type="button"
              className="btn btn-ghost w-full"
              onClick={() => search(query, offset + 20, false)}
              disabled={loading}
            >
              <ChevronDown size={15} /> Показать ещё
            </button>
          ) : null}
        </section>

        <aside className="space-y-4 sticky top-0">
          <section className="glass p-4">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle2 size={15} className="text-emerald-300" />
              <div className="section-title !text-[14px]">{t('mods.installedList')}</div>
              <span className="ml-auto chip !text-[9px]">{installed.mods?.length || 0}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { loadInstalled(); loadUpdates(); }}>
                <RefreshCw size={12} /> Обновить
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={updateAll} disabled={updatingAll || !updatesCount}>
                {updatingAll ? <Loader2 size={12} className="animate-spin" /> : <ArrowUpCircle size={12} />} Все ({updatesCount})
              </button>
            </div>
            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
              {(installed.mods || []).map((m) => {
                const update = updateByFilename[m.filename];
                const isUpdating = updating[m.filename];
                return (
                  <div key={m.filename} className="flex items-center gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2">
                    <Package size={13} className="text-violet-300 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-semibold text-white truncate" title={m.filename}>{m.title || m.filename}</div>
                      <div className="text-[8px] font-mono text-cw-muted truncate">
                        {m.versionName || m.source || 'bundled'}{update ? <span className="text-amber-300"> · есть обновление</span> : null}
                      </div>
                    </div>
                    {update ? (
                      <button type="button" className="win-btn !w-7 !h-7" onClick={() => updateOne(m.filename)} disabled={isUpdating} title="Обновить">
                        {isUpdating ? <Loader2 size={12} className="animate-spin" /> : <ArrowUpCircle size={12} className="text-amber-300" />}
                      </button>
                    ) : null}
                    <button type="button" className="win-btn !w-7 !h-7" onClick={() => setConfirmRemove(m)} title={t('common.remove')}>
                      <Trash2 size={12} className="text-rose-300" />
                    </button>
                  </div>
                );
              })}
              {!installed.mods?.length ? <div className="text-[11px] text-cw-muted px-1">{t('common.empty')}</div> : null}
            </div>
          </section>

          {recommended.length ? (
            <section className="glass p-4">
              <div className="flex items-center gap-2 mb-2">
                <Sparkles size={15} className="text-fuchsia-300" />
                <div className="section-title !text-[14px]">{t('mods.recommended')}</div>
              </div>
              <div className="space-y-2">
                {recommended.map((r) => (
                  <button
                    key={r.slug}
                    type="button"
                    className="w-full text-left rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2 hover:border-violet-400/30 transition-colors"
                    onClick={() => {
                      setSource('modrinth');
                      setQuery(r.title);
                      search(r.title, 0, true, 'modrinth');
                    }}
                  >
                    <div className="text-[11px] font-semibold text-white">{r.title}</div>
                    <div className="text-[9px] text-cw-muted">{r.note}</div>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </aside>
      </div>

      {showCreate ? (
        <Modal title={t('mods.createInstance')} onClose={() => setShowCreate(false)} icon={<FolderPlus size={22} className="text-cyan-300" />}>
          <div className="space-y-3">
            <div>
              <label className="label">Название</label>
              <input className="input" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="MyBuild" />
            </div>
            <label className="flex items-center gap-2 text-[12px] text-cw-muted cursor-pointer">
              <input type="checkbox" checked={clone} onChange={(e) => setClone(e.target.checked)} />
              Клонировать моды и конфиги из «{activeInstance}»
            </label>
            <div className="flex gap-2 justify-end pt-1">
              <button type="button" className="btn btn-ghost" onClick={() => setShowCreate(false)}>{t('common.cancel')}</button>
              <button type="button" className="btn btn-primary" onClick={createInstance} disabled={busy || newName.trim().length < 1}>
                <Plus size={14} /> {t('common.create')}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {confirmRemove ? (
        <Modal title={t('mods.removeConfirm')} onClose={() => setConfirmRemove(null)} maxWidth={420} icon={<AlertTriangle size={22} className="text-rose-300" />}>
          <div className="text-[12px] text-cw-muted mb-3 font-mono break-all">{confirmRemove.filename}</div>
          <div className="flex gap-2 justify-end">
            <button type="button" className="btn btn-ghost" onClick={() => setConfirmRemove(null)}>{t('common.cancel')}</button>
            <button type="button" className="btn btn-danger" onClick={() => removeMod(confirmRemove.filename)} disabled={busy}>
              <Trash2 size={14} /> {t('common.remove')}
            </button>
          </div>
        </Modal>
      ) : null}

      {details ? (
        <Modal
          title={details.mod.title}
          subtitle={`${details.mod.author || '—'} · ${details.mod.source === 'curseforge' ? 'CurseForge' : 'Modrinth'}`}
          onClose={() => setDetails(null)}
          maxWidth={640}
          icon={<Package size={22} className="text-cyan-300" />}
        >
          {details.loading ? (
            <div className="flex items-center gap-2 text-[12px] text-cw-muted"><Loader2 size={15} className="animate-spin" /> Загрузка версий…</div>
          ) : details.error ? (
            <div className="text-[12px] text-rose-300">{details.error}</div>
          ) : (
            <div className="space-y-3">
              <div className="text-[11px] leading-relaxed text-cw-muted">{details.data?.project?.description || details.mod.description}</div>
              <div className="flex items-center gap-2 text-[10px] text-cw-muted flex-wrap">
                <span className="flex items-center gap-1"><Download size={11} /> {formatDownloads(details.data?.project?.downloads || details.mod.downloads)}</span>
                <SourceBadge source={details.mod.source} />
                <span className="chip !text-[8px]">1.21.1</span>
                <span className="chip !text-[8px]">NeoForge</span>
                {details.data?.project?.url || details.mod.url ? (
                  <button
                    type="button"
                    className="ml-auto text-cyan-300 underline text-[10px] inline-flex items-center gap-1"
                    onClick={() => vsg.shell.openUrl(details.data?.project?.url || details.mod.url)}
                  >
                    <ExternalLink size={11} /> Открыть страницу
                  </button>
                ) : null}
              </div>
              <div className="label !mb-1">Версии для 1.21.1 / NeoForge</div>
              <div className="space-y-1.5 max-h-[330px] overflow-y-auto pr-1">
                {(details.data?.versions || []).map((version) => (
                  <div key={version.id} className="mod-version-row">
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold text-white truncate">{version.name || version.versionNumber}</div>
                      <div className="text-[9px] text-cw-muted">
                        {[fmtDate(version.datePublished), fmtSize(version.fileSize), version.channel !== 'release' ? version.channel : ''].filter(Boolean).join(' · ')}
                      </div>
                      {version.dependencies?.length ? (
                        <div className="text-[8px] text-cw-muted truncate">
                          Зависимости: {version.dependencies.map((d) => d.projectId).filter(Boolean).slice(0, 4).join(', ') || '—'}
                        </div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm shrink-0"
                      onClick={() => doInstall(details.mod, version.id)}
                      disabled={installing[String(details.mod.id)]}
                    >
                      {installing[String(details.mod.id)] ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />} Установить
                    </button>
                  </div>
                ))}
                {!details.data?.versions?.length ? <div className="text-[11px] text-cw-muted">Нет версий для 1.21.1 / NeoForge.</div> : null}
              </div>
            </div>
          )}
        </Modal>
      ) : null}

      {optionalOffer ? (
        <Modal
          title="Необязательные зависимости"
          subtitle="Эти моды не требуются для запуска, но могут быть полезны. Установить их?"
          onClose={() => setOptionalOffer(null)}
          maxWidth={520}
          icon={<Info size={22} className="text-cyan-300" />}
        >
          <div className="space-y-1.5">
            {optionalOffer.items.map((item) => (
              <div key={`${item.source}-${item.projectId}`} className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
                <div className="text-[11px] font-semibold text-white">{item.projectId}</div>
                <div className="text-[9px] text-cw-muted">{item.reason || 'Необязательная зависимость'}</div>
              </div>
            ))}
          </div>
          <div className="flex gap-2 justify-end mt-4">
            <button type="button" className="btn btn-ghost" onClick={() => setOptionalOffer(null)}>Пропустить</button>
            <button type="button" className="btn btn-primary" onClick={installOptional} disabled={optionalBusy}>
              {optionalBusy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Установить
            </button>
          </div>
        </Modal>
      ) : null}

      {conflict ? (
        <Modal
          title="Конфликт модов"
          subtitle="Установка может сломать запуск игры. Проверьте список перед продолжением."
          onClose={() => setConflict(null)}
          maxWidth={560}
          icon={<AlertTriangle size={22} className="text-rose-300" />}
        >
          <div className="space-y-2">
            {(conflict.conflicts || []).map((c, i) => (
              <div key={`${c.with}-${i}`} className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-3 py-2 text-[11px] text-rose-100">
                <div className="font-semibold">С «{c.with}»</div>
                <div className="mt-0.5 text-rose-100/80">{c.reason}</div>
              </div>
            ))}
            <div className="text-[10px] text-cw-muted">{conflict.message}</div>
          </div>
          <div className="flex gap-2 justify-end mt-4">
            <button type="button" className="btn btn-ghost" onClick={() => setConflict(null)}><X size={14} /> Отмена</button>
            <button type="button" className="btn btn-danger" onClick={() => doInstall(conflict.mod, conflict.versionId, true)}>
              <AlertTriangle size={14} /> Установить всё равно
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
