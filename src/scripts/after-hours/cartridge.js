import * as T from 'three';
// Three independent molded shells share a camera, lighting and interaction.
export function initCartridge(home, stock, initial, signal) {
  const mount = home.querySelector('#cart'),
    turn = home.querySelector('#turn');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  if (!context) return;
  const PI = Math.PI,
    TAU = PI * 2;
  const colors = ['#ffb642', '#ff684b', '#44c8a1'];
  const renderer = new T.WebGLRenderer({ canvas, context });
  mount.onclick = null;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(28, 1, 0.1, 60);
  camera.position.z = 10.65;
  const front = new T.DirectionalLight(0xfff2d8, 2.48);
  front.position.set(-3, 6, 6);
  scene.add(front);
  const rim = new T.DirectionalLight(0xc5c5ff, 3.15);
  rim.position.set(4, 3, -3);
  scene.add(rim);
  scene.add(new T.HemisphereLight(0xfff8ec, 0xb5a5de, 1.92));
  const neutral = new T.Color(0x101025);
  function material(color, gloss = 0.55, metal = 0) {
    return new T.MeshStandardMaterial({ color, roughness: gloss, metalness: metal });
  }
  function add(parent, geometry, mat, x = 0, y = 0, z = 0) {
    const obj = new T.Mesh(geometry, mat);
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  function block(parent, w, h, d, mat, x, y, z) {
    return add(parent, new T.BoxGeometry(w, h, d), mat, x, y, z);
  }
  function minted(group, points, depth, bevel, mat, z) {
    const shape = new T.Shape();
    for (const [i, p] of points.entries()) {
      if (i === 0) shape.moveTo(...p);
      else shape.lineTo(...p);
    }
    shape.closePath();
    const geo = new T.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelSegments: 3,
      bevelSize: bevel,
      bevelThickness: bevel,
      steps: 1,
      curveSegments: 6,
    });
    return add(group, geo, mat, 0, 0, z);
  }
  function soft(parent, w, h, d, b, material, x, y, z) {
    const X = w / 2 - b,
      Y = h / 2 - b;
    const obj = minted(
      parent,
      [
        [-X, -Y],
        [X, -Y],
        [X, Y],
        [-X, Y],
      ],
      d,
      b,
      material,
      z,
    );
    obj.position.x = x;
    obj.position.y = y;
    return obj;
  }
  function ink(tex) {
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return new T.MeshBasicMaterial({ map: tex });
  }
  function label(parent, w, h, x, y, z, W, H, draw) {
    const plate = document.createElement('canvas');
    plate.width = W;
    plate.height = H;
    const c = plate.getContext('2d');
    draw(c);
    const material = ink(new T.CanvasTexture(plate));
    material.transparent = true;
    return add(parent, new T.PlaneGeometry(w, h), material, x, y, z);
  }
  const faceShape = [
    [-1.68, -1.82],
    [1.68, -1.82],
    [1.68, 1.39],
    [1.55, 1.39],
    [1.55, 1.77],
    [1.46, 1.86],
    [-1.6, 1.86],
    [-1.68, 1.76],
  ];
  function model(i) {
    const group = new T.Group(),
      color = new T.Color(colors[i]),
      housing = material(color, 0.33);
    const recess = material(color.clone().lerp(neutral, 0.54)),
      deep = material(color.clone().lerp(neutral, 0.85)),
      highlight = material(color.clone().lerp(new T.Color('white'), 0.17));
    const dark = material('#2a2537'),
      gold = material('#ffa830', 0.3, 0.35);
    const zinc = material('#c6bbc8', 0.35, 0.55);
    minted(group, faceShape, 0.13, 0.055, housing, 0.026);
    minted(group, faceShape, 0.03, 0.05, deep, -0.026);
    minted(group, faceShape, 0.14, 0.055, housing, -0.19);
    // Contact socket and visible pads
    block(group, 2.99, 0.12, 0.36, dark, 0, -1.865, 0);
    for (let j = 0; j < 26; j++)
      block(group, 0.078, 0.123, 0.2, gold, -1.37 + j * 0.11, -1.865, 0.078);
    soft(group, 3.15, 0.055, 0.016, 0.014, highlight, 0, -1.762, 0.21);
    for (let j = 0; j < 5; j++) {
      const y = 1.267 + j * 0.092;
      for (let s of [-1, 1]) {
        const len = s === 1 ? 0.39 : 0.51;
        soft(group, len, 0.047, 0.008, 0.012, recess, s * (1.285 + len / 4), y, 0.211);
        block(group, len, 0.011, 0.016, highlight, s * (1.285 + len / 4), y - 0.025, 0.212);
      }
    }
    soft(group, 2.1, 0.426, 0.01, 0.036, recess, -0.046, 1.447, 0.209);
    soft(group, 2.04, 0.366, 0.01, 0.028, housing, -0.046, 1.45, 0.23);
    label(group, 1.95, 0.29, -0.046, 1.45, 0.275, 650, 99, (c) => {
      c.textAlign = 'center';
      c.fillStyle = 'rgba(39,16,29,.67)';
      c.font = 'bold 58px monospace';
      c.fillText('P M   S Y S T E M', 325, 72);
    });
    soft(group, 3.07, 2.219, 0.012, 0.055, recess, 0, -0.091, 0.213);
    soft(group, 2.98, 2.129, 0.012, 0.035, housing, 0, -0.091, 0.24);
    const tex = new T.TextureLoader().load('/after-hours/cover' + i + '.png', () => refresh());
    tex.magFilter = T.NearestFilter;
    add(group, new T.PlaneGeometry(2.9, 2.03), ink(tex), 0, -0.095, 0.291);
    minted(
      group,
      [
        [-0.192, -1.345],
        [0, -1.52],
        [0.192, -1.345],
      ],
      0.012,
      0.008,
      recess,
      0.213,
    );
    for (const s of [-1, 1]) {
      const ring = add(
        group,
        new T.CylinderGeometry(0.071, 0.071, 0.024, 24),
        deep,
        1.47 * s,
        -1.515,
        0.213,
      );
      ring.rotation.x = PI / 2;
      const screw = add(
        group,
        new T.CylinderGeometry(0.05, 0.05, 0.025, 20),
        zinc,
        1.47 * s,
        -1.515,
        0.226,
      );
      screw.rotation.x = PI / 2;
      block(group, 0.076, 0.018, 0.006, dark, 1.47 * s, -1.515, 0.24).rotation.z = s * 0.72;
    }
    const back = new T.Group();
    group.add(back);
    back.rotation.y = PI;
    for (let j = 0; j < 6; j++)
      soft(back, 2.96, 0.03, 0.006, 0.009, recess, 0, 1.04 + 0.113 * j, 0.249);
    soft(back, 2.98, 1.97, 0.025, 0.025, deep, 0, -0.224, 0.242);
    label(back, 2.88, 1.87, 0, -0.224, 0.296, 720, 468, (c) => {
      c.fillStyle = '#fff4d7';
      c.fillRect(0, 0, 720, 468);
      c.fillStyle = '#20162c';
      c.font = 'bold 55px sans-serif';
      c.fillText(stock[i][0], 38, 84);
      c.font = 'bold 26px monospace';
      c.fillText(stock[i][1], 38, 142);
      c.fillText('PM–0' + (i + 1), 599, 65);
      c.fillRect(38, 170, 644, 4);
      c.font = '28px sans-serif';
      c.fillText(stock[i][2], 38, 230);
      c.fillText(stock[i][3], 38, 274);
      c.fillRect(38, 324, 644, 4);
      for (let p = 38; p < 322; p += 6 + Math.abs(Math.sin(p) * 8))
        c.fillRect(p, 358, 3 + Math.abs(Math.sin(p * 2) * 4), 66);
      c.font = 'bold 26px monospace';
      c.fillText('PIYUSH MEHTA', 492, 399);
    });
    block(back, 2.8, 0.07, 0.025, deep, 0, -1.51, 0.244);
    scene.add(group);
    return group;
  }
  let rendering = 0,
    shown = false,
    hold = false,
    selected = 0,
    flip = false,
    rx = 0.07,
    ry = -0.4,
    tx = 0.07,
    ty = -0.4,
    rot = 0.11,
    elapsed = 0,
    prev = 0,
    dragX = 0,
    dragY = 0,
    lastYaw = 0,
    travel = 0,
    current = -1;
  let still = home.classList.contains('paused');
  const models = colors.map((_, i) => model(i));
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  function pose() {
    const obj = models[selected];
    const bob = still || hold || flip ? 0 : Math.sin(elapsed * 1.35) * 0.076;
    obj.rotation.order = 'YXZ';
    obj.rotation.set(rx, ry, rot);
    obj.position.y = bob;
    renderer.render(scene, camera);
    mount.classList.add('ready');
  }
  function animate(now) {
    rendering = 0;
    if (!shown || document.hidden) return;
    const step = Math.min(0.1, (now - prev) / 1000);
    prev = now;
    if (!still) elapsed += step;
    const k = still || hold ? 1 : 1 - Math.exp(-step * 9);
    rx += (tx - rx) * k;
    ry += (ty - ry) * k;
    rot += ((flip ? 0 : 0.115) - rot) * k;
    pose();
    if (!still) refresh();
  }
  function refresh() {
    if (!signal.aborted && shown && !rendering) rendering = requestAnimationFrame(animate);
  }
  function resize() {
    if (!mount.clientHeight || !mount.clientWidth || innerWidth < 16 || innerHeight < 16) return;
    const aspect = mount.clientWidth / mount.clientHeight;
    renderer.setSize(mount.clientWidth, mount.clientHeight, false);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    refresh();
  }
  function rest() {
    ty = ry + wrap((flip ? PI : -0.4) - ry);
    tx = flip ? 0 : 0.106;
    refresh();
  }
  function swap(i) {
    hold = false;
    flip = false;
    selected = i;
    models.forEach((obj, n) => (obj.visible = n === i));
    if (current !== -1 && !still && current !== i) {
      ry = -1.95;
      rx = 0.29;
      rot = -0.19;
    }
    current = i;
    rest();
  }
  mount.appendChild(renderer.domElement);
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(mount);
  const observer = new IntersectionObserver(
    (entries) => {
      shown = entries[0].isIntersecting;
      refresh();
    },
    { rootMargin: '45px' },
  );
  observer.observe(mount);
  home.addEventListener('cartridge', (e) => swap(e.detail), { signal });
  home.addEventListener(
    'flip',
    (e) => {
      flip = e.detail;
      rest();
    },
    { signal },
  );
  document.addEventListener('visibilitychange', refresh, { signal });
  home.addEventListener(
    'motionchange',
    () => {
      still = home.classList.contains('paused');
      refresh();
    },
    { signal },
  );
  mount.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    mount.setPointerCapture(e.pointerId);
    hold = true;
    travel = 0;
    dragX = e.clientX;
    dragY = e.clientY;
    lastYaw = ry;
  };
  mount.onpointermove = (e) => {
    if (hold) {
      const dx = e.clientX - dragX;
      ty = lastYaw + (dx * TAU) / mount.clientWidth;
      tx = Math.max(-0.55, Math.min(0.55, (e.clientY - dragY) * 0.008));
      travel = Math.max(travel, Math.abs(dx) + Math.abs(e.clientY - dragY));
      refresh();
    } else if (e.pointerType === 'mouse' && !still && !flip) {
      const r = mount.getBoundingClientRect();
      ty = ry + wrap((e.clientX - r.left) / r.width - 0.86 - ry);
      tx = 0.13 + ((e.clientY - r.top) / r.height - 0.5) * 0.71;
    }
  };
  mount.onpointerleave = () => {
    if (!hold) rest();
  };
  mount.onpointercancel = () => {
    hold = false;
    rest();
  };
  mount.onpointerup = () => {
    if (!hold) return;
    hold = false;
    if (travel < 6) {
      turn.click();
      return;
    }
    const towardsBack = Math.cos(ty) < 0;
    if (towardsBack !== flip) turn.click();
    else rest();
  };
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    mount.classList.remove('ready');
    shown = false;
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    shown = true;
    refresh();
  });
  swap(initial);
  flip = turn.getAttribute('aria-pressed') === 'true';
  rest();
  resize();
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(rendering);
      observer.disconnect();
      sizeObserver.disconnect();
      const materials = new Set();
      scene.traverse((object) => {
        if (object.isMesh) {
          object.geometry.dispose();
          materials.add(object.material);
        }
      });
      for (const material of materials) {
        material.map?.dispose();
        material.dispose();
      }
      renderer.dispose();
      canvas.remove();
    },
    { once: true },
  );
}
