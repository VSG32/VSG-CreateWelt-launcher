import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search, Package, Download, Trash2, Plus, FolderPlus, Layers, RefreshCw,
  AlertTriangle, Loader2, ExternalLink, Sparkles, CheckCircle2, ChevronDown,
  ArrowUpCircle, Info, X, Check, Link2, Boxes, HardDriveDownload,
  CircleSlash, SlidersHorizontal, ListFilter, ArrowRight, CalendarDays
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

function SourceBadge({ source, small = false }) {
  const label = source === 'curseforge' ? 'CurseForge' : 'Modrinth';
  return <span className={`mod-source-badge ${source} ${small ? '!text-[8px] !px-1.5' : ''}`}>{label}</span>;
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

function ModIcon({ mod, size = 46 }) {
  const style = { width: size, height: size };
  if (mod?.icon) {
    return <img src={mod.icon} alt="" className="cat-row-icon" style={style} loading="lazy" />;
  }
  return (
    <div className="cat-row-icon cat-row-icon-empty" style={style}>
      <Package size={Math.round(size * 0.38)} />
    </div>
  );
}

const SORTS = [
  { id: 'relevance', label: t('mods.relevance') },
  { id: 'downloads', label: t('mods.downloads') },
  { id: 'newest', label: t('mods.newest') },
  { id: 'updated', label: 'Обновлённые' }
];

const SOURCE_RAIL = [
  { id: 'all', label: 'Все', hint: 'Modrinth + CurseForge', icon: Boxes },
  { id: 'modrinth', label: 'Modrinth', hint: 'Без ключа', icon: Package },
  { id: 'curseforge', label: 'CurseForge', hint: 'Нужен API-ключ', icon: HardDriveDownload }
];

export default function Mods({ state, onRefresh, pushToast, onGoSettings }) {
  const [view, setView] = useState('catalog');
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('modrinth');
  const [sort, setSort] = useState('relevance');
  const [category, setCategory] = useState('');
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
  const [selected, setSelected] = useState(null);
  const [pickedVersion, setPickedVersion] = useState('');
  const [conflict, setConflict] = useState(null);
  const [conflictModsOpen, setConflictModsOpen] = useState(false);
  const [dependencyReport, setDependencyReport] = useState(null);
  const [optionalOffer, setOptionalOffer] = useState(null);
  const [optionalBusy, setOptionalBusy] = useState(false);
  const [progress, setProgress] = useState(null);
  const [installedFilter, setInstalledFilter] = useState('');

  const activeInstance = state.settings.instance || 'CreateWelt';
  const currentInstance = useMemo(() => instances.find((i) => i.name === activeInstance), [instances, activeInstance]);
  const skipFilterEffect = useRef(true);
  const progressTimer = useRef(null);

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

  const categories = useMemo(() => {
    const counts = new Map();
    for (const mod of results) {
      for (const raw of mod.categories || []) {
        const name = String(raw || '').trim();
        if (!name || name.length > 22) continue;
        counts.set(name, (counts.get(name) || 0) + 1);
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  }, [results]);

  const visibleResults = useMemo(() => {
    if (!category) return results;
    return results.filter((m) => (m.categories || []).some((c) => String(c) === category));
  }, [results, category]);

  const installedList = useMemo(() => {
    const list = installed.mods || [];
    const q = installedFilter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) => `${m.title || ''} ${m.filename || ''}`.toLowerCase().includes(q));
  }, [installed, installedFilter]);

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
    setCategory('');
    search(query, 0, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, sort]);

  useEffect(() => {
    const off = vsg.on('mods:progress', (p) => {
      if (!p) return;
      if (p.phase === 'done') {
        setProgress({ ...p, phase: 'done', percent: 100 });
        if (progressTimer.current) clearTimeout(progressTimer.current);
        progressTimer.current = setTimeout(() => setProgress(null), 900);
        return;
      }
      setProgress(p);
    });
    return () => {
      off?.();
      if (progressTimer.current) clearTimeout(progressTimer.current);
    };
  }, []);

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
      setResults((prev) => (replace ? res.results || [] : [...prev, ...(res.results || [])]));
      setTotal(res.total || 0);
      setOffset(nextOffset);
      if (res.notice) setNotice({ code: res.notice, message: res.noticeMessage });
      if (replace && res.results?.length && !selected) selectMod(res.results[0]);
    } catch (err) {
      setError({ message: err?.message || String(err) });
    } finally {
      setLoading(false);
    }
  }

  async function selectMod(mod) {
    setSelected({ mod, loading: true, data: null, error: '' });
    setPickedVersion('');
    try {
      const res = await vsg.mods.details({ projectId: mod.id, source: mod.source });
      if (!res?.ok) {
        setSelected({ mod, loading: false, data: null, error: res?.message || 'Не удалось загрузить версии.' });
        return;
      }
      setSelected({ mod, loading: false, data: res, error: '' });
      if (res.versions?.length) setPickedVersion(String(res.versions[0].id));
    } catch (err) {
      setSelected({ mod, loading: false, data: null, error: err?.message || String(err) });
    }
  }

  async function doInstall(mod, versionId = null, allowConflicts = false) {
    const key = String(mod.id);
    setInstalling((s) => ({ ...s, [key]: true }));
    setProgress({ phase: 'resolve', title: `Подготовка: ${mod.title}`, percent: 4 });
    try {
      const res = await vsg.mods.install({ projectId: mod.id, source: mod.source, versionId, allowConflicts, backupMods: allowConflicts });
      if (!res?.ok) {
        if (res?.error === 'CONFLICT' || res?.error === 'DEPENDENCY_CONFLICT') {
          setConflict({ mod, versionId, conflicts: res.conflicts || [], issues: res.issues || [], message: res.message });
          return;
        }
        if (res?.error === 'MANUAL_DOWNLOAD' && res.url) {
          setError({ error: 'MANUAL_DOWNLOAD', message: res.message, url: res.url });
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
      setConflictModsOpen(false);
      if (res.warnings?.length) {
        setDependencyReport({ title: 'Предупреждения после установки', subtitle: 'Мод установлен, но запуск может быть нестабилен.', items: res.warnings });
      } else if (res.issues?.length) {
        setDependencyReport({ title: 'Зависимости установлены с ошибками', subtitle: 'Проверьте журнал ошибок.', items: res.issues });
      }
      if (res.optional?.length) setOptionalOffer({ items: res.optional, mod });
      await Promise.all([loadInstalled(), loadUpdates()]);
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || t('mods.installError'), 'error');
    } finally {
      setInstalling((s) => ({ ...s, [key]: false }));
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

  async function enableInstalledMod(filename) {
    try {
      await vsg.mods.enable(filename);
      pushToast?.(`Мод включён: ${filename.replace(/\.disabled$/i, '')}`, 'success');
      await Promise.all([loadInstalled(), loadUpdates()]);
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || 'Не удалось включить мод', 'error');
    }
  }

  async function removeMod(filename) {    setBusy(true);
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

  const detailMod = selected?.mod;
  const detailVersions = selected?.data?.versions || [];
  const activeVersion = detailVersions.find((v) => String(v.id) === String(pickedVersion)) || detailVersions[0] || null;
  const requiredDeps = (activeVersion?.dependencies || []).filter((d) => d.type === 'required' && d.projectId);
  const optionalDeps = (activeVersion?.dependencies || []).filter((d) => d.type === 'optional' && d.projectId);

  return (
    <div className="cat-page fade-in">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="text-[10px] uppercase tracking-[0.25em] text-cyan-300/80">Каталог контента</div>
          <div className="h1 mt-1">{t('mods.title')}</div>
          <div className="mt-1 text-[12px] text-cw-muted">{t('mods.subtitle')}</div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="chip !py-1.5"><Layers size={13} className="text-violet-300" /> {installed.mods?.length || 0} модов</span>
          <span className={`chip !py-1.5 ${updatesCount ? '!text-amber-200 !border-amber-400/30 !bg-amber-400/10' : ''}`}>
            <ArrowUpCircle size={13} /> {updatesCount ? `${updatesCount} обновл.` : 'обновлений нет'}
          </span>
          <span className="chip !py-1.5"><span className="status-dot bg-cyan-300 text-cyan-300" /> {activeInstance}</span>
        </div>
      </div>

      <div className="cat-tabs mt-4">
        <button type="button" className={`cat-tab ${view === 'catalog' ? 'on' : ''}`} onClick={() => setView('catalog')}>
          <Search size={14} /> Каталог
        </button>
        <button type="button" className={`cat-tab ${view === 'installed' ? 'on' : ''}`} onClick={() => setView('installed')}>
          <CheckCircle2 size={14} /> Установленные <span className="cat-pill-n">{installed.mods?.length || 0}</span>
        </button>
        <button type="button" className={`cat-tab ${view === 'builds' ? 'on' : ''}`} onClick={() => setView('builds')}>
          <Layers size={14} /> Сборки <span className="cat-pill-n">{instances.length || 1}</span>
        </button>
        <div className="cat-tabs-hint">1.21.1 · NeoForge · offline</div>
      </div>

      {view === 'catalog' ? (
        <div className="cat-shell mt-4">
          <nav className="cat-rail">
            <div className="cat-rail-title">Источники</div>
            {SOURCE_RAIL.map(({ id, label, hint, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`cat-rail-btn ${source === id ? 'on' : ''}`}
                onClick={() => setSource(id)}
                title={hint}
              >
                <Icon size={18} />
                <span>{label}</span>
                <small>{hint}</small>
              </button>
            ))}
            <div className="cat-rail-sep" />
            <div className="cat-rail-title">Оптимизаторы</div>
            <div className="cat-rail-list">
              {recommended.slice(0, 5).map((r) => (
                <button
                  key={r.slug}
                  type="button"
                  className="cat-rail-mini"
                  onClick={() => {
                    setSource('modrinth');
                    setQuery(r.title);
                    search(r.title, 0, true, 'modrinth');
                  }}
                >
                  <Sparkles size={12} />
                  <span>{r.title}</span>
                </button>
              ))}
              {!recommended.length ? <div className="cat-rail-empty">Все оптимизаторы уже установлены</div> : null}
            </div>
          </nav>

          <section className="cat-main">
            <div className="cat-bar">
              <div className="cat-search">
                <Search size={15} className="cat-search-ic" />
                <input
                  className="input !pl-9"
                  placeholder={t('mods.searchPlaceholder')}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && search(query, 0, true)}
                />
              </div>
              <select className="select cat-sort" value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <button type="button" className="btn btn-primary btn-sm !px-5" onClick={() => search(query, 0, true)} disabled={loading}>
                {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} {t('common.search')}
              </button>
            </div>

            <div className="cat-filters">
              <span className="cat-filter-static"><Check size={11} /> 1.21.1</span>
              <span className="cat-filter-static"><Check size={11} /> NeoForge</span>
              <span className="cat-filters-sep" />
              <button type="button" className={`cat-pill ${!category ? 'on' : ''}`} onClick={() => setCategory('')}>Все категории</button>
              {categories.map(([name, count]) => (
                <button
                  key={name}
                  type="button"
                  className={`cat-pill ${category === name ? 'on' : ''}`}
                  onClick={() => setCategory(category === name ? '' : name)}
                >
                  {name} <small>{count}</small>
                </button>
              ))}
            </div>

            {notice ? (
              <div className="cat-banner cyan">
                <Info size={15} className="mt-0.5 shrink-0" />
                <div className="flex-1">
                  <div className="font-semibold">CurseForge недоступен — показаны результаты Modrinth</div>
                  <div className="mt-0.5 opacity-80">{notice.message || 'Добавьте API-ключ CurseForge в настройках.'}</div>
                  {onGoSettings ? <button type="button" className="mt-1.5 underline" onClick={onGoSettings}>{t('mods.apiKeyHint')}</button> : null}
                </div>
              </div>
            ) : null}

            {error ? (
              <div className="cat-banner amber">
                <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                <div className="flex-1">
                  <div className="font-semibold">{error.error === 'NO_API_KEY' ? t('mods.apiKeyMissing') : t('common.error')}</div>
                  <div className="mt-0.5 opacity-80 whitespace-pre-line">{error.message || error.error}</div>
                  {error.url ? (
                    <button type="button" className="mt-2 underline" onClick={() => vsg.shell.openUrl(error.url)}>
                      Открыть страницу мода
                    </button>
                  ) : null}
                  {error.error === 'NO_API_KEY' && onGoSettings ? (
                    <button type="button" className="mt-2 underline" onClick={onGoSettings}>{t('mods.apiKeyHint')}</button>
                  ) : null}
                </div>
              </div>
            ) : null}

            <div className="cat-list-head">
              <ListFilter size={13} className="text-cyan-300" />
              <span>{total ? `${total.toLocaleString('ru-RU')} результатов` : t('mods.searchHint')}</span>
              {category ? <span className="cat-list-filter">категория: {category}</span> : null}
              {loading ? <Loader2 size={13} className="animate-spin ml-auto text-cyan-300" /> : null}
            </div>

            <div className={`cat-list ${loading ? 'cat-dim' : ''}`}>
              {visibleResults.map((mod) => {
                const key = String(mod.id);
                const isInstalling = installing[key];
                const isInstalled = matchesInstalled(mod, installedProjectIds, installedKeys);
                const isPicked = selected?.mod && String(selected.mod.id) === key && selected.mod.source === mod.source;
                return (
                  <article
                    key={`${mod.source}-${mod.id}`}
                    className={`mod-row ${isPicked ? 'cur' : ''}`}
                    onClick={() => selectMod(mod)}
                  >
                    <ModIcon mod={mod} />
                    <div className="mod-body">
                      <div className="mod-name">
                        <b title={mod.title}>{mod.title}</b>
                        <span className="mod-author">{t('mods.by')} {mod.author || '—'}</span>
                      </div>
                      <p>{mod.description || '—'}</p>
                      <div className="mod-meta">
                        <SourceBadge source={mod.source} small />
                        {(mod.loaders || []).slice(0, 1).map((l) => <span key={l} className="cat-tag">{l}</span>)}
                        {(mod.categories || []).slice(0, 2).map((c) => <span key={c} className="cat-tag">{c}</span>)}
                      </div>
                    </div>
                    <div className="cat-dl"><Download size={13} /> <b>{formatDownloads(mod.downloads)}</b></div>
                    <button
                      type="button"
                      className={`btn btn-sm mod-row-act ${isInstalled ? 'btn-ghost' : 'btn-primary'}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isInstalled) {
                          setView('installed');
                          setInstalledFilter(mod.title);
                        } else {
                          doInstall(mod);
                        }
                      }}
                      disabled={isInstalling}
                    >
                      {isInstalling ? <Loader2 size={13} className="animate-spin" /> : isInstalled ? <CheckCircle2 size={13} /> : <Download size={13} />}
                      {isInstalling ? t('common.installing') : isInstalled ? t('common.installed') : t('common.install')}
                    </button>
                  </article>
                );
              })}
              {!visibleResults.length && !loading && !error ? (
                <div className="cat-empty">
                  <div className="cat-empty-ic"><Search size={26} /></div>
                  <b>{t('mods.noResults')}</b>
                  <span>Смените источник, категорию или запрос.</span>
                </div>
              ) : null}
            </div>

            {results.length > 0 && results.length < total ? (
              <button
                type="button"
                className="btn btn-ghost w-full mt-2"
                onClick={() => search(query, offset + 20, false)}
                disabled={loading}
              >
                <ChevronDown size={15} /> Показать ещё
              </button>
            ) : null}
          </section>

          <aside className="cat-side">
            {selected?.loading ? (
              <div className="cat-side-skel">
                <Loader2 size={20} className="animate-spin text-cyan-300" />
                <span>Загрузка версий…</span>
              </div>
            ) : selected?.error ? (
              <div className="cat-side-note">
                <AlertTriangle size={20} className="text-amber-300" />
                <b>Не удалось открыть мод</b>
                <span>{selected.error}</span>
              </div>
            ) : detailMod ? (
              <>
                <div className="cat-side-head">
                  <ModIcon mod={detailMod} size={52} />
                  <div className="min-w-0">
                    <div className="cat-side-name">{detailMod.title}</div>
                    <div className="cat-side-author">{t('mods.by')} {detailMod.author || '—'}</div>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <SourceBadge source={detailMod.source} />
                      <span className="cat-tag">1.21.1</span>
                      <span className="cat-tag">NeoForge</span>
                    </div>
                  </div>
                </div>
                <div className="cat-side-stats">
                  <span><Download size={12} /> {formatDownloads(detailMod.downloads)}</span>
                  <span><CalendarDays size={12} /> {fmtDate(detailMod.updated) || '—'}</span>
                </div>
                <p className="cat-side-desc">{selected.data?.project?.description || detailMod.description || '—'}</p>

                <div className="cat-side-block">
                  <div className="cat-side-label">Версия для 1.21.1 / NeoForge</div>
                  <div className="cat-ver-list">
                    {detailVersions.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        className={`cat-ver ${String(v.id) === String(pickedVersion) ? 'on' : ''}`}
                        onClick={() => setPickedVersion(String(v.id))}
                      >
                        <span className="cat-ver-radio" />
                        <span className="min-w-0 flex-1">
                          <b>{v.name || v.versionNumber}</b>
                          <small>{[fmtDate(v.datePublished), fmtSize(v.fileSize), v.channel !== 'release' ? v.channel : ''].filter(Boolean).join(' · ')}</small>
                        </span>
                        {v.channel === 'release' ? <span className="cat-tag ok">release</span> : null}
                      </button>
                    ))}
                    {!detailVersions.length ? <div className="cat-side-empty">Нет версий для 1.21.1 / NeoForge.</div> : null}
                  </div>
                </div>

                <div className="cat-side-block">
                  <div className="cat-side-label">Зависимости</div>
                  {requiredDeps.length || optionalDeps.length ? (
                    <div className="cat-dep-list">
                      {requiredDeps.map((d) => <span key={d.projectId} className="cat-dep req"><Link2 size={11} /> {d.projectId}</span>)}
                      {optionalDeps.map((d) => <span key={`o-${d.projectId}`} className="cat-dep opt"><CircleSlash size={11} /> {d.projectId}</span>)}
                    </div>
                  ) : (
                    <div className="cat-side-empty">Зависимостей нет — мод можно ставить отдельно.</div>
                  )}
                  <div className="cat-side-hint">Обязательные зависимости лаунчер устанавливает автоматически.</div>
                </div>

                <div className="cat-side-actions">
                  <button
                    type="button"
                    className="btn btn-primary w-full"
                    disabled={installing[String(detailMod.id)] || !activeVersion}
                    onClick={() => doInstall(detailMod, activeVersion?.id || null)}
                  >
                    {installing[String(detailMod.id)] ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                    Установить выбранную версию
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost w-full"
                    onClick={() => vsg.shell.openUrl(selected.data?.project?.url || detailMod.url)}
                    disabled={!(selected.data?.project?.url || detailMod.url)}
                  >
                    <ExternalLink size={13} /> Открыть страницу мода
                  </button>
                </div>
              </>
            ) : (
              <div className="cat-side-note">
                <Package size={26} className="text-violet-300" />
                <b>Выберите мод</b>
                <span>Версии, чейнджлог и зависимости появятся здесь.</span>
                <div className="cat-side-tip">
                  <SlidersHorizontal size={13} />
                  Фильтры: источник, сортировка и категории — слева и сверху.
                </div>
              </div>
            )}
          </aside>
        </div>
      ) : null}

      {view === 'installed' ? (
        <section className="glass p-4 mt-4">
          <div className="cat-inst-head">
            <div>
              <div className="section-title !text-[16px]">Установленные моды</div>
              <div className="text-[11px] text-cw-muted mt-0.5">Сборка «{activeInstance}» · папка mods · {installed.mods?.length || 0} файлов</div>
            </div>
            <div className="cat-inst-tools">
              <div className="cat-search !w-[220px]">
                <Search size={13} className="cat-search-ic" />
                <input
                  className="input !pl-8 !py-2 !text-[11px]"
                  placeholder="Фильтр по названию"
                  value={installedFilter}
                  onChange={(e) => setInstalledFilter(e.target.value)}
                />
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { loadInstalled(); loadUpdates(); }}>
                <RefreshCw size={12} /> Обновить
              </button>
              <button type="button" className="btn btn-primary btn-sm" onClick={updateAll} disabled={updatingAll || !updatesCount}>
                {updatingAll ? <Loader2 size={12} className="animate-spin" /> : <ArrowUpCircle size={12} />} Обновить все ({updatesCount})
              </button>
            </div>
          </div>

          <div className="cat-inst-list mt-3">
            {installedList.map((m) => {
              const update = updateByFilename[m.filename];
              const isUpdating = updating[m.filename];
              return (
                <div key={m.filename} className="mod-row static">
                  <div className="cat-row-icon cat-row-icon-empty"><Package size={18} /></div>
                  <div className="mod-body">
                    <div className="mod-name">
                      <b title={m.filename}>{m.title || m.filename}</b>
                      {m.dependencyOf ? <span className="cat-tag">зависимость для {m.dependencyOf}</span> : null}
                    </div>
                    <p className="font-mono !text-[10px]">{m.filename}</p>
                    <div className="mod-meta">
                      {m.source ? <SourceBadge source={m.source} small /> : <span className="cat-tag">bundled</span>}
                      <span className="cat-tag">{m.versionName || m.versionId || '—'}</span>
                      {m.enabled === false || /\.disabled$/i.test(String(m.filename || '')) ? (
                        <span className="cat-tag warn">отключён</span>
                      ) : null}
                      {update ? <span className="cat-tag warn">доступно обновление</span> : null}
                    </div>
                  </div>
                  <div className="cat-dl">{m.size ? <span>{fmtSize(m.size)}</span> : null}</div>
                  {update ? (
                    <button type="button" className="btn btn-ghost btn-sm mod-row-act" onClick={() => updateOne(m.filename)} disabled={isUpdating}>
                      {isUpdating ? <Loader2 size={12} className="animate-spin" /> : <ArrowUpCircle size={12} className="text-amber-300" />} Обновить
                    </button>
                  ) : <span className="mod-row-act cat-tag ok"><Check size={11} /> актуален</span>}
                  {/\.disabled$/i.test(String(m.filename || '')) ? (
                    <button type="button" className="btn btn-ghost btn-sm mod-row-act" onClick={() => enableInstalledMod(m.filename)}>
                      <CheckCircle2 size={12} className="text-emerald-300" /> Включить
                    </button>
                  ) : null}
                  <button type="button" className="win-btn !w-8 !h-8" onClick={() => setConfirmRemove(m)} title={t('common.remove')}>
                    <Trash2 size={13} className="text-rose-300" />
                  </button>
                </div>
              );
            })}
            {!installedList.length ? (
              <div className="cat-empty">
                <div className="cat-empty-ic"><Package size={26} /></div>
                <b>{installed.mods?.length ? 'Ничего не найдено' : 'Модов пока нет'}</b>
                <span>Откройте «Каталог» и установите первый мод.</span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => setView('catalog')}>
                  <ArrowRight size={13} /> В каталог
                </button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {view === 'builds' ? (
        <section className="cat-builds mt-4">
          <div className="flex items-center gap-2 mb-3">
            <Layers size={16} className="text-violet-300" />
            <div className="section-title !text-[16px]">Сборки (инстансы)</div>
            <span className="chip !text-[9px] ml-auto">активная: {activeInstance}</span>
          </div>
          <div className="cat-build-grid">
            {instances.map((i) => (
              <article key={i.name} className={`cat-build ${i.name === activeInstance ? 'on' : ''}`}>
                <div className="cat-build-top">
                  <div className="cat-build-ic"><Boxes size={20} /></div>
                  <div className="min-w-0">
                    <div className="cat-build-name">{i.name}</div>
                    <div className="cat-build-sub">{i.mods} модов · 1.21.1 / NeoForge</div>
                  </div>
                  {i.name === activeInstance ? <span className="cat-tag ok">активна</span> : null}
                </div>
                <div className="cat-build-actions">
                  {i.name !== activeInstance ? (
                    <button type="button" className="btn btn-primary btn-sm flex-1" onClick={() => switchInstance(i.name)}>
                      <CheckCircle2 size={12} /> Выбрать
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-sm flex-1" disabled>
                      <Check size={12} /> Текущая
                    </button>
                  )}
                  {i.name !== 'CreateWelt' ? (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busy}
                      onClick={() => {
                        if (confirm(`Удалить сборку «${i.name}»? Моды и конфиги будут удалены.`)) {
                          vsg.instances.remove(i.name).then(async () => {
                            if (i.name === activeInstance) await vsg.instances.switch('CreateWelt');
                            pushToast?.(`Сборка «${i.name}» удалена`, 'success');
                            await loadInstances();
                            onRefresh?.();
                          });
                        }
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
            <button type="button" className="cat-build cat-build-new" onClick={() => setShowCreate(true)}>
              <FolderPlus size={22} />
              <b>Новая сборка</b>
              <span>Клон или чистая папка mods</span>
            </button>
          </div>
        </section>
      ) : null}

      {progress ? (
        <div className={`mod-progress ${progress.phase === 'error' ? 'err' : ''}`}>
          <div className="mod-progress-head">
            {progress.phase === 'error' ? <AlertTriangle size={14} className="text-rose-300" /> : <Loader2 size={14} className="animate-spin text-cyan-300" />}
            <span className="truncate">{progress.title || 'Установка…'}</span>
            {progress.total ? (
              <span className="opacity-60">{fmtSize(progress.received)} / {fmtSize(progress.total)}</span>
            ) : null}
            <b className="ml-auto">{Math.max(0, Math.min(100, Math.round(progress.percent || 0)))}%</b>
          </div>
          <div className="progress-track !h-2">
            <div
              className={`progress-fill ${progress.percent ? '' : 'indeterminate'}`}
              style={{ width: `${Math.max(4, Math.min(100, progress.percent || 0))}%` }}
            />
          </div>
        </div>
      ) : null}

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
          title="Конфликт зависимостей"
          subtitle="Установка может сломать запуск игры. По умолчанию установка отменяется."
          onClose={() => { setConflict(null); setConflictModsOpen(false); }}
          maxWidth={620}
          icon={<AlertTriangle size={22} className="text-rose-300" />}
        >
          <div className="space-y-2">
            {(conflict.conflicts || []).map((c, i) => (
              <div key={`${c.with}-${i}`} className="rounded-xl border border-rose-400/25 bg-rose-400/10 px-3 py-2 text-[11px] text-rose-100">
                <div className="font-semibold">С «{c.with}»</div>
                <div className="mt-0.5 text-rose-100/80">{c.reason}</div>
                {c.advice ? <div className="mt-1 text-[10px] text-rose-100/60">{c.advice}</div> : null}
              </div>
            ))}
            {conflictModsOpen ? (
              <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-cw-muted mb-1">Конфликтующие файлы</div>
                {(conflict.conflicts || []).filter((c) => c.filename).length ? (
                  (conflict.conflicts || []).filter((c) => c.filename).map((c) => (
                    <div key={`${c.filename}-${c.with}`} className="font-mono text-[10px] text-rose-200 py-0.5">
                      {c.filename} — {c.with}
                    </div>
                  ))
                ) : (
                  <div className="text-[10px] text-cw-muted">Файлы не указаны, смотрите журнал ошибок.</div>
                )}
                {(conflict.issues || []).filter((i) => i.code === 'DEPENDENCY_NOT_FOUND' || i.code === 'DEPENDENCY_NO_VERSION').map((i) => (
                  <div key={`${i.projectId}-${i.code}`} className="text-[10px] text-amber-200 py-0.5">{i.reason}</div>
                ))}
              </div>
            ) : null}
            <div className="text-[10px] text-cw-muted">{conflict.message}</div>
          </div>
          <div className="flex flex-wrap gap-2 justify-end mt-4">
            <button type="button" className="btn btn-ghost" onClick={() => vsg.shell.open('errorLog')}>
              <Info size={14} /> Подробнее
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setConflictModsOpen((v) => !v)}>
              <Layers size={14} /> Показать конфликтующие моды
            </button>
            <button type="button" className="btn btn-primary" onClick={() => { setConflict(null); setConflictModsOpen(false); }}>
              <X size={14} /> Отменить установку
            </button>
            <button type="button" className="btn btn-danger" onClick={() => doInstall(conflict.mod, conflict.versionId, true)}>
              <AlertTriangle size={14} /> Установить всё равно (на свой риск)
            </button>
          </div>
        </Modal>
      ) : null}

      {dependencyReport ? (
        <Modal
          title={dependencyReport.title}
          subtitle={dependencyReport.subtitle}
          onClose={() => setDependencyReport(null)}
          maxWidth={600}
          icon={<Info size={22} className="text-cyan-300" />}
        >
          <div className="space-y-1.5">
            {(dependencyReport.items || []).map((item, i) => (
              <div key={`${item.code || item.projectId || item.code}-${i}`} className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2">
                <div className="text-[11px] font-semibold text-white">{item.mod || item.title || item.projectId || item.dependency}</div>
                <div className="text-[10px] text-cw-muted">{item.reason || item.message}</div>
              </div>
            ))}
          </div>
          <div className="flex gap-2 justify-end mt-4">
            <button type="button" className="btn btn-ghost" onClick={() => vsg.shell.open('errorLog')}>
              <Info size={14} /> Подробнее
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setDependencyReport(null)}>Закрыть</button>
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
