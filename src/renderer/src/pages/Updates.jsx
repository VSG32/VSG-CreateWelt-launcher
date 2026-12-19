import React, { useRef } from 'react';
import { ArrowDown, CheckCircle2, History, Sparkles } from 'lucide-react';
import ReleaseNotes from '../components/ReleaseNotes';

export default function Updates({ releases, appVersion }) {
  const newestRef = useRef(null);
  const current = String(appVersion || '').replace(/^v/i, '');
  const latest = releases?.length ? releases[releases.length - 1] : null;

  function scrollToLatest() {
    newestRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="space-y-5 fade-in updates-page">
      <div className="page-head">
        <div>
          <div className="page-kicker">История лаунчера</div>
          <div className="h1 mt-1">Обновления</div>
          <div className="mt-1.5 text-[12px] text-cw-muted">
            Все выпущенные версии VSG-CreateWelt — от первой до текущей.
          </div>
        </div>
        <div className="page-actions">
          <span className="chip !py-1.5"><History size={13} /> v{current}</span>
          {latest ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={scrollToLatest}>
              <ArrowDown size={13} /> К последним
            </button>
          ) : null}
        </div>
      </div>

      <div className="updates-toolbar">
        <div className="updates-toolbar-icon"><Sparkles size={16} /></div>
        <div className="min-w-0 flex-1">
          <div className="updates-toolbar-title">
            {latest ? `Последняя версия — v${latest.version}` : 'История обновлений'}
          </div>
          <div className="updates-toolbar-sub">
            {latest
              ? `Текущая установленная версия: v${current}. Новые версии появляются здесь автоматически.`
              : 'Список версий пока пуст.'}
          </div>
        </div>
      </div>

      {releases?.length ? (
        <div className="release-list">
          {releases.map((release, index) => {
            const isCurrent = release.version === current;
            const isLatest = index === releases.length - 1;
            return (
              <article
                key={release.version}
                ref={isLatest ? newestRef : null}
                className={`release-card ${isCurrent ? 'is-current' : ''}`}
              >
                <div className="release-card-top">
                  <div className="min-w-0">
                    <div className="release-version">v{release.version}</div>
                    <div className="release-title">{release.title || 'Обновление лаунчера'}</div>
                    <div className="release-date">{release.date}</div>
                  </div>
                  <div className="release-badges">
                    {isCurrent ? (
                      <span className="release-badge current"><CheckCircle2 size={12} /> Установлена</span>
                    ) : null}
                    {isLatest ? <span className="release-badge latest">Последняя</span> : null}
                  </div>
                </div>
                {release.summary ? <p className="release-summary">{release.summary}</p> : null}
                <ReleaseNotes release={release} />
              </article>
            );
          })}
        </div>
      ) : (
        <div className="cat-empty">
          <div className="cat-empty-ic"><History size={24} /></div>
          <b>Пока нет записей</b>
          <span>changelog.json будет дополняться с каждым релизом.</span>
        </div>
      )}
    </div>
  );
}
