import React from 'react';
import { Minus, Square, X } from 'lucide-react';
import { t } from '../lib/i18n';

export default function TitleBar({ appVersion, onMinimize, onMaximize, onClose }) {
  return (
    <div className="titlebar">
      <div className="flex items-center gap-3 no-drag">
        <img src="./logo.png" alt="VSG" className="w-6 h-6 rounded-md" draggable={false} />
        <span className="text-[13px] font-bold tracking-wide text-white">{t('app.name')}</span>
        <span className="chip !py-0.5 !text-[9px] !text-cyan-200/80">{t('app.tagline')}</span>
        <span className="chip !py-0.5 !text-[9px]">v{appVersion}</span>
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
