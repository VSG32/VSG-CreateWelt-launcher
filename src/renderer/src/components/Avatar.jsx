import React from 'react';

const GRADIENTS = [
  'linear-gradient(135deg, #e0b77e, #a97842)',
  'linear-gradient(135deg, #6fbfa0, #2f735e)',
  'linear-gradient(135deg, #c99a4b, #7d5c26)',
  'linear-gradient(135deg, #9fb0bd, #4d5d68)',
  'linear-gradient(135deg, #d2a26a, #7a5330)',
  'linear-gradient(135deg, #a99bb8, #5b4f69)'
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
