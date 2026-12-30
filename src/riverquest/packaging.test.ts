import { afterEach, expect, it, vi } from 'vitest';
import { editionPicker } from './packaging';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('remembers each prop separately and avoids the last edition across sessions', () => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
  const first = editionPicker('can', () => 0);
  expect(store.size).toBe(0);
  expect(first()).toBe(0);
  expect(editionPicker('pack', () => 0)()).toBe(0);
  expect(editionPicker('can', () => 0)()).toBe(1);
  expect(editionPicker('pack', () => 0.9)()).toBe(2);
  store.set('can', 'invalid');
  expect(editionPicker('can', () => 0.5)()).toBe(1);
});

it('rotates designs in memory when the browser denies storage', () => {
  const denied = () => {
    throw new Error('blocked');
  };
  vi.stubGlobal('localStorage', { getItem: denied, setItem: denied });
  const pick = editionPicker('pack', () => 0);
  expect([pick(), pick(), pick(), pick()]).toEqual([0, 1, 2, 0]);
});
