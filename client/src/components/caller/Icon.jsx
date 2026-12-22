import { createElement } from 'react';
import { FILLED_ICONS, STROKE_ICONS } from './iconData';

const draw = (shapes) =>
  shapes.map(([tag, attrs, ...children], index) =>
    createElement(tag, { key: index, ...attrs }, children.length ? draw(children) : undefined)
  );

/** A line icon (Lucide) in the current text colour. Decorative: screen readers skip it. */
export function Icon({ name, className = '' }) {
  return (
    <svg
      className={`ci ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {draw(STROKE_ICONS[name])}
    </svg>
  );
}

/** A filled medical icon (Healthicons) in the current text colour. */
export function HealthIcon({ name, className = '' }) {
  return (
    <svg className={`hi ${className}`} viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false">
      {draw(FILLED_ICONS[name])}
    </svg>
  );
}

// The logo, drawn for this project.
/** Red square with a white six-armed star: the logo. */
export function BrandMark() {
  return (
    <svg className="mark" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
      <rect width="36" height="36" rx="8" fill="var(--red)" />
      <g fill="#fff">
        <rect x="15.5" y="7" width="5" height="22" rx="1.2" />
        <rect x="15.5" y="7" width="5" height="22" rx="1.2" transform="rotate(60 18 18)" />
        <rect x="15.5" y="7" width="5" height="22" rx="1.2" transform="rotate(-60 18 18)" />
      </g>
    </svg>
  );
}
