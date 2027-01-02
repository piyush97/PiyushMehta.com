import { initWorld } from './world.js';
export function initHome() {
  const home = document.querySelector('[data-after-hours]');
  if (!home || home.dataset.started) return;
  home.dataset.started = 'true';
  const controller = new AbortController();
  const { signal } = controller;
  document.addEventListener('astro:before-swap', () => controller.abort(), { once: true });
  initWorld(home, signal);
  const $ = (s) => home.querySelector(s),
    all = (s) => Array.from(home.querySelectorAll(s));
  const locale = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Toronto',
    hour: 'numeric',
    minute: '2-digit',
  });
  const clock = () => {
    const now = new Date();
    $('#clock').textContent = locale.format(now);
    $('#clock').dateTime = now.toISOString();
  };
  clock();
  const clockTimer = setInterval(clock, 10000);
  const photo = $('.portrait button');
  photo.onclick = () => {
    let value = photo.getAttribute('aria-pressed') !== 'true';
    photo.setAttribute('aria-pressed', value);
    photo.setAttribute(
      'aria-label',
      value ? 'Pixel art photograph' : 'See original DevFest photograph',
    );
    photo.querySelector('span').textContent = value ? 'Pixel art' : 'See original';
  };
  const stock = [
    [
      'Cadence',
      'PYTHON   SQLITE   RUST',
      'A single SQLite file keeps setup simple.',
      'I trade horizontal scale for offline use.',
    ],
    [
      'agentgate',
      'TYPESCRIPT   NODE.JS',
      'A diff tells me which tests changed.',
      'It cannot prove the behaviour is right.',
    ],
    [
      'Understory',
      'WORKERS   QUEUES   D1',
      'I can validate a reference automatically.',
      'Checking the claim still takes a reader.',
    ],
  ];
  const choices = all('.worknav button');
  let index = 0;
  function showSide(reverse) {
    const [name, stack, ...notes] = stock[index];
    const detail = name + ' · ' + stack + '. ' + notes.join(' ');
    $('#tradeoff').textContent = reverse ? detail : '';
    $('#turn').setAttribute('aria-pressed', reverse);
    $('#turn span').textContent = reverse ? 'Show front' : 'Flip cartridge';
    $('#fallback span').textContent = detail;
    $('#fallback').classList.toggle('reverse', reverse);
  }
  function choose(i) {
    const sel = choices[i];
    choices.forEach((b, n) => {
      b.setAttribute('aria-pressed', n === i);
      document.getElementById(b.getAttribute('aria-controls')).hidden = n !== i;
    });
    $('#work').style.setProperty(
      '--tone',
      ['var(--color-accent)', 'var(--color-danger)', 'var(--color-success)'][i],
    );
    $('#cart').setAttribute(
      'aria-label',
      sel.textContent + ' cartridge. Drag to rotate or use the flip button.',
    );
    $('#fallback img').src = '/after-hours/cover' + i + '.png';
    index = i;
    showSide(false);
    home.dispatchEvent(new CustomEvent('cartridge', { detail: i }));
  }
  choices.forEach((button, i) => {
    button.onclick = () => choose(i);
    button.onkeydown = (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const n = (i + (e.key === 'ArrowLeft' ? 2 : 1)) % 3;
        e.preventDefault();
        choices[n].focus();
        choose(n);
      }
    };
  });
  $('#turn').onclick = () => {
    const v = $('#turn').getAttribute('aria-pressed') !== 'true';
    showSide(v);
    home.dispatchEvent(new CustomEvent('flip', { detail: v }));
  };
  showSide(false);
  $('#cart').onclick = () => $('#turn').click();
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      import('./cartridge.js')
        .then(({ initCartridge }) => {
          if (!signal.aborted) initCartridge(home, stock, index, signal);
        })
        .catch(() => {
          // Leave the illustrated HTML cartridge and flip button operable.
          $('#cart').onclick = () => $('#turn').click();
        });
    },
    { rootMargin: '320px' },
  );
  observer.observe($('#work'));
  const clips = [
    ['03:20', $('#quote blockquote').textContent],
    [
      '06:36',
      '“We decided to deploy Redis Cluster for session caching with read-through Postgres fallback and a hard 4 GB memory cap with volatile-lru eviction.”',
    ],
    [
      '10:15',
      '“We decided to standardize on transactional outbox publishing to AWS SNS and SQS FIFO instead of self-hosted Kafka, with a 14-day Dead Letter Queue retention.”',
    ],
  ];
  const drawWave = (i) => {
    const [stamp, quote] = clips[i];
    $('#quote blockquote').textContent = quote;
    $('.wave span').textContent = stamp;
    const wave = $('.wave canvas'),
      c = wave.getContext('2d');
    c.clearRect(0, 0, wave.width, wave.height);
    const palette = getComputedStyle(home);
    const duration = 732;
    const cut = (stamp.split(':').reduce((s, n) => s * 60 + Number(n), 0) * wave.width) / duration;
    for (let x = 0; x < wave.width; x += 4) {
      const height =
        2 +
        Math.round(
          22 * Math.abs(Math.sin(1 + x * 0.61) * Math.cos(x * 0.041) * Math.sin(0.9 + x * 0.13)),
        );
      c.fillStyle = palette.getPropertyValue(x < cut ? '--color-accent' : '--scene-detail');
      c.fillRect(x, Math.round((wave.height - height) / 2), 2, height);
    }
    c.fillStyle = palette.getPropertyValue('--color-text-primary');
    c.fillRect(Math.round(cut), 0, 3, 30);
  };
  const review = (i) => {
    const text = 'test' + ['.skip', '', '.only'][i] + "('cart', checkCart)";
    $('#code').textContent = text;
    const result = $('#agentgate .result');
    // Only the two test modifiers offered by this example are in scope.
    const blocked = /\btest\.(?:skip|only)\s*\(/.test(text);
    result.classList.toggle('bad', blocked);
    result.textContent = blocked
      ? 'Blocked · test-weakened. ' +
        (i === 0 ? 'The test would never run.' : 'Other tests would be left out.')
      : 'Passed · The test runs with the rest of the suite.';
  };
  const sources = new Set(['s1']);
  const check = (i) => {
    const id = i ? 's9' : 's1',
      result = $('#understory .result');
    $('#cite').textContent = '[' + id + ']';
    const valid = sources.has(id);
    result.classList.toggle('bad', !valid);
    result.textContent = valid
      ? 'Valid · Source s1 points to the Understory architecture notes.'
      : 'Draft stopped · ' + id + ' has no matching source.';
  };
  const fns = [drawWave, review, check];
  all('.options').forEach((row, j) => {
    const buttons = [...row.children];
    buttons.forEach(
      (button, i) =>
        (button.onclick = () => {
          buttons.forEach((b) => b.setAttribute('aria-pressed', button === b));
          fns[j](i);
        }),
    );
  });
  drawWave(0);
  review(0);
  check(0);
  document.addEventListener(
    'themechange',
    () =>
      drawWave(
        all('#cadence .options button').findIndex((b) => b.getAttribute('aria-pressed') === 'true'),
      ),
    { signal },
  );
  // Wind over the roof and distant street noise. No recorded sound or automatic playback.
  let ac,
    active = false;
  const audio = $('#audio');
  function citySound() {
    ac = new AudioContext();
    const n = ac.sampleRate * 8,
      buf = ac.createBuffer(1, n, ac.sampleRate);
    const samples = buf.getChannelData(0);
    for (let i = 0; i < n; i++) samples[i] = 2 * Math.random() - 1;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, ac.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.33, ac.currentTime + 1.2);
    gain.connect(ac.destination);
    for (const [freq, rate, volume] of [
      [145, 0.094, 1.35],
      [510, 0.134, 0.36],
      [2100, 0.21, 0.048],
    ]) {
      const noise = ac.createBufferSource(),
        filter = ac.createBiquadFilter(),
        motion = ac.createOscillator(),
        depth = ac.createGain(),
        level = ac.createGain();
      noise.buffer = buf;
      noise.loop = true;
      filter.type = 'lowpass';
      filter.frequency.value = freq;
      motion.frequency.value = rate;
      depth.gain.value = freq * 0.53;
      level.gain.value = volume;
      motion.connect(depth).connect(filter.frequency);
      noise.connect(filter).connect(level).connect(gain);
      motion.start();
      noise.start(0, Math.random() * 5);
    }
  }
  audio.onclick = async () => {
    try {
      if (!ac) citySound();
      if (active) await ac.suspend();
      else await ac.resume();
      active = !active;
      audio.setAttribute('aria-pressed', active);
      audio.setAttribute('aria-label', active ? 'Sound on' : 'Sound off');
      audio.querySelector('span').textContent = active ? 'Sound on' : 'Sound off';
      audio.title = (active ? 'Mute' : 'Turn on') + ' ambient sound';
    } catch {
      audio.title = 'Audio unavailable in this browser';
      audio.querySelector('span').textContent = 'No audio';
      audio.setAttribute('aria-label', 'No audio');
    }
  };
  document.addEventListener(
    'visibilitychange',
    () => {
      if (ac && active) document.hidden ? ac.suspend() : ac.resume();
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      clearInterval(clockTimer);
      observer.disconnect();
      ac?.close();
    },
    { once: true },
  );
}
