import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Side-on cut-away fight. Loaded only when a street fight starts.
export type FightFoe = 'ruby' | 'elder' | 'goth-woman' | 'goth-man' | 'moose' | 'bear';

const FOE_URL: Record<FightFoe, string> = {
  ruby: '/street/ruby.glb',
  elder: '/street/elder.glb',
  'goth-woman': '/street/goth-woman.glb',
  'goth-man': '/street/goth-man.glb',
  moose: '/street/moose.glb',
  bear: '/street/bear.glb',
};

const FOE_NAME: Record<FightFoe, string> = {
  ruby: 'RUBY',
  elder: 'ELDER',
  'goth-woman': 'GOTH',
  'goth-man': 'GOTH',
  moose: 'MOOSE',
  bear: 'BEAR',
};

export function foeForPed(pedId: string): FightFoe {
  let h = 2166136261;
  for (let i = 0; i < pedId.length; i++) h = Math.imul(h ^ pedId.charCodeAt(i), 16777619);
  const looks: FightFoe[] = ['ruby', 'elder', 'goth-woman', 'goth-man'];
  return looks[(h >>> 0) % looks.length];
}

type Move = 'idle' | 'punch' | 'kick' | 'block' | 'hit' | 'down' | 'win' | 'special';

type Rig = {
  root: T.Object3D;
  bones: T.Bone[];
  rest: T.Quaternion[];
};

function fitHeight(root: T.Object3D, height: number) {
  const box = new T.Box3().setFromObject(root);
  const size = box.getSize(new T.Vector3());
  const scale = height / Math.max(size.y, 0.2);
  root.scale.setScalar(scale);
  root.userData.foot = -box.min.y * scale;
}

function bindRig(root: T.Object3D): Rig {
  const bones: T.Bone[] = [];
  root.traverse((obj) => {
    if ((obj as T.Bone).isBone) bones.push(obj as T.Bone);
  });
  return { root, bones, rest: bones.map((bone) => bone.quaternion.clone()) };
}

function poseRig(rig: Rig, move: Move, t: number, face: number) {
  const swing = Math.sin(Math.min(1, t / 0.18) * Math.PI);
  rig.bones.forEach((bone, i) => {
    bone.quaternion.copy(rig.rest[i]);
    const name = bone.name.toLowerCase();
    const arm = /arm|shoulder|hand|clav/.test(name);
    const leg = /leg|thigh|calf|foot|upleg/.test(name);
    const spine = /spine|chest|torso|pelvis|hip/.test(name);
    const head = /head|neck/.test(name);
    let angle = 0;
    if (move === 'idle') angle = Math.sin(t * 3 + i) * 0.04;
    if (move === 'punch' && arm) angle = -1.15 * swing * face;
    if (move === 'kick' && leg) angle = 0.95 * swing * face;
    if (move === 'block' && arm) angle = -0.7;
    if (move === 'hit' && (spine || head)) angle = 0.35 * swing;
    if (move === 'down' && spine) angle = 1.1;
    if (move === 'win' && arm) angle = -1.4;
    if (move === 'special' && (arm || head || spine)) angle = -0.8 * swing * face;
    if (!angle) return;
    bone.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), angle));
  });
  if (!rig.bones.length) {
    rig.root.rotation.z = move === 'down' ? 1.2 : move === 'punch' || move === 'kick' ? -0.15 * swing * face : 0;
  }
}

