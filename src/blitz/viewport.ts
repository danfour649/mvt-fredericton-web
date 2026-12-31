import { hudTextScale } from '../platform/hudLayout';

// As in River Quest, measure actual text inflation in embedded Android
// browsers. Pin the artwork and map buttons, allow larger help text.
export function watchViewport() {
  const root = document.documentElement;
  const viewport = window.visualViewport;
  const probe = document.createElement('span');
  probe.className = 'text-probe';
  probe.textContent = 'M';
  probe.setAttribute('aria-hidden', 'true');
  document.body.append(probe);

  function measure() {
    // A collapsing in-app toolbar can resize the visible area alone.
    // Preserve the last layout when the player pinch zooms.
    if (viewport && Math.abs(viewport.scale - 1) >= 0.01) return;
    const height = Math.min(innerHeight, viewport?.height ?? innerHeight);
    if (height <= 0) return;
    const enlargement = probe.offsetHeight / 100 || 1;
    root.style.setProperty('--vh', height / 100 + 'px');
    root.style.setProperty('--pin', String(Math.min(1, 1 / enlargement)));
    root.style.setProperty('--copy', String(hudTextScale(enlargement, Math.min(innerWidth, height))));
  }
  new ResizeObserver(measure).observe(probe);
  viewport?.addEventListener('resize', measure);
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', measure);
  measure();
}
