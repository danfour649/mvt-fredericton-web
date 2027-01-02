import { describe, expect, it } from 'vitest';
import { PAGER_BEEP_MS, PAGER_IDLE_MS, pagerBeepDue, pagerPrompting } from './pagerPrompt';

const base = {
  minimized: true,
  hasContent: true,
  unread: false,
  idleMs: 0,
  hushed: false,
};

describe('minimized pager prompt', () => {
  it('stays quiet while the player is active and the message is read', () => {
    expect(pagerPrompting(base)).toBe(false);
    expect(pagerPrompting({ ...base, idleMs: PAGER_IDLE_MS - 1 })).toBe(false);
  });

  it('prompts after the idle time, and while a message is unread', () => {
    expect(pagerPrompting({ ...base, idleMs: PAGER_IDLE_MS })).toBe(true);
    expect(pagerPrompting({ ...base, unread: true })).toBe(true);
  });

  it('stops when the pager is open, empty, or hushed by recent input', () => {
    expect(pagerPrompting({ ...base, minimized: false, unread: true, idleMs: PAGER_IDLE_MS })).toBe(false);
    expect(pagerPrompting({ ...base, hasContent: false, unread: true })).toBe(false);
    expect(pagerPrompting({ ...base, unread: true, hushed: true, idleMs: 1000 })).toBe(false);
    expect(pagerPrompting({ ...base, unread: true, hushed: true, idleMs: PAGER_IDLE_MS })).toBe(true);
  });

  it('beeps once when the prompt starts, then only every few seconds', () => {
    expect(pagerBeepDue(true, 1000, 0)).toBe(true);
    expect(pagerBeepDue(true, 1000 + PAGER_BEEP_MS - 1, 1000)).toBe(false);
    expect(pagerBeepDue(true, 1000 + PAGER_BEEP_MS, 1000)).toBe(true);
    expect(pagerBeepDue(false, 9000, 0)).toBe(false);
  });
});
