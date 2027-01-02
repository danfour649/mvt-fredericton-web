/** The door between the street and the fight. The fight, its models and its
 *  styles are fetched only when somebody throws the first punch. */
import type { Game } from '../core/game';
import type { WorldModel } from '../core/world';
import type { GameAudio } from '../platform/audio';
import type { Haptics } from '../platform/haptics';
import type { ThreeStreet } from '../render/three/ThreeStreet';

interface Parts {
  game: Game;
  world: WorldModel;
  /** The street on screen, or null when another renderer is drawing it. */
  street: ThreeStreet | null;
  audio: GameAudio;
  haptics: Haptics;
}

export class Fights {
  /** True while one is on. The street holds still until it is over. */
  open = false;
  private parts: Parts;

  constructor(parts: Parts) {
    this.parts = parts;
  }

  /** Call every frame: starts a fight if the game has asked for one. */
  check() {
    const { game } = this.parts, request = game.fightRequest;
    if (this.open || game.fightLock || !request) return;
    this.open = true;
    game.fightLock = true;
    game.fightRequest = null;
    void this.run(request).catch((error) => {
      console.warn('The fight could not start', error);
      return 'fled' as const;
    }).then((result) => {
      game.finishFight(result, request);
      this.open = false;
    });
  }

  private async run(request: NonNullable<Game['fightRequest']>) {
    const { game, world, audio, haptics } = this.parts;
    audio.silence();
    const [{ fight }, { MOOSE, BEAR, local }, { citizenFor }] = await Promise.all([
      import('./fight'), import('./foes'), import('../render/three/crowd'),
    ]);
    const foe = request.foe === 'moose' ? MOOSE : request.foe === 'bear' ? BEAR : local(citizenFor(request.pedId ?? ''));
    return fight({
      street: (this.parts.street ??= await this.build()),
      world,
      foe,
      near: { ...game.playerPos },
      entities: game.buildFrame().entities.filter((e) => e.id !== request.pedId),
      sound: (noise) => audio.brawl(noise),
      buzz: (pattern) => haptics.brawl(pattern),
    });
  }

  /** The Canvas and MapLibre views have no 3D street, so make one to fight in. */
  private async build() {
    const [{ ThreeStreet }, { scatterTrees }] = await Promise.all([import('../render/three/ThreeStreet'), import('../render/dressing')]);
    const { world } = this.parts, street = new ThreeStreet();
    street.init(world, scatterTrees(world), world.buildings.map(() => []));
    return street;
  }
}
