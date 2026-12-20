import React from 'react';
import { Minus, Square, X } from 'lucide-react';
import { t } from '../lib/i18n';

export default function TitleBar({ appVersion, onMinimize, onMaximize, onClose }) {
  return (
    <div className="titlebar">
      <div className="flex items-center gap-3 no-drag">
        <span className="text-xs font-semibold tracking-wide text-cw-muted">{t('app.name')}</span>
        <span className="text-xs text-cw-muted">v{appVersion}</span>
      </div>
      <div className="flex items-center gap-1 no-drag">
        <button className="win-btn" onClick={onMinimize} title="Свернуть" type="button">
          <Minus size={15} />
        </button>
        <button className="win-btn" onClick={onMaximize} title="Развернуть" type="button">
          <Square size={12} />
        </button>
        <button className="win-btn close" onClick={onClose} title="Закрыть" type="button">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
