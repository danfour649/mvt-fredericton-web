import { beforeEach, describe, expect, it } from 'vitest';
import { TouchReader } from './touch';

let said: string[];
let touch: TouchReader;
beforeEach(() => {
  said = [];
  touch = new TouchReader({ tap: () => said.push('tap'), swipe: (w) => said.push(w), guard: (on) => said.push(on ? 'guard' : 'drop') });
});

describe('touch controls', () => {
  it('a quick press is a punch', () => {
    touch.down(1, 100, 400, 0);
    touch.tick(90);
    touch.up(1);
    expect(said).toEqual(['tap']);
  });
  it.each([['left', -30, 4], ['right', 30, -6], ['up', 5, -30], ['down', -3, 30]])('calls a swipe %s before the finger lifts', (way, dx, dy) => {
    touch.down(1, 200, 400, 0);
    touch.move(1, 200 + dx, 400 + dy);
    expect(said).toEqual([way]);
    touch.up(1);
    expect(said).toEqual([way]);
  });
  it('a small wobble is still a punch', () => {
    touch.down(1, 200, 400, 0);
    touch.move(1, 212, 409);
    touch.up(1);
    expect(said).toEqual(['tap']);
  });
  it('a finger that stays down is a guard until it lifts', () => {
    touch.down(1, 200, 400, 0);
    touch.tick(200);
    touch.tick(400);
    touch.up(1);
    expect(said).toEqual(['guard', 'drop']);
  });
  it('slips straight out of a guard', () => {
    touch.down(1, 200, 400, 0);
    touch.tick(200);
    touch.move(1, 160, 400);
    expect(said).toEqual(['guard', 'drop', 'left']);
  });
  it('punches with one thumb while the other covers up', () => {
    touch.down(1, 60, 600, 0);
    touch.tick(200);
    touch.down(2, 300, 600, 220);
    touch.up(2);
    expect(said).toEqual(['guard', 'tap']);
  });
  it('a touch the phone takes away never throws a punch', () => {
    touch.down(1, 200, 400, 0);
    touch.cancel(1);
    expect(said).toEqual([]);
  });
});
