import { hudTextScale } from '../platform/hudLayout';

// Android WebViews can enlarge even px text without growing its button.
// Measure the rendered line, as in 2D Play. Only pin fixed-size artwork.
export function watchViewport() {
  const root = document.documentElement;
  const probe = document.createElement('span');
  probe.className = 'text-probe';
  probe.textContent = 'M';
  probe.setAttribute('aria-hidden', 'true');
  document.body.append(probe);
  const controls = document.getElementById('controls')!;
  const action = document.getElementById('action')!;
  const stats = document.querySelector<HTMLElement>('.stats')!;
  const landing = document.getElementById('landing')!;
  const viewport = window.visualViewport;

  function measure() {
    // Some in-app toolbars animate without a window resize. Don't resize
    // the game in response to accessibility pinch zoom.
    const height =
      viewport && Math.abs(viewport.scale - 1) < 0.01
        ? Math.min(innerHeight, Math.round(viewport.height))
        : innerHeight;
    if (height <= 0) return;
    const enlargement = probe.offsetHeight / 100 || 1;
    const k = hudTextScale(enlargement, Math.min(innerWidth, height));
    root.style.setProperty('--view-h', height + 'px');
    root.style.setProperty('--hud-k', k.toFixed(3));
    root.style.setProperty('--hud-pin', Math.min(1, 1 / enlargement).toFixed(3));
  }

  function fit() {
    // Let the captions step aside before they crowd the cast target.
    // Measure the values independently so hiding captions cannot oscillate.
    const values = Array.from(stats.querySelectorAll('b'), (el) => el.offsetWidth);
    const room = controls.clientWidth - action.offsetWidth - 12;
    stats.classList.toggle('compact', room < Math.max(...values) + 33 + 52);
    const ceiling = controls.getBoundingClientRect().top - 10 - landing.offsetHeight;
    landing.style.setProperty('--landing-limit', Math.max(0, ceiling) + 'px');
  }
  const observer = new ResizeObserver(fit);
  for (const el of [controls, action, landing, ...stats.querySelectorAll('b')]) observer.observe(el);
  new ResizeObserver(measure).observe(probe);
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', measure);
  viewport?.addEventListener('resize', measure);
  measure();
  fit();
}
