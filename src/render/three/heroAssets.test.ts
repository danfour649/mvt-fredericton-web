import { describe, expect, it } from 'vitest';
import type { RenderEntity } from '../../core/renderer';
import { hashId, heroCarFor, heroPedFor, heroYaw } from './heroAssets';

const car = (id: string, extra: Partial<RenderEntity> = {}): RenderEntity => ({
  id,
  kind: 'car-traffic',
  pos: { x: 0, z: 0 },
  heading: 0,
  color: '#fff',
  ...extra,
});

describe('hero street slots', () => {
  it('keeps pickups on the modelled truck and leaves cops and wrecks as boxes', () => {
    expect(heroCarFor(car('parked-2', { kind: 'car-parked', bodyType: 'pickup' }))).toBe('truck');
    expect(heroCarFor(car('traffic-1', { kind: 'car-cop' }))).toBeNull();
    expect(heroCarFor(car('traffic-1', { wrecked: true, bodyType: 'pickup' }))).toBeNull();
  });

  it('assigns a stable hero car or pedestrian from the entity id', () => {
    const id = 'traffic-0';
    expect(heroCarFor(car(id))).toBe(heroCarFor(car(id)));
    expect(['peugeot', 'motorcycle', null]).toContain(heroCarFor(car(id)));
    expect(heroCarFor(car('demo-hero'))).toBe('peugeot');
    const ped: RenderEntity = { id: 'ped-3', kind: 'ped', pos: { x: 1, z: 1 }, heading: 0, color: '#ccc' };
    expect(heroPedFor(ped)).toBe(heroPedFor(ped));
    expect(heroPedFor({ ...ped, down: true })).toBeNull();
    expect(hashId('ped-3')).toBe(hashId('ped-3'));
  });

  it('faces street heading 0 toward +X', () => {
    expect(heroYaw(0)).toBeCloseTo(Math.PI / 2);
  });
});
