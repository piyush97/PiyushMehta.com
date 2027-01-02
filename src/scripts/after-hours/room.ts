// The two transparent planes share the 400 × 244 pixel grid of the room art.
// The window sits behind the furniture, the desk sits in front of it.
export function initRoom() {
  const room = document.querySelector<HTMLElement>('[data-room]');
  if (!room || room.dataset.bound) return;
  const sky = room.querySelector<HTMLCanvasElement>('[data-window]')?.getContext('2d');
  const desk = room.querySelector<HTMLCanvasElement>('[data-desk]')?.getContext('2d');
  if (!sky || !desk) return;
  room.dataset.bound = 'true';
  const scene = room.dataset.room;
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const controller = new AbortController();
  const { signal } = controller;
  const controls = room.querySelector<HTMLElement>('.room-controls')!;
  const motion = controls.querySelector<HTMLButtonElement>('[data-motion]')!;
  const light = controls.querySelector<HTMLButtonElement>('[data-light]')!;
  const rain = controls.querySelector<HTMLButtonElement>('[data-rain]');
  const mix = controls.querySelector<HTMLButtonElement>('[data-mix]');
  const palette = getComputedStyle(room);
  const token = (name: string) => palette.getPropertyValue('--scene-' + name).trim();
  const paper = token('paper'),
    gold = token('gold'),
    mint = token('mint'),
    coral = token('coral');
  const colours = [mint, coral, gold];
  let batch = 0;
  let raining = !!rain;
  let visible = false;
  let paused = media.matches;
  let tick = 0;
  let timer: number | undefined;
  try {
    paused ||= sessionStorage.getItem('interior-paused') === 'true';
  } catch {}

  function box(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    colour: string,
  ) {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  const drawDesk = (x: number, y: number, w: number, h: number, colour: string) =>
    box(desk, x, y, w, h, colour);

  function steam(x: number, y: number) {
    for (let i = 0; i < 3; i++) {
      const age = (tick + 14 * i) % 42;
      for (let j = 0; j < 6; j++) {
        desk!.globalAlpha = (42 - age) / 60;
        drawDesk(x + i * 3 + 2 * Math.sin((age + j) * 0.28), y - age / 2 - j, 1, 1, paper);
      }
    }
    desk!.globalAlpha = 1;
  }

  function blink(x: number, y: number, size: number) {
    if (tick % 58 < 55) return;
    for (const side of [-1, 1]) {
      drawDesk(
        x + side * 10 * size - 4 * size,
        y,
        Math.ceil(9 * size),
        Math.ceil(13 * size),
        token('screen'),
      );
      drawDesk(x + side * 10 * size - 3 * size, y + size * 7, Math.ceil(6 * size), 2, mint);
    }
  }

  function bubbles(x: number, y: number, colour: string) {
    for (let i = 0; i < 6; i++) {
      const age = (tick * 2 + i * 13) % 79;
      const radius = 1 + (i % 3);
      const left = x + Math.sin(age * 0.15 + i * 2) * 8;
      const top = y - age * 0.51;
      drawDesk(left - radius, top - radius + 1, 2 * radius + 1, radius * 2 - 1, colour);
      drawDesk(left - radius + 1, top - radius, 2 * radius - 1, radius * 2 + 1, colour);
      drawDesk(left, top - 1, 1, 1, paper);
    }
  }

  const render = () => {
    sky.clearRect(0, 0, 400, 244);
    desk.clearRect(0, 0, 400, 244);
    // Constrain all outdoor effects to the window, including on transparent frames.
    if (raining) {
      for (let i = 0; i < 98; i++) {
        const y = (i * 47 + tick * (3 + (i % 5))) % 184;
        const x = ((i * 223) % 400) - y * 0.15;
        sky.globalAlpha = 0.18 + (i % 4) * 0.08;
        box(sky, x, y, 1, 4 + (i % 3), paper);
        box(sky, x - 1, y + 5, 1, 2, paper);
      }
      sky.globalAlpha = 1;
    } else {
      for (let i = 0; i < 19; i++) {
        const age = (tick + i * 19) % 89;
        if (age > 18) continue;
        const x = (i * 143) % 389,
          y = 13 + ((i * 31) % 72),
          r = age > 6 && age < 12 ? 2 : 0;
        box(sky, x - r, y, 1 + 2 * r, 1, paper);
        box(sky, x, y - r, 1, 1 + 2 * r, gold);
      }
      const age = tick % 136;
      if (age < 36) {
        for (let i = 0; i < 21; i++) {
          sky.globalAlpha = (21 - i) / 24;
          box(sky, 324 - age * 5 + i, 17 + (age * 5 - i) * 0.32, 1, 1, paper);
        }
        sky.globalAlpha = 1;
      }
    }
    switch (scene) {
      case 'writing':
        steam(264, 146);
        // Pencil line travels across the right page.
        drawDesk(205, 197, Math.min(26, tick % 50), 1, token('ink'));
        break;
      case 'projects':
        // Lights chase around the centre marquee. Scan lines stay within each CRT.
        for (let i = 0; i < 6; i++) {
          drawDesk(139 + i * 18, 20, 10, 2, (i + Math.floor(tick / 3)) % 3 === 0 ? paper : gold);
        }
        desk.globalAlpha = 0.19;
        drawDesk(145, 70 + (tick % 68), 96, 2, paper);
        drawDesk(55, 99 + (tick % 49), 69, 1, paper);
        drawDesk(276, 99 + (tick % 49), 69, 1, paper);
        desk.globalAlpha = 1;
        break;
      case 'lab': {
        const colour = colours[batch];
        if (batch) {
          // Mix a new solution inside the tapered glass and keep its highlights.
          desk.globalAlpha = 0.81;
          for (let i = 0; i < 40; i++) {
            const r = 20 + Math.floor(i * 0.54);
            drawDesk(192 - r, 134 + i, r * 2, 1, colour);
          }
          desk.globalAlpha = 1;
        }
        for (let i = 0; i < 10; i++) {
          drawDesk(177 + ((i * 13) % 31), 173 - ((tick + i * 7) % 38), 2, 2, paper);
        }
        bubbles(192, 73, colour);
        bubbles(280, 101, coral);
        drawDesk(149, 183, 96, 3, colour);
        drawDesk(53 + (tick % 52), 108, 1, 37, mint);
        blink(336, 140, 1);
        break;
      }
      case 'contact': {
        // A folded letter flies between the wires and the post box.
        const x = ((tick * 3) % 540) - 45;
        const y = 60 + Math.cos(x / 32) * 15;
        for (let i = 0; i < 21; i++) {
          box(sky, x + i, y - i * 0.34, 1, 1 + Math.floor((21 - i) * 0.45), paper);
          box(sky, x + i, y + 8 - i * 0.73, 1, 1, gold);
        }
        break;
      }
      case 'ask':
        blink(299, 107, 1.7);
        steam(59, 141);
        for (let i = 0; i < 3; i++)
          drawDesk(158 + i * 7, 122, 3, 3, tick % 21 > i * 5 ? paper : mint);
        break;
      case 'mcp':
        blink(126, 114, 1.51);
        blink(287, 114, 1.51);
        drawDesk(177 + (tick % 44), 128 - (tick % 44) * 0.66, 5, 3, gold);
        break;
      case 'uses':
      case 'services':
        if (tick % 12 < 7)
          drawDesk(scene === 'uses' ? 203 : 172, scene === 'uses' ? 128 : 104, 6, 4, paper);
        if (scene === 'uses') steam(81, 148);
        else steam(305, 134);
        break;
      case 'about':
        steam(305, 150);
        break;
      case 'resume': {
        const key = Math.floor(tick / 2) % 13;
        drawDesk(130 + key * 12, 130, 5, 5, coral);
        drawDesk(157 + (tick % 82), 111, 6, 3, coral);
        break;
      }
      case 'videos':
        steam(300, 124);
        for (const x of [99, 142]) {
          const angle = tick * 0.15;
          drawDesk(x + 11 * Math.cos(angle), 162 + 11 * Math.sin(angle), 3, 3, paper);
        }
        break;
      case 'system':
        for (let i = 0; i < 7; i++)
          drawDesk(
            238 + (Math.floor(tick / 3 + i) % 4) * 9,
            181 - i * 22,
            6,
            3,
            i % 3 ? mint : gold,
          );
        break;
      case 'lost':
      case 'search':
        if (tick % 68 < 12) {
          const x = scene === 'lost' ? 44 : 53;
          const y = scene === 'lost' ? 65 : 72;
          drawDesk(x - 5, y, 4, 5, paper);
        }
        break;
    }
  };

  const sync = () => {
    window.clearInterval(timer);
    room.dataset.paused = String(paused);
    const label = paused ? 'Resume motion' : 'Pause motion';
    motion.setAttribute('aria-label', label);
    motion.title = label;
    render();
    if (!paused && visible && !document.hidden) {
      timer = window.setInterval(() => {
        tick++;
        render();
      }, 1000 / 15);
    }
  };

  light.onclick = () => {
    const dusk = room.dataset.time !== 'dusk';
    room.dataset.time = dusk ? 'dusk' : 'night';
    light.querySelector('span')!.textContent = dusk ? 'Night' : 'Sunset';
  };
  motion.onclick = () => {
    paused = !paused;
    try {
      sessionStorage.setItem('interior-paused', String(paused));
    } catch {}
    sync();
  };
  if (rain)
    rain.onclick = () => {
      raining = !raining;
      rain.setAttribute('aria-pressed', String(raining));
      render();
    };
  if (mix)
    mix.onclick = () => {
      batch = (batch + 1) % colours.length;
      render();
    };
  const observer = new IntersectionObserver(([entry]) => {
    if (signal.aborted) return;
    visible = entry.isIntersecting;
    sync();
  });
  observer.observe(room);
  media.addEventListener(
    'change',
    () => {
      paused = media.matches;
      sync();
    },
    { signal },
  );
  document.addEventListener('visibilitychange', sync, { signal });
  document.addEventListener(
    'astro:before-swap',
    () => {
      controller.abort();
      observer.disconnect();
      window.clearInterval(timer);
    },
    { once: true },
  );
  sync();
  controls.hidden = false;
}
