import React from 'react';

const GRADIENTS = [
  'linear-gradient(135deg, #22d3ee, #6366f1)',
  'linear-gradient(135deg, #10b981, #0ea5e9)',
  'linear-gradient(135deg, #38bdf8, #4f46e5)',
  'linear-gradient(135deg, #94a3b8, #334155)',
  'linear-gradient(135deg, #22d3ee, #10b981)',
  'linear-gradient(135deg, #6366f1, #38bdf8)'
];

function hashNick(nick) {
  let hash = 0;
  for (const ch of String(nick || '')) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash;
}

export default function Avatar({ nick = '', size = 44, className = '', title = '', online = false }) {
  const text = String(nick || '').trim();
  const initials = (text.slice(0, 2) || '??').toUpperCase();
  const background = GRADIENTS[hashNick(text) % GRADIENTS.length];
  return (
    <span
      className={`vsg-avatar ${className}`}
      title={title || text}
      style={{ width: size, height: size, background, fontSize: Math.max(10, Math.round(size * 0.34)) }}
      aria-hidden={text ? undefined : true}
    >
      {initials}
      {online ? <span className="vsg-avatar-online" /> : null}
    </span>
  );
}
