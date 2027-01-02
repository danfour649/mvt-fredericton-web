/** Five hearts stand for the 0–100 health meter, 20 points each. */
export function healthHearts(health: number, slots = 5): string {
  const clamped = Math.max(0, Math.min(100, health));
  const filled = clamped <= 0 ? 0 : Math.ceil(clamped / (100 / slots));
  return '♥'.repeat(filled) + '♡'.repeat(slots - filled);
}
