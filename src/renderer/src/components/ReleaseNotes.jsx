import React from 'react';

const SECTIONS = [
  { key: 'added', label: 'Добавлено' },
  { key: 'changed', label: 'Изменено' },
  { key: 'fixed', label: 'Исправлено' },
  { key: 'removed', label: 'Удалено' }
];

export default function ReleaseNotes({ release, compact = false }) {
  if (!release) return null;
  const sections = SECTIONS.filter(({ key }) => (release[key] || []).length);
  if (!sections.length) return null;

  return (
    <div className={`release-sections ${compact ? 'compact' : ''}`}>
      {sections.map(({ key, label }) => (
        <section className={`release-section release-${key}`} key={key}>
          <div className="release-section-title">{label}</div>
          <ul className="release-items">
            {release[key].map((item, index) => (
              <li key={`${key}-${index}`}>{item}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
