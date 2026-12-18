import React, { useEffect, useMemo, useState } from 'react';
import {
  Search, Package, Download, Trash2, Plus, FolderPlus, Layers, RefreshCw,
  AlertTriangle, Loader2, ExternalLink, Sparkles, CheckCircle2, ChevronDown
} from 'lucide-react';
import { t } from '../lib/i18n';
import { vsg } from '../lib/bridge';
import { formatDownloads } from '../lib/format';
import Modal from '../components/Modal';

export default function Mods({ state, onRefresh, pushToast, onGoSettings }) {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('modrinth');
  const [sort, setSort] = useState('relevance');
  const [results, setResults] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [installed, setInstalled] = useState({ mods: [] });
  const [installing, setInstalling] = useState({});
  const [instances, setInstances] = useState([]);
  const [recommended, setRecommended] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [clone, setClone] = useState(true);
  const [confirmRemove, setConfirmRemove] = useState(null);
  const [busy, setBusy] = useState(false);

  const activeInstance = state.settings.instance || 'CreateWelt';
  const currentInstance = useMemo(() => instances.find((i) => i.name === activeInstance), [instances, activeInstance]);

  async function loadInstalled() {
    const res = await vsg.mods.list(activeInstance);
    setInstalled(res || { mods: [] });
  }

  async function loadInstances() {
    const list = await vsg.instances.list();
    setInstances(Array.isArray(list) ? list : []);
  }

  useEffect(() => {
    loadInstalled();
    loadInstances();
    vsg.mods.recommended().then((r) => setRecommended(Array.isArray(r) ? r : []));
    search('', 0, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeInstance]);

  async function search(q = query, nextOffset = 0, replace = true) {
    setLoading(true);
    setError(null);
    try {
      const res = await vsg.mods.search({ query: q, source, sort, offset: nextOffset, limit: 20 });
      if (res?.error) {
        setError(res);
        if (replace) setResults([]);
        return;
      }
      setResults((prev) => (replace ? res.results : [...prev, ...res.results]));
      setTotal(res.total || 0);
      setOffset(nextOffset);
    } catch (err) {
      setError({ message: err?.message || String(err) });
    } finally {
      setLoading(false);
    }
  }

  async function install(mod) {
    setInstalling((s) => ({ ...s, [mod.id]: true }));
    try {
      const res = await vsg.mods.install({ projectId: mod.id, source: mod.source });
      if (!res?.ok) {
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
      await loadInstalled();
      onRefresh?.();
    } catch (err) {
      pushToast?.(err?.message || t('mods.installError'), 'error');
    } finally {
      setInstalling((s) => ({ ...s, [mod.id]: false }));
    }
  }

  async function removeMod(filename) {
    setBusy(true);
    try {
      await vsg.mods.remove(filename);
      pushToast?.(`Удалён: ${filename}`, 'success');
      setConfirmRemove(null);
      await loadInstalled();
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
          <span>1.21.1</span>
          <span className="opacity-40">·</span>
          <span>NeoForge</span>
        </div>
      </div>

      <div className="glass p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-cw-muted" />
            <input
              className="input !pl-9"
              placeholder={t('mods.searchPlaceholder')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && search(query, 0, true)}
            />
          </div>
          <select className="select !w-auto" value={source} onChange={(e) => { setSource(e.target.value); setError(null); }}>
            <option value="modrinth">Modrinth</option>
            <option value="curseforge">CurseForge</option>
          </select>
          <select className="select !w-auto" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="relevance">{t('mods.relevance')}</option>
            <option value="downloads">{t('mods.downloads')}</option>
            <option value="newest">{t('mods.newest')}</option>
          </select>
          <button type="button" className="btn btn-primary btn-sm !px-5" onClick={() => search(query, 0, true)} disabled={loading}>
            {loading ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} {t('common.search')}
          </button>
        </div>

        {error ? (
          <div className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2.5 text-[11px] text-amber-100 flex items-start gap-2">
            <AlertTriangle size={15} className="mt-0.5 shrink-0" />
            <div className="flex-1">
              <div className="font-semibold">{error.error === 'NO_API_KEY' ? t('mods.apiKeyMissing') : t('common.error')}</div>
              <div className="mt-0.5 text-amber-100/80">{error.message || error.error}</div>
              {error.error === 'NO_API_KEY' && onGoSettings ? (
                <button type="button" className="mt-2 text-cyan-300 underline text-[11px]" onClick={onGoSettings}>
                  {t('mods.apiKeyHint')}
                </button>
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
              const isInstalling = installing[mod.id];
              return (
                <article key={`${mod.source}-${mod.id}`} className="glass mod-card p-3.5 flex flex-col gap-2.5">
                  <div className="flex items-start gap-2.5">
                    {mod.icon ? (
                      <img src={mod.icon} alt="" className="w-11 h-11 rounded-xl object-cover border border-white/10" />
                    ) : (
                      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-cyan-400/30 to-violet-500/30 border border-white/10 flex items-center justify-center">
                        <Package size={18} className="text-cyan-200" />
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[12px] font-bold text-white truncate">{mod.title}</div>
                      <div className="text-[10px] text-cw-muted truncate">
                        {t('mods.by')} {mod.author || '—'}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[9px] text-cw-muted">
                        <span className="flex items-center gap-1"><Download size={10} /> {formatDownloads(mod.downloads)}</span>
                        <span className="uppercase tracking-wider">{mod.source === 'modrinth' ? 'Modrinth' : 'CurseForge'}</span>
                      </div>
                    </div>
                  </div>
                  <p className="text-[10px] leading-relaxed text-cw-muted line-clamp-2 min-h-[28px]">{mod.description}</p>
                  <button
                    type="button"
                    className={`btn btn-sm w-full ${installedNames.has(`${mod.id}`) ? 'btn-ghost' : 'btn-primary'}`}
                    onClick={() => install(mod)}
                    disabled={isInstalling}
                  >
                    {isInstalling ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
                    {isInstalling ? t('common.installing') : t('common.install')}
                  </button>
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
            <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
              {(installed.mods || []).map((m) => (
                <div key={m.filename} className="flex items-center gap-2 rounded-lg border border-white/5 bg-white/[0.02] px-2.5 py-2">
                  <Package size={13} className="text-violet-300 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-semibold text-white truncate">{m.title || m.filename}</div>
                    <div className="text-[8px] font-mono text-cw-muted truncate">{m.source || 'bundled'}</div>
                  </div>
                  <button type="button" className="win-btn !w-7 !h-7" onClick={() => setConfirmRemove(m)} title={t('common.remove')}>
                    <Trash2 size={12} className="text-rose-300" />
                  </button>
                </div>
              ))}
              {!installed.mods?.length ? <div className="text-[11px] text-cw-muted px-1">{t('common.empty')}</div> : null}
            </div>
            <button type="button" className="btn btn-ghost btn-sm w-full mt-2" onClick={loadInstalled}>
              <RefreshCw size={12} /> {t('common.refresh')}
            </button>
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
                      search(r.title, 0, true);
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
    </div>
  );
}
