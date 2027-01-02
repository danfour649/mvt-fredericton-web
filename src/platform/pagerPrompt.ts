/** Idle time before a quiet minimized pager asks for a tap. */
export const PAGER_IDLE_MS = 9000;
/** Gap between gentle reminder beeps while the prompt is showing. */
export const PAGER_BEEP_MS = 3500;

export interface PagerPromptInput {
  minimized: boolean;
  hasContent: boolean;
  unread: boolean;
  idleMs: number;
  /** Input hushed the prompt; it stays quiet until the idle time passes. */
  hushed: boolean;
}

/** Minimized pager should glow and beep. */
export function pagerPrompting(input: PagerPromptInput): boolean {
  if (!input.minimized || !input.hasContent) return false;
  if (input.hushed && input.idleMs < PAGER_IDLE_MS) return false;
  return input.unread || input.idleMs >= PAGER_IDLE_MS;
}

/** True when a reminder beep is due. `lastBeepAt` is 0 before the first beep. */
export function pagerBeepDue(prompting: boolean, nowMs: number, lastBeepAt: number): boolean {
  if (!prompting) return false;
  if (lastBeepAt <= 0) return true;
  return nowMs - lastBeepAt >= PAGER_BEEP_MS;
}
