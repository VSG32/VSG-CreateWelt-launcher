import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export default function Modal({ title, subtitle, children, onClose, maxWidth = 520, icon = null }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="glass modal-card !p-0" style={{ maxWidth }}>
        <div className="flex items-start gap-3 p-5 pb-4 border-b border-white/5">
          {icon}
          <div className="min-w-0 flex-1">
            <div className="section-title !text-[16px]">{title}</div>
            {subtitle ? <div className="mt-1 text-[12px] leading-relaxed text-cw-muted">{subtitle}</div> : null}
          </div>
          {onClose ? (
            <button type="button" className="win-btn" onClick={onClose}>
              <X size={16} />
            </button>
          ) : null}
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
