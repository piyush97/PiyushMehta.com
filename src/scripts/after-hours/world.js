// Camera coordinates are in original artwork pixels. Each lighting state
// is drawn independently so nothing jumps as the sky changes.
export function initWorld(home, signal) {
  const $ = (s) => home.querySelector(s);
  const root = $('#roof'),
    canvas = $('#scene'),
    foot = $('#nightline');
  const ctx = canvas.getContext('2d'),
    rail = foot.getContext('2d');
  const cat = $('#cat'),
    greeting = $('#greeting');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let seed = 19;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const stars = Array.from({ length: 510 }, () => [
    Math.floor(random() * 960) - 160,
    -Math.floor(random() * 950) + 141,
    random() * 6,
  ]);
  const lamps = Array.from({ length: 150 }, () => [
    Math.floor(random() * 580),
    Math.floor(random() * 70 + 256),
    random() * 80,
  ]);
  const leaves = Array.from({ length: 28 }, () => [random() * 1200, random() * 400, random() * 3]);
  const load = (name) => {
    const img = new Image();
    img.src = '/after-hours/' + name + '.png';
    return img;
  };
  const train = load('streetcar'),
    names = ['sky', 'cloud', 'city', 'shore', 'roof', 'coder', 'visitor', 'high'];
  const art = [0, 1].map((z) => names.map((name) => load(name + z)));
  const ready = (items) => Promise.all(items.map((im) => im.decode()));
  const other = document.createElement('canvas'),
    layer = other.getContext('2d');
  const nightBtn = $('#time');
  let w,
    h,
    x0,
    y0,
    fw,
    fh,
    t = 0,
    light = 0,
    progress = 0,
    dayReady = false,
    nightReady = false,
    paused = reduced.matches;
  let mouseX = 0,
    mouseY = 0,
    mx = 0,
    my = 0,
    pan = 0,
    last = 0,
    visible = false,
    footVisible = false,
    frame = 0,
    pet = -50;
  let lastCat = '',
    hearts = 0;
  const q = Math.round,
    sin = Math.sin,
    cos = Math.cos,
    PI = Math.PI;
  function line(c, x1, y1, x2, y2, color, k = 1) {
    c.fillStyle = color;
    const n = Math.ceil(Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2))) || 1;
    for (let i = 0; i <= n; i++)
      c.fillRect(q(x1 + ((x2 - x1) * i) / n), q(y1 + ((y2 - y1) * i) / n), k, k);
  }
  function resize() {
    if (!root.clientHeight || !root.clientWidth || innerWidth < 16 || innerHeight < 16) return;
    const ratio = Math.min(4, Math.max(0.23, root.clientWidth / root.clientHeight));
    if (ratio <= 0.9) {
      w = q(Math.max(340, ratio * 585));
      h = q(w / ratio);
      x0 = 628 - w;
    } else {
      h = q(Math.min(622, Math.max(400, 602 / ratio)));
      w = Math.min(902, q(h * ratio));
      x0 = q(Math.max(629 - w, 320 - w / 2));
    }
    y0 = 400 - h;
    for (const c of [canvas, other]) {
      if (c.width !== w) c.width = w;
      if (c.height !== h) c.height = h;
    }
    const ratioEnd = Math.max(0.45, Math.min(3.3, foot.clientWidth / foot.clientHeight));
    fw = ratioEnd < 1.72 ? q(400 * ratioEnd) : 690;
    fh = ratioEnd < 1.72 ? 400 : q(fw / ratioEnd);
    if (foot.width !== fw) foot.width = fw;
    if (foot.height !== fh) foot.height = fh;
    lastCat = '';
    draw();
  }
  function putCat(x, y) {
    if (!dayReady) return;
    const pos = x + ',' + y;
    if (pos === lastCat) return;
    lastCat = pos;
    cat.hidden = false;
    Object.assign(cat.style, {
      left: (100 * (x - x0 + 558)) / w + '%',
      top: (100 * (y - y0 + 249)) / h + '%',
      width: (100 * 52) / w + '%',
      height: (100 * 66) / h + '%',
    });
    Object.assign(greeting.style, {
      left: (100 * (x - x0 + 581)) / w + '%',
      top: (100 * (y - y0 + 244)) / h + '%',
    });
  }
  function sky(c, z, left, top, W) {
    c.drawImage(art[z][0], -160, 0);
    if (top < 0) {
      if (top < -520) {
        c.fillStyle = z ? '#060817' : '#0c0e26';
        c.fillRect(-160, top, 960, -top);
      }
      c.drawImage(art[z][7], -160, -520);
    }
    for (const [x, y, k] of stars) {
      if (y < top || x < left || x > left + W || y > (z ? 136 : 62)) continue;
      const s = sin(k * 3 + t * (1 + k * 0.4));
      c.globalAlpha = (0.42 + s * 0.3) * (z ? 1 : 0.86);
      c.fillStyle = k < 2 ? '#ffb3a3' : '#fff5d9';
      if (k < 0.52 && s > 0.5) {
        c.fillRect(x - 1, y, 3, 1);
        c.fillRect(x, y - 2, 1, 5);
      } else c.fillRect(x, y, 1, 1);
    }
    c.globalAlpha = 1;
  }
  function animateSky(c, z) {
    // Plane crossing above downtown, and migrating gulls in three phases.
    const x = q((t * 7.8 + 442) % 1020) - 150,
      y = q(125 - 0.116 * x);
    for (let k = 0; k < 36; k++) {
      c.globalAlpha = 0.64 * (1 - k / 36);
      c.fillStyle = z ? '#b9ccff' : '#ffe4c0';
      c.fillRect(x - k, y + q(k * 0.12), 1, 1);
    }
    c.globalAlpha = 1;
    line(c, x - 1, y, x + 3, y - 1, '#fff2c2');
    line(c, x, y, x - 1, y - 2, '#fff2c2');
    if (z) {
      const p = (t % 12) - 1;
      if (p >= 0 && p < 0.82) {
        c.globalAlpha = sin((p / 0.82) * PI);
        line(c, 280 - p * 140, 40 + p * 60, 312 - p * 140, 26 + p * 60, '#d2faff');
        c.globalAlpha = 1;
      }
    } else {
      for (let i = 0; i < 7; i++) {
        const bx = q(794 - ((t * 14 + 447 - i * 10) % 990)),
          by = q(127 + Math.abs(i - 2) * 4 + sin(t * 1.9 + i) * 2 + sin(t * 0.4) * 6 + (i % 3) * 2);
        const flap = q(1.8 * sin(t * 6 + i * 8));
        line(c, bx - 3, by + flap, bx, by, '#5a3458');
        line(c, bx, by, bx + 3, by + flap - 1, '#5a3458');
      }
    }
  }
  function sparkle(c, z) {
    for (let i = 0; i < 32; i++) {
      c.globalAlpha = Math.max(0, sin(i * 17 + t * 2.9)) * 0.85;
      c.fillStyle = z ? '#98c6ff' : '#ffdf87';
      c.fillRect(
        q(348 + sin(i * 11) * 21 + sin(i + t * 1.8) * 3),
        286 + ((i * 7) % 27),
        (i % 6) + 1,
        1,
      );
    }
    c.fillStyle = '#ff5941';
    c.globalAlpha = 0.4 + 0.6 * Math.max(0, sin(t * 3));
    c.fillRect(404, 68, 3, 2);
    c.fillStyle = '#fff3c6';
    c.fillRect(405, 68, 1, 1);
    c.globalAlpha = 1;
  }
  function tail(c, z) {
    let px = 596,
      py = 304;
    for (let i = 0; i < 31; i++) {
      let phase = i / 30;
      let curl = sin(t * 1.7) * 3 + sin(t * 0.7) * 3;
      if (t - pet < 1.5) curl += 6 * sin((t - pet) * 5);
      const x = 596 + Math.min(i * 1.45, 18) + sin(phase * PI) * 4 + curl * phase;
      const y = 304 + Math.max(i - 8, 0) * 1.5 + sin(i * 0.5 + t) * 0.8;
      line(c, px, py, x, y, '#111122', 5);
      line(c, px + 3, py + 1, x + 3, y + 1, z ? '#2b2750' : '#42223e');
      px = x;
      py = y;
    }
  }
  function friends(c, z) {
    const coder = art[z][5],
      catImage = art[z][6];
    // Head and shoulders have a two-frame idle pose. The laptop stays on the knees.
    const breath = sin(t * 1.86) > 0.15 ? -1 : 0;
    c.drawImage(coder, 0, 0, 235, 98, 375, 132 + breath, 235, 98);
    c.drawImage(coder, 0, 98, 235, 18, 375, 230 + breath, 235, 18 - breath);
    c.drawImage(coder, 0, 116, 235, 134, 375, 248, 235, 134);
    c.fillStyle = z ? '#91e3ff' : '#fff4b5';
    if (sin(t * 9) > 0) c.fillRect(453, 258, 5, 1);
    tail(c, z);
    const bounce = t - pet < 0.45 ? q(-sin((t - pet) * 7) * 3) : 0;
    c.drawImage(catImage, 556, 237 + bounce);
    if (t % 4.6 < 0.22 || t - pet < 1.1) {
      c.fillStyle = '#161428';
      c.fillRect(564, 267 + bounce, 2, 2);
      c.fillStyle = '#ffba83';
      c.fillRect(564, 268 + bounce, 3, 1);
    }
    if (!paused && t - pet < 1.55) {
      for (let i = 0; i < 3; i++) {
        const a = t - pet - i * 0.24;
        if (a < 0 || a > 1) continue;
        const x = q(565 + 9 * i + 3 * sin(t * 4 + i)),
          y = q(238 - a * 28 + i * 3);
        c.globalAlpha = Math.min(1, (1 - a) * 4);
        c.fillStyle = i === 1 ? '#ffd069' : '#ff6a72';
        c.fillRect(x, y, 3, 3);
        c.fillRect(x + 4, y, 3, 3);
        c.fillRect(x + 1, y + 2, 5, 2);
        c.fillRect(x + 2, y + 4, 3, 1);
        c.fillRect(x + 3, y + 5, 1, 1);
      }
      c.globalAlpha = 1;
    }
  }
  function paint(c, z) {
    c.imageSmoothingEnabled = false;
    c.setTransform(1, 0, 0, 1, -x0, -y0);
    const sx = q(mx * 2),
      sy = q(my + pan * 34),
      ax = q(mx * 5),
      ay = q(my * 3 + pan * 23),
      dx = q(mx * 10),
      dy = q(Math.min(0, my * 5 - pan * 10));
    sky(c, z, x0, y0, w);
    c.save();
    c.translate(sx, sy);
    c.drawImage(art[z][1], -160 + q(sin(t * 0.093) * 18), 0);
    animateSky(c, z);
    c.drawImage(art[z][2], -160, 0);
    sparkle(c, z);
    c.restore();
    c.drawImage(art[z][3], -160 + ax, ay);
    c.fillStyle = z ? '#ffcc85' : '#ffb363';
    for (const [x, y, k] of lamps) {
      if (x > 295 && x < 411) continue;
      const v = sin(t * (0.28 + k * 0.006) + k);
      if (v < 0.6) continue;
      c.globalAlpha = (v - 0.6) * 1.6;
      c.fillRect(x + ax, y + ay, 1, 1);
    }
    c.globalAlpha = 1;
    c.save();
    c.translate(dx, dy);
    if (y0 < 0 || dy > 0) {
      for (const [x, slope] of [
        [-88, 0.36],
        [292, 1.38],
        [377, 1.57],
        [430, 1.45],
        [550, 0.42],
        [569, 0.53],
      ]) {
        for (let j = 0; j < Math.abs(y0) + 8; j++) {
          const u = x - slope * (j + (j * j) / 610);
          line(c, u, -j, u - slope, -j - 1, '#19142e', x === 292 ? 2 : 1);
        }
      }
    }
    c.drawImage(art[z][4], -160, 0);
    friends(c, z);
    c.restore();
    putCat(dx, dy);
    for (const [u, v, k] of leaves) {
      let x = q(830 - ((u + t * (7.6 + k * 3)) % 1200)),
        y = q((v + t * (2 + k) + 5 * sin(t * 0.9 + k * 8)) % 395);
      if (y < 60) continue;
      c.globalAlpha = 0.65 + 0.31 * sin(k * 12 + t);
      c.fillStyle = z ? '#b1e8ff' : k < 1.9 ? '#ffc175' : '#ff7764';
      c.fillRect(x, y, 2, 1);
      if (sin(t * 3 + k) > 0.22) c.fillRect(x + 1, y - 1, 2, 1);
    }
    c.globalAlpha = 1;
    // Silhouette the foreground to keep controls clear of the building lights.
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#0f1023';
    for (let y = 0; y < 62; y++) {
      c.globalAlpha = (1 - y / 62) ** 1.38 * 0.97;
      c.fillRect(0, h - y - 1, w, 1);
    }
    c.globalAlpha = 1;
  }
  function ending() {
    if (!nightReady) return;
    const x = fw < 450 ? 310 : 340 - fw * 0.5,
      y = 400 - fh;
    rail.setTransform(1, 0, 0, 1, -q(x), -y);
    rail.imageSmoothingEnabled = false;
    sky(rail, 1, x, y, fw);
    rail.drawImage(art[1][1], -160 + q(sin(t * 0.1) * 12), 0);
    rail.drawImage(art[1][2], -160, 0);
    rail.drawImage(art[1][3], -160, 0);
    rail.setTransform(1, 0, 0, 1, 0, 0);
    const c = rail,
      track = fh - 48;
    for (let j = 0; j < fh * 0.7; j++) {
      c.globalAlpha = Math.min(1, 0.99 * (1 - j / (fh * 0.72)));
      c.fillStyle = '#0f1023';
      c.fillRect(0, j, fw, 1);
    }
    c.globalAlpha = 1;
    for (let j = 0; j < fw; j += 102) {
      c.fillStyle = '#191835';
      c.fillRect(j, track - 88, 3, 90);
      c.fillRect(j - 12, track - 74, 26, 2);
      line(c, j - 9, track - 73, j, track - 61, '#191835');
    }
    c.fillRect(0, track - 67, fw, 1);
    c.fillRect(0, track - 71, fw, 1);
    c.fillStyle = '#686196';
    c.fillRect(0, track - 2, fw, 2);
    c.fillStyle = '#0f1023';
    c.fillRect(0, track, fw, 60);
    const pos = q(((t * 36 + fw * 0.45 + 160) % (fw + 430)) - 320);
    if (train.naturalWidth) {
      c.drawImage(train, pos, track - 67);
      if (fw < 400) c.drawImage(train, pos + fw + 110, track - 67);
    }
    c.fillStyle = '#3c3462';
    c.fillRect(0, track + 3, fw, 2);
    c.fillStyle = '#262342';
    for (let j = 0; j < fw; j += 7) c.fillRect(j, track + 7, 4, 3);
  }
  function draw() {
    if ((visible || !canvas.dataset.drawn) && dayReady) {
      canvas.dataset.drawn = 'true';
      if (progress === 0 || !nightReady) paint(ctx, 0);
      else if (progress === 1) paint(ctx, 1);
      else {
        paint(ctx, 0);
        paint(layer, 1);
        // Dithered wavefront. The city relights one block at a time.
        const edge = (progress * 1.27 - 0.14) * w;
        for (let row = 0; row < h; row += 4) {
          let l = Math.max(
            0,
            q((w - edge + sin(row * 0.074) * 0.035 * w + sin(row * 17) * 0.024 * w) / 4) * 4,
          );
          if (l < w) ctx.drawImage(other, l, row, w - l, 4, l, row, w - l, 4);
        }
      }
    }
    if (footVisible || (!foot.dataset.drawn && nightReady)) {
      ending();
      foot.dataset.drawn = 'true';
    }
  }
  function tick(now) {
    frame = 0;
    if ((!visible && !footVisible) || document.hidden) return;
    const dt = Math.min(0.072, (now - last) / 1000);
    if (dt >= 1 / 31) {
      last = now;
      if (!paused) t += dt;
      if (light !== progress) {
        let step = paused ? 1 : dt * 1.32;
        progress = light === 1 ? Math.min(1, progress + step) : Math.max(0, progress - step);
      }
      if (!paused) {
        const f = 1 - Math.exp(-dt * 5);
        mx += (mouseX - mx) * f;
        my += (mouseY - my) * f;
        pan += (Math.min(1, scrollY / root.clientHeight) - pan) * f;
      }
      draw();
    }
    if (!paused || light !== progress) wake();
  }
  function wake() {
    if (!signal.aborted && !frame) frame = requestAnimationFrame(tick);
  }
  const observe = new IntersectionObserver((es) => {
    for (const e of es)
      if (e.target === root) visible = e.isIntersecting;
      else footVisible = e.isIntersecting;
    draw();
    wake();
  });
  observe.observe(root);
  observe.observe(foot);
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  observer.observe(foot);
  for (const c of [foot, canvas]) {
    c.addEventListener('contextrestored', () => {
      delete c.dataset.drawn;
      resize();
      wake();
    });
  }
  addEventListener('resize', resize, { signal });
  document.addEventListener('visibilitychange', wake, { signal });
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch' || paused) return;
    mouseX = 0.5 - e.clientX / root.clientWidth;
    mouseY = 0.5 - e.clientY / root.clientHeight;
  });
  root.addEventListener('pointerleave', () => {
    mouseX = 0;
    mouseY = 0;
  });
  function changePause(v) {
    paused = v;
    home.classList.toggle('paused', paused);
    for (const el of home.querySelectorAll('.pause')) {
      el.title = paused ? 'Resume motion' : 'Pause motion';
      el.setAttribute('aria-label', el.title);
      el.querySelector('use').setAttribute('href', paused ? '#play' : '#pause');
    }
    if (paused && dayReady) {
      progress = light;
      draw();
    }
    home.dispatchEvent(new Event('motionchange'));
    wake();
  }
  home.querySelectorAll('.pause').forEach((el) => (el.onclick = () => changePause(!paused)));
  reduced.addEventListener('change', () => changePause(reduced.matches), { signal });
  changePause(paused);
  nightBtn.onclick = () => {
    light = 1 - light;
    nightBtn.setAttribute('aria-pressed', !!light);
    nightBtn.title = light ? 'Switch to sunset' : 'Switch to night';
    nightBtn.setAttribute('aria-label', light ? 'Sunset' : 'Night');
    nightBtn.querySelector('span').textContent = light ? 'Sunset' : 'Night';
    nightBtn.querySelector('use').setAttribute('href', light ? '#sun' : '#moon');
    if (paused || !visible) {
      progress = light;
      draw();
    } else wake();
  };
  let timeout;
  cat.onclick = () => {
    hearts++;
    pet = paused ? -50 : t;
    clearTimeout(timeout);
    greeting.textContent = hearts % 5 === 0 ? 'Best friends!' : paused ? 'Purr…' : '';
    cat.setAttribute('aria-label', 'Pet the cat again. ' + hearts + ' pets.');
    timeout = setTimeout(() => (greeting.textContent = ''), 1900);
    draw();
  };
  resize();
  // The static rooftop remains in place if a layer cannot decode.
  ready(art[0])
    .then(() => {
      if (signal.aborted) return;
      dayReady = true;
      draw();
      wake();
    })
    .catch(() => {
      nightBtn.hidden = true;
    });
  ready([...art[1], train])
    .then(() => {
      if (signal.aborted) return;
      nightReady = true;
      draw();
      wake();
    })
    .catch(() => {
      nightBtn.hidden = true;
    });
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      observer.disconnect();
      observe.disconnect();
    },
    { once: true },
  );
}
