import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Side-on 1v1 cut-away. Loaded only when a street fight starts.
export type FightFoe = 'ruby' | 'elder' | 'goth-woman' | 'goth-man' | 'moose' | 'bear';

const FOE_URL: Record<FightFoe, string> = {
  ruby: '/street/ruby.glb',
  elder: '/street/elder.glb',
  'goth-woman': '/street/goth-woman.glb',
  'goth-man': '/street/goth-man.glb',
  moose: '/street/moose.glb',
  bear: '/street/bear.glb',
};

export function foeForPed(pedId: string): FightFoe {
  let h = 2166136261;
  for (let i = 0; i < pedId.length; i++) h = Math.imul(h ^ pedId.charCodeAt(i), 16777619);
  const looks: FightFoe[] = ['ruby', 'elder', 'goth-woman', 'goth-man'];
  return looks[(h >>> 0) % looks.length];
}

function fitHeight(root: T.Object3D, height: number) {
  const box = new T.Box3().setFromObject(root);
  const size = box.getSize(new T.Vector3());
  const scale = height / Math.max(size.y, 0.2);
  root.scale.setScalar(scale);
  root.userData.foot = -box.min.y * scale;
}

export async function startFight(foe: FightFoe): Promise<boolean> {
  const root = document.createElement('div');
  root.id = 'fight-screen';
  root.innerHTML = `
    <div class="fight-bars"><span id="fight-you">YOU</span><span id="fight-foe">${foe.toUpperCase()}</span></div>
    <div class="fight-hp"><i id="fight-you-hp"></i><i id="fight-foe-hp"></i></div>
    <p id="fight-round">Round 1</p>
    <div class="fight-pad">
      <button type="button" data-act="punch">Punch</button>
      <button type="button" data-act="kick">Kick</button>
      <button type="button" data-act="block">Block</button>
    </div>`;
  document.body.append(root);

  const canvas = document.createElement('canvas');
  root.prepend(canvas);
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new T.Scene();
  scene.background = new T.Color(0x1a2230);
  const camera = new T.PerspectiveCamera(40, 1, 0.1, 40);
  camera.position.set(0, 1.6, 6.2);
  camera.lookAt(0, 1.1, 0);
  scene.add(new T.HemisphereLight(0xffffff, 0x445566, 1.4));
  const sun = new T.DirectionalLight(0xfff2d0, 1.6);
  sun.position.set(2, 4, 3);
  scene.add(sun);
  const floor = new T.Mesh(new T.PlaneGeometry(12, 6), new T.MeshLambertMaterial({ color: 0x3d4a3a }));
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const loader = new GLTFLoader();
  const load = async (url: string, fallback: number) => {
    try {
      const gltf = await loader.loadAsync(url);
      return gltf.scene;
    } catch {
      const mesh = new T.Mesh(new T.BoxGeometry(0.6, 1.6, 0.4), new T.MeshLambertMaterial({ color: fallback }));
      mesh.position.y = 0.8;
      const g = new T.Group();
      g.add(mesh);
      return g;
    }
  };
  const hero = await load('/riverquest/rob.glb', 0xffd23f);
  const enemy = await load(FOE_URL[foe], 0xc45c4a);
  fitHeight(hero, 1.7);
  fitHeight(enemy, foe === 'moose' ? 2.3 : foe === 'bear' ? 1.9 : 1.7);
  hero.position.set(-1.3, hero.userData.foot ?? 0, 0);
  enemy.position.set(1.3, enemy.userData.foot ?? 0, 0);
  hero.rotation.y = Math.PI / 2;
  enemy.rotation.y = -Math.PI / 2;
  scene.add(hero, enemy);

  let you = 100;
  let them = 100;
  let round = 1;
  let youWins = 0;
  let foeWins = 0;
  let block = false;
  let over = false;
  let won = false;
  const keys = new Set<string>();

  const resize = () => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, Math.round(window.innerHeight * 0.62));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);
  resize();

  const paint = () => {
    (document.getElementById('fight-you-hp') as HTMLElement).style.width = `${you}%`;
    (document.getElementById('fight-foe-hp') as HTMLElement).style.width = `${them}%`;
    (document.getElementById('fight-round') as HTMLElement).textContent =
      over ? (won ? 'You win' : 'You lose') : `Round ${round}`;
  };

  const strike = (kind: 'punch' | 'kick') => {
    if (over) return;
    const dmg = kind === 'kick' ? 14 : 9;
    them = Math.max(0, them - dmg);
    enemy.position.x = 1.55;
    window.setTimeout(() => { enemy.position.x = 1.3; }, 120);
    if (them <= 0) endRound(true);
    paint();
  };

  const endRound = (playerWonRound: boolean) => {
    if (playerWonRound) youWins++;
    else foeWins++;
    if (youWins >= 2 || foeWins >= 2 || round >= 2) {
      over = true;
      won = youWins > foeWins;
      paint();
      window.setTimeout(() => finish(won), 900);
      return;
    }
    round++;
    you = 100;
    them = 100;
    paint();
  };

  let done: (won: boolean) => void = () => undefined;
  const finished = new Promise<boolean>((resolve) => { done = resolve; });
  const finish = (result: boolean) => {
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
    renderer.dispose();
    root.remove();
    done(result);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyJ') strike('punch');
    if (e.code === 'KeyK') strike('kick');
    if (e.code === 'KeyL') block = true;
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code);
    if (e.code === 'KeyL') block = false;
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  root.querySelectorAll('button').forEach((btn) => {
    const act = (btn as HTMLButtonElement).dataset.act;
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (act === 'block') block = true;
      if (act === 'punch') strike('punch');
      if (act === 'kick') strike('kick');
    });
    btn.addEventListener('pointerup', () => { if (act === 'block') block = false; });
  });

  let foeClock = 0;
  const tick = () => {
    if (!root.isConnected) return;
    foeClock += 0.016;
    if (!over && foeClock > 1.15) {
      foeClock = 0;
      const dmg = block ? 3 : 11;
      you = Math.max(0, you - dmg);
      if (you <= 0) endRound(false);
      paint();
    }
    hero.position.y = Math.sin(performance.now() / 280) * 0.03;
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  paint();
  tick();
  return finished;
}
