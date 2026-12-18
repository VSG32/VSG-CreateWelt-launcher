import React from 'react';
import { Loader2, AlertTriangle, RotateCcw } from 'lucide-react';
import { t } from '../lib/i18n';
import { formatBytes } from '../lib/format';

export default function SplashOverlay({ progress, background, error, onRetry }) {
  const percent = Math.max(0, Math.min(100, Number(progress?.percent) || 0));
  return (
    <div className="splash" style={background ? { backgroundImage: `url("${background}")` } : undefined}>
      <div className="splash-card fade-in">
        <div className="mx-auto mb-5 w-24 h-24 relative">
          <div className="absolute inset-0 rounded-3xl bg-cw-secondary/20 blur-2xl" />
          <img src="./logo.png" alt="VSG-CreateWelt" className="relative w-24 h-24 rounded-3xl shadow-glow" draggable={false} />
        </div>
        <div className="h1 gradient-text">{t('splash.title')}</div>
        <div className="mt-2 text-[12px] text-cw-muted">{t('splash.subtitle')}</div>

        <div className="mt-9 glass !rounded-2xl px-5 py-5 text-left">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-cw-text">
              {error ? <AlertTriangle size={15} className="text-rose-400" /> : <Loader2 size={15} className="text-cyan-300 animate-spin" />}
              <span className="truncate">{error ? t('splash.errorTitle') : progress?.title || t('splash.checking')}</span>
            </div>
            <div className="font-mono text-[18px] font-bold text-white tabular-nums">{Math.round(percent)}%</div>
          </div>
          <div className="progress-track mt-3">
            <div
              className={`progress-fill ${progress?.indeterminate && !error ? 'indeterminate' : ''}`}
              style={{ width: `${percent}%` }}
            />
          </div>
          <div className="mt-2.5 h-4 text-[11px] text-cw-muted truncate">
            {error ? progress?.detail || error : progress?.detail || ''}
          </div>
        </div>

        {error ? (
          <div className="mt-5">
            <div className="text-[12px] text-cw-muted">{t('splash.retryHint')}</div>
            <button type="button" className="btn btn-primary mt-3" onClick={onRetry}>
              <RotateCcw size={15} /> {t('common.retry')}
            </button>
          </div>
        ) : (
          <div className="mt-4 text-[10px] uppercase tracking-[0.2em] text-cw-muted/60">
            createwelt.play.ski · 1.21.1 · NeoForge
          </div>
        )}
      </div>
    </div>
  );
}
