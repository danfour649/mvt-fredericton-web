import * as T from 'three';

export function randomStream() {
  let seed = 147;
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

// Paint the distant bank once, then sample the same horizon in the reflections.
const skies = [
  ['#247aba', '#57ade0', '#94d7ef', '#d4f6fa', '#fff2c4', '#ffd393'],
  ['#7f94d4', '#e59db2', '#ffb79f', '#ffdfaa', '#fff5bb', '#ffcc79'],
  ['#396794', '#7199b5', '#d3b5b3', '#ffaf7a', '#ffd780', '#ffad66'],
  ['#0c1444', '#222d66', '#435ba0', '#968ac2', '#ffaca2', '#d46c93'],
  ['#193858', '#416988', '#82afbb', '#cbdad4', '#e0e9ce', '#f3e0c4'],
];
const hills = [
  ['#98c5bb', '#6ba9a3', '#458e86', '#336f61', '#24554a'],
  ['#ca8976', '#b36154', '#984641', '#763a38', '#492e36'],
  ['#c47d70', '#965e65', '#634959', '#38394a', '#1a303c'],
  ['#635987', '#444679', '#2f3363', '#21284a', '#131e38'],
  ['#88999e', '#627e8c', '#43667a', '#294654', '#193646'],
];
function landscape(aspect: number, level: number) {
  const day = level === 0,
    night = level === 3,
    sea = level === 4;
  const cool = day || night || sea;
  const rand = randomStream();
  const canvas = document.createElement('canvas');
  const h = (canvas.height = 640);
  const w = (canvas.width = Math.round(Math.min(3072, (h * aspect) / 0.432)));
  const ctx = canvas.getContext('2d')!;
  const sun = w * 0.605,
    y = h * [0.54, 0.68, 0.715, 0.48, 0.6][level];
  const size = Math.min(h, w * 0.66);
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  skies[level].forEach((color, i) => sky.addColorStop([0, 0.24, 0.46, 0.68, 0.9, 1][i], color));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  function glow(radius: number, color: string) {
    const g = ctx.createRadialGradient(sun, y, 1, sun, y, radius);
    g.addColorStop(0, color);
    g.addColorStop(1, cool ? 'rgba(190,235,255,0)' : 'rgba(255,164,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }
  if (!cool) glow(size * 1.45, '#ffbb6b');
  // Wind-stretched cloud banks with a warm lower rim.
  const lut = Float32Array.from({ length: 65536 }, rand);
  function noise(x: number, z: number) {
    const a = Math.floor(x),
      b = Math.floor(z);
    let u = x - a,
      v = z - b;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    const i = (a + 256 * b) & 65535;
    return (
      (lut[i] * (1 - u) + lut[(i + 1) & 65535] * u) * (1 - v) +
      (lut[(i + 256) & 65535] * (1 - u) + lut[(i + 257) & 65535] * u) * v
    );
  }
  const clouds = ctx.getImageData(0, 0, w, h);
  const data = clouds.data;
  for (let j = 0; j < h * 0.875; j++) {
    const t = j / h,
      z = 3 / (1.14 - t);
    for (let i = 0; i < w; i++) {
      const x = ((i - sun) / size) * z * 0.37 + 16 + level * 2;
      const n =
        noise(x, z) * 0.51 +
        noise(x * 2, z * 2) * 0.24 +
        noise(x * 5, z * 5) * 0.145 +
        noise(x * 12, z * 12) * 0.07 +
        noise(x * 29, z * 29) * 0.035;
      const blend = Math.max(0, Math.min(1, (n - 0.479) * 8)) * 0.8;
      if (!blend) continue;
      const rim = Math.min(1, Math.max(0, (0.65 - n) * 8));
      const idx = (j * w + i) * 4;
      if (cool) {
        const light = day ? 224 : sea ? 104 : 49;
        const cloud = light + rim * (night ? 24 : 72) + t * (sea ? 76 : 22);
        data[idx] += blend * (cloud - data[idx]);
        data[idx + 1] += blend * (cloud + 12 - data[idx + 1]);
        data[idx + 2] += blend * (cloud + (night ? 62 : 22) - data[idx + 2]);
        continue;
      }
      data[idx] += blend * (100 + rim * 140 + t * 80 - data[idx]);
      data[idx + 1] += blend * (99 + rim * 73 + t * 35 - data[idx + 1]);
      data[idx + 2] += blend * (145 + rim * 17 - data[idx + 2]);
    }
  }
  ctx.putImageData(clouds, 0, 0);
  if (night) {
    for (let i = 0; i < w * 0.32; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#ffffffbb' : '#c0e9ff80';
      const r = rand() * 2 + 0.6;
      ctx.fillRect(rand() * w, rand() * h * 0.65, r, r);
    }
  }
  glow(size * 0.69, cool ? '#ceefff70' : '#ffb347');
  glow(size * 0.28, cool ? '#efffff8f' : '#fff795');
  ctx.fillStyle = '#ffffd7';
  ctx.beginPath();
  ctx.arc(sun, y, size * (cool ? 0.061 : 0.089), 0, Math.PI * 2);
  ctx.fill();

  function line(x: number, y: number, X: number, Y: number, width: number) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(X, Y);
    ctx.stroke();
  }
  function pine(x: number, base: number, height: number) {
    ctx.beginPath();
    ctx.moveTo(x, base - height);
    for (const s of [1, -1]) {
      for (let b = 1; b <= 13; b++) {
        const q = s === 1 ? b : 14 - b;
        const by = base - height * (1 - q / 14);
        const len = height * (0.023 + q * 0.009) * (0.6 + rand() * 0.7);
        ctx.lineTo(x + s * len * 0.45, by - height * 0.055 * s);
        ctx.lineTo(x + s * len, by + height * rand() * 0.08);
      }
    }
    ctx.fill();
  }
  for (let k = 0; k < 5; k++) {
    ctx.fillStyle = hills[level][k];
    for (let x = 0; x < w; x += 2) {
      const jut = 0.028 * noise((x / size) * 70, 17 * k) + 0.018 * noise((x / size) * 143, k);
      if (sea && x / w > 0.25 - k * 0.043 + jut && x / w < 0.66 + k * 0.032 + jut) continue;
      const edge = Math.abs(x / w - 0.57) * 2;
      const a = x / size;
      const base =
        h * ((sea ? 0.98 : day ? 0.91 : 0.84) + (sea ? 0.012 : day ? 0.023 : 0.036) * k) -
        size *
          ((sea ? Math.sqrt(edge) * 0.32 : edge ** 2 * (0.16 + 0.05 * k)) +
            0.108 * noise(a * 1.8, 21 * k + 4) +
            0.035 * noise(a * 6, 17 * k) +
            0.009 * noise(a * 31, k)) *
          (1 - k * 0.12);
      const b = Math.min(h - 1, base + size * 0.052);
      ctx.fillRect(x, b, 2.2, h - b);
      if (sea) {
        ctx.fillStyle = 'rgba(6,20,32,' + (0.23 * noise((x / size) * 34, k) + 0.08 * rand()) + ')';
        ctx.fillRect(x, b, 2.1, h - b);
        ctx.fillStyle = hills[level][k];
      }
      if (!sea && k > 0) pine(x, b + 3, size * (0.003 + 0.003 * k) * (1 + rand() * 2.2));
    }
  }
  if (level === 1 || day) {
    // Mottled deciduous crowns between the spruce.
    const leaves = day
      ? ['#29695a', '#427b4f', '#699847', '#aac84d']
      : ['#8d3734', '#ad4729', '#e26c2d', '#ecaa38'];
    for (let i = 0; i < w; i += 7) {
      const x = i / w;
      if (x > 0.26 && x < 0.52) continue;
      const ht = size * (0.025 + 0.06 * noise(i * 0.02, 2) + 0.05 * rand());
      ctx.fillStyle = day ? '#245640' : '#632e26';
      ctx.fillRect(i, h - ht, 8, ht);
      ctx.fillStyle = leaves[Math.floor(rand() * 3)];
      for (let j = 0; j < 42; j++) {
        ctx.beginPath();
        ctx.arc(
          i + (rand() - 0.5) * ht * 0.56,
          h - ht * (0.62 + rand() * 0.59),
          ht * (0.02 + rand() * 0.088),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }
  if (day || level === 1) {
    for (let i = 0; i < w; i += 2) {
      if (i / w > 0.26 && i / w < 0.52) continue;
      ctx.fillStyle = day ? '#193f35' : '#482a2d';
      pine(i, h + 1, (0.015 + rand() * 0.042) * size);
    }
  }
  function polygon(color: string, ...points: number[]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  }
  if (sea) {
    ctx.save();
    ctx.translate(w * 0.803, h);
    ctx.scale(size / 530, size / 530);
    polygon('#263743', -128, 0, -91, -24, -76, -25, -58, -40, 25, -53, 75, -40, 130, 0);
    polygon('#fff7db', -23, -40, -11, -156, 11, -156, 23, -40);
    polygon('#d33729', -17, -98, -14, -126, 14, -126, 17, -98);
    polygon('#a1b0b677', 4, -156, 11, -156, 23, -40, 9, -40);
    ctx.fillStyle = '#213344';
    ctx.fillRect(-18, -158, 36, 7);
    ctx.fillRect(-11, -178, 22, 20);
    ctx.fillRect(-4, -71, 8, 24);
    ctx.fillStyle = '#fff394';
    ctx.fillRect(-8, -175, 16, 13);
    polygon('#b53127', -17, -178, 0, -192, 17, -178);
    polygon('#fff9b632', -8, -175, -305, -181, -305, -122, -8, -162);
    ctx.restore();
  }
  if (night || level === 1) {
    for (let i = 0; i < (night ? 32 : 2); i++) {
      const x = night ? rand() * w : (0.66 + i * 0.123) * w;
      const ht = (0.035 + rand() * 0.038) * size;
      ctx.fillStyle = night ? '#19213b' : '#72312b';
      ctx.fillRect(x, h - ht, ht * 1.5, ht);
      polygon(
        night ? '#0d1930' : '#452c32',
        x - ht * 0.15,
        h - ht,
        x + ht * 0.47,
        h - ht * 1.5,
        x + ht * 1.16,
        h - ht * 1.5,
        x + ht * 1.67,
        h - ht,
      );
      ctx.fillStyle = '#ffd070';
      for (let j = 0; j < 3; j++)
        ctx.fillRect(x + (0.23 + j * 0.41) * ht, h - ht * 0.7, ht * 0.17, ht * 0.27);
    }
  }
  if (level === 2 || day) {
    // A steel through-truss crossing receding toward the far shore.
    const start = w * (day ? 0.5 : 0.69),
      span = Math.min(size * 0.51, w * 0.19);
    ctx.strokeStyle = '#433743';
    ctx.fillStyle = '#3a3039';
    for (let a = 0; a < 8 && start + a * span < w; a++) {
      const x = start + a * span;
      const deck = h * (day ? 0.89 : 0.925) - a * span * 0.058;
      const top = deck - span * 0.193;
      line(x, deck, x + span, deck - span * 0.058, span * 0.031);
      ctx.fillRect(x - span * 0.028, deck, span * 0.056, h - deck);
      line(x, deck + 4, x, deck + span * 0.042, span * 0.088);
      for (let i = 0; i < 8; i++) {
        const X = x + (i * span) / 8,
          Y = deck - (i * span * 0.058) / 8;
        const roof = top - (i * span * 0.058) / 8;
        const left = i === 0 ? Y : roof,
          right = i === 7 ? Y - (span * 0.058) / 8 : roof - (span * 0.058) / 8;
        line(X, left, X + span / 8, right, span * 0.015);
        line(X, left, X, Y, span * 0.009);
        if (i > 0 && i < 7)
          line(X, i % 2 ? Y : left, X + span / 8, i % 2 ? right : Y - (span * 0.058) / 8, span * 0.01);
        ctx.fillStyle = '#ffc37c';
        ctx.fillRect(X, Y - span * 0.024, 2, 2);
        ctx.fillStyle = '#3a3039';
      }
    }
  }
  // Near stands screen the bridge approaches.
  if (!sea)
    for (const side of [0, 1]) {
      const width = w * (side ? 0.12 : 0.265);
      for (let i = 0; i < width; i += 2) {
        const x = side ? w - i : i;
        const f = (1 - i / width) ** 1.45;
        ctx.fillStyle = rand() > 0.38 ? hills[level][4] : day ? '#123f39' : '#112334';
        const ht = (0.025 + f * (0.23 + rand() * 0.42)) * size;
        ctx.fillRect(x, h - ht * 0.44, 3, ht);
        pine(x, h + 4, ht);
      }
    }
  ctx.fillStyle = '#0e202a';
  ctx.fillRect(0, h - 4, w, 4);
  // A small flight of birds gives scale to the gap between hills.
  ctx.strokeStyle = '#433448';
  for (const [dx, dy, span] of [
    [-0.33, -0.215, 0.022],
    [-0.26, -0.18, 0.017],
    [-0.2, -0.225, 0.013],
    [-0.155, -0.19, 0.009],
  ]) {
    const x = sun + dx * size,
      Y = y + dy * size,
      r = span * size;
    ctx.lineWidth = Math.max(1, r * 0.14);
    ctx.beginPath();
    ctx.moveTo(x - r, Y - r * 0.28);
    ctx.quadraticCurveTo(x - r * 0.35, Y - r * 0.36, x, Y + r * 0.17);
    ctx.quadraticCurveTo(x + r * 0.32, Y - r * 0.5, x + r, Y - r * 0.51);
    ctx.stroke();
  }
  const tex = new T.CanvasTexture(canvas);
  tex.minFilter = T.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

export function river(scene: T.Scene) {
  const noise = new T.DataTexture(
    Uint8Array.from({ length: 256 * 256 }, () => Math.random() * 256),
    256,
    256,
    T.RedFormat,
  );
  noise.magFilter = noise.minFilter = T.LinearFilter;
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.needsUpdate = true;
  const uniforms = {
    bank: { value: landscape(innerWidth / innerHeight, 0) },
    shimmer: { value: new T.Vector3() },
    deep: { value: new T.Vector3() },
    time: { value: 0 },
    grain: { value: noise },
    aspect: { value: innerWidth / innerHeight },
  };
  const mesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      depthWrite: false,
      depthTest: false,
      vertexShader: `varying vec2 v;
      void main(){v=uv; gl_Position=vec4(position.xy,1.,1.);}`,
      fragmentShader: `varying vec2 v;
      uniform sampler2D bank, grain;
      uniform float time, aspect;
      uniform vec3 shimmer,deep;
      float n(vec2 p){return texture2D(grain,p/256.).r;}
      void main(){
        float h=.568;
        if(v.y>h){gl_FragColor=texture2D(bank,vec2(v.x,(v.y-h)/(1.-h)));return;}
        float d=(h-v.y)/h;
        vec2 p=vec2((v.x-.605)*aspect*10.,8.)/(d+.075);
        float t=time*.55;
        float chop=n(p*vec2(.84,2.3)+vec2(t,-t))*2.-1.;
        float wave=(n(p*vec2(1.4,6.)+vec2(-t,t*2.))-.5)
           +.57*(n(p*vec2(3.,13.)+t*1.7)-.5)+.33*(n(p*vec2(6.,27.)-t*2.)-.5)+chop*.36;
        float warp=wave*(.18+.65*d)*smoothstep(0.,.08,d);
        float skyY=clamp(d*1.22+warp,.003,.99);
        vec3 refl=texture2D(bank,vec2(v.x+warp*.025,skyY)).rgb;
        float edge=smoothstep(.21,.55,abs(v.x-.57));
        vec3 depth=mix(deep,vec3(.018,.10,.15),clamp(d*.87+edge*.69+wave*.27,0.,1.));
        vec3 water=mix(refl*vec3(.97,.92,.92),depth,clamp(.09+.84*d+edge*.25+wave*.38,0.,.96));
        float radius=abs(v.x-.605)*aspect;
        float sun=exp(-radius/(.027+.082*d));
        water+=shimmer*sun*(.32+smoothstep(.05,.4,wave+.25*chop)*2.15)*(1.-d*.7);
        water+=vec3(.39,.32,.26)*smoothstep(.54,.83,wave)*(.52+d*.4);
        gl_FragColor=vec4(water,1.);
      }`,
    }),
  );
  mesh.renderOrder = -100;
  mesh.frustumCulled = false;
  scene.add(mesh);
  let current = 0;
  let bankAspect = uniforms.aspect.value;
  return {
    update(t: number, level: number, aspect: number) {
      uniforms.time.value = t;
      uniforms.aspect.value = aspect;
      if (current !== level || Math.abs(aspect - bankAspect) > 0.03) {
        uniforms.bank.value.dispose();
        uniforms.bank.value = landscape(aspect, level);
        current = level;
        bankAspect = aspect;
      }
      uniforms.shimmer.value.fromArray(
        [
          [0.56, 0.76, 0.72],
          [1, 0.65, 0.27],
          [1, 0.54, 0.19],
          [0.32, 0.43, 0.76],
          [0.58, 0.7, 0.71],
        ][level],
      );
      uniforms.deep.value.fromArray(
        [
          [0.11, 0.6, 0.61],
          [0.16, 0.38, 0.42],
          [0.11, 0.37, 0.43],
          [0.07, 0.16, 0.38],
          [0.07, 0.41, 0.53],
        ][level],
      );
    },
  };
}
