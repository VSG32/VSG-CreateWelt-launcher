import React from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import Modal from './Modal';
import ReleaseNotes from './ReleaseNotes';

export default function WhatsNewModal({ release, currentVersion, onAccept, onViewAll }) {
  if (!release) return null;
  return (
    <Modal
      title={`Что нового в v${release.version}`}
      subtitle={[release.date, release.title].filter(Boolean).join(' · ')}
      icon={<Sparkles size={22} className="text-cw-accent-soft" />}
      onClose={onAccept}
      maxWidth={620}
    >
      <div className="whatsnew-version">
        <span className="release-badge current">Установлена</span>
        <span className="whatsnew-current">Текущая версия лаунчера: v{currentVersion}</span>
      </div>
      {release.summary ? <p className="whatsnew-summary">{release.summary}</p> : null}
      <ReleaseNotes release={release} compact />
      <div className="whatsnew-actions">
        {onViewAll ? (
          <button type="button" className="btn btn-ghost" onClick={onViewAll}>
            Все обновления <ArrowRight size={14} />
          </button>
        ) : null}
        <button type="button" className="btn btn-primary" onClick={onAccept}>
          Принять
        </button>
      </div>
    </Modal>
  );
}