export async function startFight(foe: FightFoe): Promise<boolean> {
  const root = document.createElement('div');
  root.id = 'fight-screen';
  root.innerHTML = `
    <div class="fight-top">
      <div class="fight-side"><b>ROB</b><i id="fight-you-hp"></i></div>
      <div id="fight-timer">30</div>
      <div class="fight-side foe"><b>${FOE_NAME[foe]}</b><i id="fight-foe-hp"></i></div>
    </div>
    <p id="fight-banner">ROUND 1</p>
    <div class="fight-pad">
      <button type="button" data-act="punch">Punch</button>
      <button type="button" data-act="kick">Kick</button>
      <button type="button" data-act="block">Block</button>
      <button type="button" data-act="special">Special</button>
    </div>`;
  document.body.append(root);

  const canvas = document.createElement('canvas');
  root.prepend(canvas);
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  const scene = new T.Scene();
  scene.background = new T.Color(0x0b1020);
  scene.fog = new T.Fog(0x0b1020, 8, 22);
  const camera = new T.PerspectiveCamera(38, 1, 0.1, 40);
  scene.add(new T.HemisphereLight(0x8aa0c8, 0x1a120c, 0.7));
  const key = new T.DirectionalLight(0xffd2a1, 2.1);
  key.position.set(-3, 6, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  scene.add(key);
  const rim = new T.PointLight(0x6ec8ff, 8, 12);
  rim.position.set(2, 2.4, -2);
  scene.add(rim);
  const ground = new T.Mesh(new T.PlaneGeometry(18, 10), new T.MeshLambertMaterial({ color: 0x2a3038 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  const water = new T.Mesh(new T.PlaneGeometry(18, 4), new T.MeshLambertMaterial({ color: 0x163044 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.01, -3.4);
  scene.add(water);
  for (const x of [-5, 5]) {
    const block = new T.Mesh(new T.BoxGeometry(2.2, 3.2, 1.4), new T.MeshLambertMaterial({ color: 0x3a3030 }));
    block.position.set(x, 1.6, -2.2);
    block.castShadow = true;
    scene.add(block);
  }

  const sparks = new T.Points(
    new T.BufferGeometry(),
    new T.PointsMaterial({ color: 0xffe08a, size: 0.08 }),
  );
  const sparkPos = new Float32Array(18 * 3);
  sparks.geometry.setAttribute('position', new T.BufferAttribute(sparkPos, 3));
  scene.add(sparks);
  let sparkLife = 0;

  const loader = new GLTFLoader();
  const load = async (url: string, fallback: number) => {
    try {
      return (await loader.loadAsync(url)).scene;
    } catch {
      const mesh = new T.Mesh(new T.BoxGeometry(0.6, 1.6, 0.4), new T.MeshLambertMaterial({ color: fallback }));
      mesh.position.y = 0.8;
      const group = new T.Group();
      group.add(mesh);
      return group;
    }
  };
  const hero = await load('/riverquest/rob.glb', 0xffd23f);
  const enemy = await load(FOE_URL[foe], 0xc45c4a);
  fitHeight(hero, 1.7);
  fitHeight(enemy, foe === 'moose' ? 2.15 : foe === 'bear' ? 1.85 : 1.7);
  hero.traverse((obj) => { const mesh = obj as T.Mesh; if (mesh.isMesh) mesh.castShadow = true; });
  enemy.traverse((obj) => { const mesh = obj as T.Mesh; if (mesh.isMesh) mesh.castShadow = true; });
  const heroRig = bindRig(hero);
  const foeRig = bindRig(enemy);
  scene.add(hero, enemy);

  let you = 100;
  let them = 100;
  let round = 1;
  let youWins = 0;
  let foeWins = 0;
  let timer = 30;
  let block = false;
  let over = false;
  let won = false;
  let banner = 1.1;
  let slow = 1;
  let shake = 0;
  let heroMove: Move = 'idle';
  let foeMove: Move = 'idle';
  let heroT = 0;
  let foeT = 0;
  let heroX = -1.35;
  let foeX = 1.35;
  let specialCool = 0;
  let foeClock = 0.8;

  const resize = () => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, Math.round(window.innerHeight * 0.68));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  const paint = () => {
    (document.getElementById('fight-you-hp') as HTMLElement).style.width = `${you}%`;
    (document.getElementById('fight-foe-hp') as HTMLElement).style.width = `${them}%`;
    (document.getElementById('fight-timer') as HTMLElement).textContent = String(Math.ceil(timer));
  };
  const say = (text: string, hold = 0.9) => {
    (document.getElementById('fight-banner') as HTMLElement).textContent = text;
    banner = hold;
  };

  const burst = (x: number) => {
    sparkLife = 0.22;
    for (let i = 0; i < 18; i++) {
      sparkPos[i * 3] = x + (Math.random() - 0.5) * 0.4;
      sparkPos[i * 3 + 1] = 1.1 + Math.random() * 0.5;
      sparkPos[i * 3 + 2] = (Math.random() - 0.5) * 0.3;
    }
    sparks.geometry.attributes.position.needsUpdate = true;
    shake = 0.18;
  };

  const strike = (kind: 'punch' | 'kick' | 'special') => {
    if (over || banner > 0.4 || heroMove === 'down') return;
    if (kind === 'special' && specialCool > 0) return;
    heroMove = kind;
    heroT = 0;
    if (kind === 'special') specialCool = 2.4;
    const reach = Math.abs(foeX - heroX);
    if (reach > 2.3) return;
    const dmg = kind === 'kick' ? 12 : kind === 'special' ? 16 : 8;
    const blocked = foeMove === 'block';
    them = Math.max(0, them - (blocked ? 2 : dmg));
    foeMove = them <= 0 ? 'down' : 'hit';
    foeT = 0;
    foeX += 0.18;
    burst((heroX + foeX) / 2);
    if (them <= 0) {
      slow = 0.28;
      say(youWins + 1 >= 2 || round >= 2 ? "STREET'S YOURS" : 'DOWN', 1.2);
      window.setTimeout(() => endRound(true), 1100);
    }
    paint();
  };

  const endRound = (playerWonRound: boolean) => {
    if (over) return;
    slow = 1;
    if (playerWonRound) youWins++;
    else foeWins++;
    if (youWins >= 2 || foeWins >= 2 || round >= 2) {
      over = true;
      won = youWins > foeWins;
      heroMove = won ? 'win' : 'down';
      foeMove = won ? 'down' : 'win';
      say(won ? "STREET'S YOURS" : 'DOWN YOU GO', 1.4);
      window.setTimeout(() => finish(won), 1400);
      return;
    }
    round++;
    you = 100;
    them = 100;
    timer = 30;
    heroX = -1.35;
    foeX = 1.35;
    heroMove = 'idle';
    foeMove = 'idle';
    say(`ROUND ${round}`, 1);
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
    if (e.code === 'KeyJ') strike('punch');
    if (e.code === 'KeyK') strike('kick');
    if (e.code === 'KeyL') { block = true; heroMove = 'block'; }
    if (e.code === 'KeyU') strike('special');
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'KeyL') { block = false; if (heroMove === 'block') heroMove = 'idle'; }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  root.querySelectorAll('button').forEach((btn) => {
    const act = (btn as HTMLButtonElement).dataset.act;
    btn.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      if (act === 'block') { block = true; heroMove = 'block'; }
      if (act === 'punch') strike('punch');
      if (act === 'kick') strike('kick');
      if (act === 'special') strike('special');
    });
    btn.addEventListener('pointerup', () => {
      if (act === 'block') { block = false; if (heroMove === 'block') heroMove = 'idle'; }
    });
  });

  let last = performance.now();
  const tick = (now: number) => {
    if (!root.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000) * slow;
    last = now;
    banner = Math.max(0, banner - dt);
    if (banner === 0 && (document.getElementById('fight-banner') as HTMLElement).textContent !== '') {
      (document.getElementById('fight-banner') as HTMLElement).textContent = '';
    }
    specialCool = Math.max(0, specialCool - dt);
    heroT += dt;
    foeT += dt;
    if (heroMove !== 'idle' && heroMove !== 'block' && heroMove !== 'down' && heroMove !== 'win' && heroT > 0.32) heroMove = block ? 'block' : 'idle';
    if (foeMove === 'hit' && foeT > 0.28) foeMove = 'idle';

    if (!over && banner <= 0) {
      timer = Math.max(0, timer - dt);
      if (timer === 0) endRound(you >= them);
      foeClock -= dt;
      if (foeClock <= 0 && foeMove !== 'down') {
        foeClock = foe === 'moose' || foe === 'bear' ? 1.35 : 1.05;
        const special = (foe === 'moose' || foe === 'bear') && Math.random() < 0.45;
        foeMove = special ? 'special' : Math.random() < 0.25 ? 'block' : Math.random() < 0.5 ? 'kick' : 'punch';
        foeT = 0;
        if (foeMove !== 'block' && Math.abs(foeX - heroX) < 2.4) {
          const dmg = foeMove === 'special' ? 15 : foeMove === 'kick' ? 11 : 8;
          you = Math.max(0, you - (block ? 2 : dmg));
          if (!block) {
            heroMove = you <= 0 ? 'down' : 'hit';
            heroT = 0;
            heroX -= 0.16;
          }
          burst((heroX + foeX) / 2);
          if (you <= 0) {
            slow = 0.28;
            say('DOWN YOU GO', 1.1);
            window.setTimeout(() => endRound(false), 1100);
          }
        }
        if (foeMove === 'special') foeX -= foe === 'moose' ? 0.45 : 0.2;
      }
      paint();
    }

    heroX += ( -1.35 - heroX) * Math.min(1, dt * 3);
    foeX += (1.35 - foeX) * Math.min(1, dt * 2.2);
    hero.position.set(heroX, hero.userData.foot ?? 0, 0);
    enemy.position.set(foeX, enemy.userData.foot ?? 0, 0);
    hero.rotation.y = Math.PI / 2;
    enemy.rotation.y = -Math.PI / 2;
    poseRig(heroRig, heroMove, heroT + now / 1000, 1);
    poseRig(foeRig, foeMove, foeT + now / 1000, -1);

    if (sparkLife > 0) {
      sparkLife -= dt;
      sparks.visible = true;
    } else sparks.visible = false;

    const mid = (heroX + foeX) / 2;
    const span = Math.abs(foeX - heroX);
    shake = Math.max(0, shake - dt);
    camera.position.set(mid + (Math.random() - 0.5) * shake, 1.55, 5.4 + span * 0.7);
    camera.lookAt(mid, 1.05, 0);
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  };
  paint();
  say('ROUND 1', 1);
  window.setTimeout(() => say('FIGHT!', 0.7), 1000);
  requestAnimationFrame(tick);
  return finished;
}
