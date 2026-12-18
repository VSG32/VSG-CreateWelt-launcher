import React, { useState } from 'react';
import { AlertTriangle, ArrowUpCircle, Download, FileText, Loader2, Sparkles } from 'lucide-react';
import Modal from './Modal';

export default function UpdateBanner({ update, onInstall, installing, progress }) {
  const [notesOpen, setNotesOpen] = useState(false);
  if (!update || update.ignored || (!update.updateAvailable && !update.blockPlay)) return null;

  const danger = Boolean(update.blockPlay);
  const percent = Number(progress?.percent) || 0;

  return (
    <>
      <div className="update-wrap">
        <div className={`update-banner ${danger ? 'update-banner-danger' : 'update-banner-info'}`}>
          <div className={`shrink-0 ${danger ? 'text-rose-300' : 'text-cyan-300'}`}>
            {danger ? <AlertTriangle size={20} /> : <Sparkles size={20} />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[12px] font-bold text-white">
              {danger ? 'Требуется обновление. Играть нельзя.' : `Доступна версия ${update.latest}`}
            </div>
            <div className="text-[10px] text-cw-muted">
              {danger
                ? `Установите ${update.latest}, чтобы продолжить. Текущая версия ${update.current}.`
                : `Текущая версия ${update.current}${update.mandatory ? ' · обновление обязательно' : ''}.`}
            </div>
          </div>
          {!danger ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNotesOpen(true)}>
              <FileText size={13} /> Что нового
            </button>
          ) : null}
          <button
            type="button"
            className={`btn btn-sm ${danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={onInstall}
            disabled={installing}
          >
            {installing ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
            {installing ? `Обновление${percent ? ` ${percent}%` : ''}…` : 'Обновить'}
          </button>
        </div>
      </div>

      {notesOpen ? (
        <Modal
          title={`Что нового в ${update.latest}`}
          subtitle="Список изменений из latest.json"
          onClose={() => setNotesOpen(false)}
          maxWidth={560}
          icon={<ArrowUpCircle size={22} className="text-cyan-300" />}
        >
          <div className="whitespace-pre-line text-[12px] leading-relaxed text-cw-muted">
            {update.notes || 'Описание изменений не указано.'}
          </div>
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={installing}
              onClick={() => {
                setNotesOpen(false);
                onInstall?.();
              }}
            >
              <Download size={13} /> Обновить
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
