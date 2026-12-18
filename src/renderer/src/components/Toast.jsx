import React from 'react';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export default function Toast({ toast }) {
  if (!toast) return null;
  const Icon = toast.type === 'error' ? AlertTriangle : toast.type === 'success' ? CheckCircle2 : Info;
  const color = toast.type === 'error' ? 'text-rose-300' : toast.type === 'success' ? 'text-emerald-300' : 'text-cyan-300';
  return (
    <div className={`toast ${toast.type || ''}`}>
      <div className="flex gap-2.5">
        <Icon size={17} className={`${color} shrink-0 mt-0.5`} />
        <div className="leading-relaxed">{toast.message}</div>
      </div>
    </div>
  );
}
