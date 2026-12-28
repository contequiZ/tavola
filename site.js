'use strict';

const find = selector => document.querySelector(selector);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canHover = matchMedia('(hover: hover)');

function selectButton(button) {
  const group = button.parentElement;
  group.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-pressed', 'true');
}

const heroScreen = find('#hero-screen');
const screens = {
  medieval: ['medieval-rua', 'Vila medieval em 3D ao entardecer, com feira e casas iluminadas'],
  steampunk: ['steampunk-rua', 'Praça steampunk em 3D, com chaminés, canos de cobre e feira'],
  cyberpunk: ['cyberpunk-noite', 'Cidade cyberpunk em 3D numa noite de chuva, com letreiros de neon'],
  modern: ['modern-entardecer', 'Cidade moderna em 3D ao entardecer, com igreja, praça e carros']
};

function whenVisible(element, update) {
  let visible = false;
  const refresh = () => update(visible && !document.hidden);
  const observer = new IntersectionObserver(entries => {
    // Numa rolagem rápida chegam vários avisos juntos: vale o último.
    visible = entries.at(-1).isIntersecting;
    refresh();
  });
  observer.observe(element);
  document.addEventListener('visibilitychange', refresh);
  reducedMotion.addEventListener('change', refresh);
}

// A pausa escolhida pelo visitante prevalece sobre a saída do mouse ou do foco.
function autoAdvance(container, delay, advance) {
  const pause = container.querySelector('.pause');
  const label = pause.getAttribute('aria-label').replace('Pausar ', '');
  let paused = false;
  let visible = false;
  let timer;

  function schedule() {
    clearTimeout(timer);
    const busy = container.matches(':focus-within, :active') || (canHover.matches && container.matches(':hover'));
    const stopped = !visible || paused || reducedMotion.matches || busy;
    container.toggleAttribute('data-paused', stopped);
    if (stopped) return;
    timer = setTimeout(() => {
      advance();
      schedule();
    }, typeof delay === 'function' ? delay() : delay);
  }

  pause.addEventListener('click', () => {
    paused = !paused;
    pause.setAttribute('aria-label', (paused ? 'Retomar ' : 'Pausar ') + label);
    pause.querySelector('use').setAttribute('href', paused ? '#play' : '#pause');
    schedule();
  });
  container.addEventListener('click', event => {
    if (event.detail && !canHover.matches) event.target.closest('button')?.blur();
  });
  for (const event of ['mouseenter', 'mouseleave', 'focusin', 'focusout', 'pointerdown', 'pointerup']) {
    container.addEventListener(event, () => queueMicrotask(schedule));
  }
  whenVisible(container, shown => {
    visible = shown;
    pause.hidden = reducedMotion.matches;
    schedule();
  });
  return schedule;
}

const cinema = find('.cinema');
const film = find('.film');
const dots = find('.cinema .dots');
const sceneTitle = find('.scene-title');
const shots = {
  rua: 'Rua da vila',
  alto: 'Vista do alto',
  entardecer: 'Entardecer',
  neve: 'Neve',
  noite: 'Noite',
  'interior2-alto': 'Interior'
};
let reel = [];
let frame = 0;
let pending;
const scheduleFilm = autoAdvance(cinema, 7200, () => showFrame(frame + 1));

function showFrame(index) {
  frame = (index + reel.length) % reel.length;
  const { src, title, alt } = reel[frame];
  const current = film.querySelector('.current');
  const next = film.querySelector('img:not(.current)');
  selectButton(dots.children[frame]);
  pending = src;
  if (current.getAttribute('src') === src) return;
  next.src = src;
  next.alt = alt;
  next.decode().then(() => {
    if (pending !== src) return;
    current.classList.remove('current');
    current.setAttribute('aria-hidden', 'true');
    next.classList.add('current');
    next.removeAttribute('aria-hidden');
    sceneTitle.textContent = title;
  }).catch(() => {
    // Uma troca rápida de estilo pode interromper a decodificação anterior.
    if (pending !== src) return;
    const previous = reel.findIndex(shot => shot.src === current.getAttribute('src'));
    if (previous >= 0) {
      frame = previous;
      selectButton(dots.children[frame]);
    }
  });
}

function setReel(style, name) {
  const city = style === 'modern' || style === 'cyberpunk';
  const order = ['alto', 'entardecer', 'neve', 'interior2-alto', 'rua'];
  if (city) order.splice(3, 0, 'noite');
  reel = order.map(shot => {
    let title = shots[shot];
    if (city && shot === 'rua') title = 'Rua da cidade';
    if (style === 'cyberpunk' && shot === 'neve') title = 'Chuva';
    return { src: 'assets/' + style + '-' + shot + '.webp', title, alt: title + ' · ' + name };
  });
  dots.replaceChildren();
  reel.forEach(({ title }, index) => {
    const dot = document.createElement('button');
    dot.setAttribute('aria-label', title);
    dot.setAttribute('aria-pressed', 'false');
    dot.addEventListener('click', () => showFrame(index));
    dots.append(dot);
  });
  showFrame(0);
  scheduleFilm();
}

cinema.querySelector('.previous').addEventListener('click', () => showFrame(frame - 1));
cinema.querySelector('.next').addEventListener('click', () => showFrame(frame + 1));
cinema.addEventListener('keydown', event => {
  const keys = { ArrowLeft: frame - 1, ArrowRight: frame + 1, Home: 0, End: reel.length - 1 };
  if (!(event.key in keys)) return;
  event.preventDefault();
  showFrame(keys[event.key]);
  if (dots.contains(event.target)) dots.children[frame].focus();
});

let drag;
film.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  film.setPointerCapture(event.pointerId);
  drag = event.clientX;
});
film.addEventListener('pointerup', event => {
  if (!event.isPrimary || drag === undefined) return;
  const dx = event.clientX - drag;
  drag = undefined;
  if (Math.abs(dx) > 35) showFrame(frame + (dx < 0 ? 1 : -1));
});
film.addEventListener('pointercancel', () => {
  drag = undefined;
  scheduleFilm();
});

document.querySelectorAll('.style-options button').forEach(button => {
  button.addEventListener('click', () => {
    const style = button.dataset.style;
    const [file, alt] = screens[style];
    selectButton(button);
    document.documentElement.dataset.style = style;
    heroScreen.src = 'assets/' + file + '.webp';
    heroScreen.alt = alt;
    setReel(style, button.textContent.trim());
    showSeat(activeSeat, false);
    refreshTour();
    showWeather();
    dressHorizons();
    drawDie();
  });
});
setReel('medieval', 'Medieval');

const menu = find('#menu');
function closeMenu() {
  menu.setAttribute('aria-expanded', 'false');
}

menu.addEventListener('click', () => {
  menu.setAttribute('aria-expanded', String(menu.getAttribute('aria-expanded') !== 'true'));
});

// d20 em 3D, sem biblioteca: um icosaedro girado por matriz e pintado face a face.
const roll = find('#roll');
const outcome = find('#outcome');
const dieCanvas = find('#d20');
const pen = dieCanvas.getContext('2d');

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => a.map(n => n / Math.hypot(...a));
const turn = (m, v) => m.map(row => dot(row, v));

const dieFaces = (() => {
  const p = (1 + Math.sqrt(5)) / 2;
  const points = [];
  for (const a of [-1, 1]) for (const b of [-p, p]) points.push([0, a, b], [a, b, 0], [b, 0, a]);
  const corners = points.map(unit);
  const near = (a, b) => dot(a, b) > .4 && dot(a, b) < .5;
  const faces = [];
  for (let i = 0; i < 12; i++) for (let k = i + 1; k < 12; k++) for (let l = k + 1; l < 12; l++) {
    const face = [corners[i], corners[k], corners[l]];
    if (!near(face[0], face[1]) || !near(face[1], face[2]) || !near(face[0], face[2])) continue;
    const center = [0, 1, 2].map(n => (face[0][n] + face[1][n] + face[2][n]) / 3);
    const normal = unit(center);
    const up = unit(face[0].map((n, axis) => n - center[axis]));
    // Os cantos em volta do centro, na ordem em que a face é desenhada.
    faces.push({ corners: face, center, normal, up, right: cross(up, normal), value: 0 });
  }
  // Como num dado de verdade, faces opostas somam 21.
  const values = [20, 2, 14, 8, 17, 5, 11, 3, 9, 15];
  for (const face of faces) {
    if (face.value) continue;
    face.value = values.shift();
    faces.find(other => dot(other.normal, face.normal) < -.99).value = 21 - face.value;
  }
  return faces;
})();

// Gira em volta de um eixo por cima da posição final, com o número de frente.
function dieMatrix(face, angle) {
  const [x, y, z] = unit([.8, 1, .35]);
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  const spin = [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c]
  ];
  const rest = [face.right, face.up, face.normal];
  return spin.map(row => [0, 1, 2].map(col => row[0] * rest[0][col] + row[1] * rest[1][col] + row[2] * rest[2][col]));
}

let dieValue = 20;
let sparks = [];

function drawDie(angle = 0, lift = 0, glow = 0, shake = 0) {
  const css = getComputedStyle(document.documentElement);
  const color = name => css.getPropertyValue(name).trim();
  const fumble = dieValue === 1 && glow > 0;
  const accent = fumble ? '#ff5a5a' : color('--color-gold-400');
  const matrix = dieMatrix(dieFaces.find(face => face.value === dieValue), angle);
  const size = 196;
  const middle = 250 - lift * 70;
  pen.resetTransform();
  pen.clearRect(0, 0, 520, 520);

  // Sombra: encolhe e clareia quando o dado sobe.
  pen.globalAlpha = .5 - lift * .3;
  pen.fillStyle = '#000';
  pen.filter = 'blur(12px)';
  pen.beginPath();
  pen.ellipse(260, 468, 130 - lift * 45, 17 - lift * 6, 0, 0, Math.PI * 2);
  pen.fill();
  pen.filter = 'none';
  if (glow) {
    const halo = pen.createRadialGradient(260, middle, 120, 260, middle, 258);
    halo.addColorStop(0, accent);
    halo.addColorStop(1, 'transparent');
    pen.globalAlpha = glow * .6;
    pen.fillStyle = halo;
    pen.fillRect(0, 0, 520, 520);
  }
  pen.globalAlpha = 1;

  const light = unit([-.45, .75, .8]);
  for (const face of dieFaces) {
    const normal = turn(matrix, face.normal);
    if (normal[2] <= 0) continue;
    const at = v => { const [x, y] = turn(matrix, v); return [260 + shake + x * size, middle - y * size]; };
    const shade = Math.max(0, dot(normal, light));
    pen.beginPath();
    face.corners.forEach((corner, i) => pen[i ? 'lineTo' : 'moveTo'](...at(corner)));
    pen.closePath();
    pen.fillStyle = color('--color-ink-800');
    pen.fill();
    pen.globalAlpha = shade * shade * .55;
    pen.fillStyle = accent;
    pen.fill();
    pen.globalAlpha = Math.pow(shade, 14) * .5;
    pen.fillStyle = '#fff';
    pen.fill();
    pen.globalAlpha = 1;
    pen.lineJoin = 'round';
    pen.lineWidth = 5;
    pen.strokeStyle = accent;
    pen.stroke();

    // O número deita junto com a face.
    const right = turn(matrix, face.right);
    const up = turn(matrix, face.up);
    const [x, y] = at(face.center);
    pen.setTransform(right[0], -right[1], -up[0], up[1], x, y);
    pen.font = '700 ' + (face.value === dieValue && !angle ? 82 : 64) + 'px ' + color('--font-display');
    pen.textAlign = 'center';
    pen.textBaseline = 'alphabetic';
    pen.fillStyle = face.value === dieValue && !angle ? '#fff' : color('--color-gold-200');
    pen.fillText(face.value === 6 || face.value === 9 ? face.value + '.' : face.value, 0, 27);
    pen.resetTransform();
  }
  pen.fillStyle = accent;
  for (const spark of sparks) {
    pen.globalAlpha = Math.max(0, spark.life);
    pen.beginPath();
    pen.arc(spark.x, spark.y, 2 + spark.life * 4, 0, Math.PI * 2);
    pen.fill();
  }
  pen.globalAlpha = 1;
}

let rolling = 0;
roll.addEventListener('click', () => {
  cancelAnimationFrame(rolling);
  dieValue = 1 + Math.floor(Math.random() * 20);
  sparks = [];
  const special = dieValue === 20 || dieValue === 1;
  const finish = () => {
    outcome.dataset.roll = dieValue;
    outcome.textContent = dieValue === 20 ? '20! Acerto crítico!' : dieValue === 1 ? '1... Falha crítica!' : 'Você tirou ' + dieValue + '.';
  };
  if (reducedMotion.matches) {
    finish();
    drawDie(0, 0, special ? 1 : 0);
    return;
  }
  delete outcome.dataset.roll;
  outcome.textContent = 'Rolando...';
  const start = performance.now();
  let last = start;
  let landed = false;
  const step = now => {
    const time = Math.max(0, now - start) / 1500;
    const dt = Math.min(.04, (now - last) / 1000);
    last = now;
    if (time < 1) {
      // Dois quiques, cada um mais baixo, enquanto o giro perde força.
      const hop = time < .5 ? Math.sin(time / .5 * Math.PI) : time < .8 ? Math.sin((time - .5) / .3 * Math.PI) * .32 : 0;
      drawDie(Math.pow(1 - time, 2.6) * 17, hop);
      rolling = requestAnimationFrame(step);
      return;
    }
    if (!landed) {
      landed = true;
      finish();
      if (dieValue === 20) {
        sparks = Array.from({ length: 46 }, () => {
          const way = Math.random() * Math.PI * 2;
          const speed = 120 + Math.random() * 260;
          return { x: 260, y: 250, vx: Math.cos(way) * speed, vy: Math.sin(way) * speed - 90, life: 1 };
        });
      }
    }
    if (!special) { drawDie(); return; }
    const after = (now - start - 1500) / 1000;
    for (const spark of sparks) {
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vy += 320 * dt;
      spark.life -= dt * .75;
    }
    drawDie(0, 0, Math.min(1, after * 4), dieValue === 1 ? Math.sin(after * 60) * 9 * Math.max(0, 1 - after * 2) : 0);
    if (after < 1.5) rolling = requestAnimationFrame(step);
  };
  rolling = requestAnimationFrame(step);
});
document.fonts.ready.then(() => drawDie());

function dismissOutside(event) {
  if (!menu.contains(event.target) && !find('#nav').contains(event.target)) closeMenu();
}

document.addEventListener('click', dismissOutside);
document.addEventListener('focusin', dismissOutside);
find('#nav').addEventListener('click', closeMenu);
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || menu.getAttribute('aria-expanded') !== 'true') return;
  closeMenu();
  menu.focus();
});

// No celular o instalador do Windows não serve: o visitante leva o link para o PC.
const mobile = /Android/i.test(navigator.userAgent) ? 'android'
  : /iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'ios' : '';
if (mobile) document.documentElement.dataset.mobile = mobile;
document.querySelectorAll('.copy').forEach(button => {
  const label = button.querySelector('span');
  const text = label.textContent;
  button.addEventListener('click', async () => {
    const link = button.parentElement.querySelector('a[href$=".exe"]').href;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Távola para Windows', text: 'Baixe a Távola no PC do Mestre:', url: location.origin + location.pathname });
        return;
      } catch (error) {
        if (error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      label.textContent = 'Link copiado';
    } catch {
      // Navegador sem permissão para a área de transferência: copia de um campo selecionado.
      const field = document.createElement('textarea');
      field.value = link;
      field.style.cssText = 'position:fixed;opacity:0';
      document.body.append(field);
      field.select();
      const copied = document.execCommand('copy');
      field.remove();
      button.focus();
      label.textContent = copied ? 'Link copiado' : 'Não deu para copiar';
    }
    setTimeout(() => { label.textContent = text; }, 3000);
  });
});

async function updateVersion() {
  try {
    const response = await fetch('https://raw.githubusercontent.com/contequiZ/mesa-vtt-versoes/main/estavel.json');
    if (!response.ok) return;
    const { version, date, pc, android } = JSON.parse((await response.json()).index);
    const day = new Date(date);
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) return;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || day.toISOString().slice(0, 10) !== date) return;
    const sizes = { pc: pc.size, android: android.size };
    if (!Object.values(sizes).every(size => Number.isSafeInteger(size) && size >= 500000)) return;

    const format = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });
    const label = 'Versão ' + version + ', ' + format.format(day);
    document.querySelectorAll('.version').forEach(link => { link.textContent = label; });
    document.querySelectorAll('[data-size]').forEach(span => {
      span.textContent = Math.round(sizes[span.dataset.size] / 1e6) + ' MB';
    });
  } catch {
    // Os dados do HTML continuam disponíveis sem conexão.
  }
}
updateVersion();

const wideGuide = matchMedia('(min-width: 781px)');
function arrangeGuide() {
  // No computador os quatro grupos ficam sempre abertos.
  document.querySelectorAll('.chapters details').forEach(group => {
    group.open = wideGuide.matches;
    group.firstElementChild.tabIndex = wideGuide.matches ? -1 : 0;
  });
}
wideGuide.addEventListener('change', arrangeGuide);
arrangeGuide();

// A textura é calculada uma vez. Cada nuvem reutiliza um destes recortes.
function cloudTexture() {
  const cloud = document.createElement('canvas');
  cloud.width = 160;
  cloud.height = 120;
  const ctx = cloud.getContext('2d');
  const noise = document.createElement('canvas');
  const grain = noise.getContext('2d');
  for (const size of [4, 8, 16, 32, 64]) {
    noise.width = size;
    noise.height = size * .75;
    const pixels = grain.createImageData(noise.width, noise.height);
    for (let i = 0; i < pixels.data.length; i += 4) {
      pixels.data[i] = Math.random() * 255;
      pixels.data[i + 3] = 255;
    }
    grain.putImageData(pixels, 0, 0);
    ctx.globalAlpha = size === 4 ? 1 : .22;
    ctx.drawImage(noise, 0, 0, cloud.width, cloud.height);
  }
  const image = ctx.getImageData(0, 0, cloud.width, cloud.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const x = (i / 4 % cloud.width) / 80 - 1;
    const y = Math.floor(i / 4 / cloud.width) / 60 - 1;
    const density = Math.max(0, 1 - x * x - y * y);
    const light = image.data[i] * 1.5 - 45;
    image.data[i] = light * .84;
    image.data[i + 1] = light * .91;
    image.data[i + 2] = light + 15;
    image.data[i + 3] = density * density * (light + 55);
  }
  ctx.putImageData(image, 0, 0);
  return cloud;
}

const textures = Array.from({ length: 8 }, cloudTexture);

// Onde ficam as casas, as pás, as engrenagens e as chaminés de cada cenário, em frações da imagem.
const scenery = {
  'medieval-a': {walls:[0.141,0.274,0.394,0.527,0.658,0.794],sails:[[0.7109,0.6142,0.2255]],gears:[],smoke:[[0.2113,0.3797,'smoke'],[0.6077,0.572,'smoke'],[0.8554,0.3667,'smoke'],[0.8971,0.3714,'smoke']]},
  'medieval-b': {walls:[0.406,0.74],sails:[],gears:[],smoke:[[0.6246,0.5569,'smoke'],[0.8329,0.4618,'smoke']]},
  'steampunk-a': {walls:[0.156,0.292,0.431,0.583,0.75],sails:[],gears:[[0.0701,0.6465,0.0709,1],[0.094,0.6324,0.0425,-1],[0.2195,0.5395,0.0633,1],[0.2405,0.5062,0.0392,-1],[0.3523,0.7077,0.0709,1],[0.3762,0.6897,0.0425,-1],[0.487,0.7312,0.0552,1],[0.6731,0.61,0.0637,1],[0.6944,0.5849,0.0382,-1],[0.8337,0.6272,0.0637,1],[0.8548,0.605,0.0382,-1],[0.4266,0.8363,0.0655,1],[0.4484,0.807,0.0393,-1],[0.9612,0.8364,0.0564,1]],smoke:[[0.0275,0.7435,'steam'],[0.1226,0.7511,'steam'],[0.0577,0.2685,'smoke'],[0.0914,0.2078,'smoke'],[0.1251,0.1471,'smoke'],[0.2473,0.1802,'steam'],[0.3202,0.7654,'steam'],[0.4031,0.7588,'steam'],[0.3244,0.3814,'smoke'],[0.3694,0.3144,'smoke'],[0.5079,0.4324,'smoke'],[0.562,0.705,'steam'],[0.5283,0.6193,'steam'],[0.6264,0.2196,'smoke'],[0.6925,0.2157,'smoke'],[0.615,0.5672,'steam'],[0.6937,0.4275,'steam'],[0.8181,0.2832,'smoke'],[0.873,0.3056,'smoke'],[0.9122,0.6,'steam'],[0.8059,0.4806,'steam'],[0.1667,0.7217,'steam'],[0.9299,0.7339,'steam']]},
  'steampunk-b': {walls:[0.344,0.677],sails:[],gears:[[0.1338,0.6089,0.0864,1],[0.163,0.5916,0.0518,-1],[0.5406,0.6267,0.0709,1],[0.5645,0.6087,0.0425,-1]],smoke:[[0.1288,0.2364,'smoke'],[0.1527,0.1749,'smoke'],[0.1766,0.1134,'smoke'],[0.4983,0.7304,'steam'],[0.6016,0.7222,'steam'],[0.4975,0.253,'smoke'],[0.5336,0.1867,'smoke'],[0.5697,0.1205,'smoke'],[0.8205,0.492,'smoke'],[0.7651,0.7529,'steam'],[0.8286,0.6724,'steam'],[0.3906,0.8409,'steam'],[0.924,0.8377,'steam']]},
  'cyberpunk-a': {walls:[0.129,0.269,0.404,0.51,0.598,0.706,0.806,0.879],sails:[],gears:[],smoke:[]},
  'cyberpunk-b': {walls:[0.271,0.469,0.704],sails:[],gears:[],smoke:[]},
  'modern-a': {walls:[0.144,0.306,0.475,0.631,0.792],sails:[],gears:[],smoke:[[0.05,0.5324,'smoke'],[0.5328,0.5064,'smoke'],[0.8704,0.5929,'smoke']]},
  'modern-b': {walls:[0.36,0.708],sails:[],gears:[],smoke:[[0.8214,0.3971,'smoke']]}
};
const rides = {
  steampunk: [['dirigivel', .62, '58%', 46, -14, true]],
  cyberpunk: [['carro-ciano', .3, '46%', 13, -2, true], ['carro-magenta', .22, '66%', 19, -11, true, true]],
  modern: [['carro-taxi', .36, '7.5%', 15, -3], ['carro-azul', .36, '7.5%', 21, -15, false, true]]
};

// Monta as luzes e as peças móveis do estilo escolhido.
function dressHorizon(horizon) {
  const style = document.documentElement.dataset.style;
  const { walls, sails, gears, smoke } = scenery[style + '-' + horizon.dataset.strip];
  horizon.querySelectorAll('.lit, .life, .ride').forEach(piece => piece.remove());
  const rim = horizon.querySelector('.rim');
  const place = (tag, name, vars) => {
    const piece = document.createElement(tag);
    piece.className = name;
    for (const key in vars) piece.style.setProperty('--' + key, vars[key]);
    return piece;
  };
  const percent = n => n * 100 + '%';
  const mirrored = style !== 'cyberpunk' && horizon.matches('.to-c, .to-d');
  const edges = [-.01, ...walls, 1.01];
  for (let i = 0; i < edges.length - 1; i++) {
    const turn = (mirrored ? edges.length - 2 - i : i) / (edges.length - 2);
    const light = place('i', 'lit', { from: percent(edges[i]), to: percent(edges[i + 1]) });
    light.dataset.at = .4 + turn * .5;
    rim.before(light);
  }
  const wide = innerWidth > 2100;
  horizon.dataset.wide = wide;
  for (const k of wide ? [-1, 0, 1] : [0]) {
    const life = place('div', 'life', { k });
    for (const [x, y, r] of sails) life.append(place('b', 'sail', { x: percent(x), y: percent(y), s: r * 2.12, t: '16s' }));
    for (const [x, y, r, way] of gears) {
      const gear = place('b', 'gear', { x: percent(x), y: percent(y), s: r * 2.3, t: r * 260 + 's' });
      if (way < 0) gear.style.animationDirection = 'reverse';
      life.append(gear);
    }
    const chimneys = smoke.filter(([, , kind]) => kind !== 'steam').slice(0, 6);
    const vents = smoke.filter(([, , kind]) => kind === 'steam').slice(0, 4);
    [...chimneys, ...vents].forEach(([x, y, kind], i) => {
      for (let n = 0; n < 3; n++) {
        const t = kind === 'steam' ? 3.6 : 6.6;
        life.append(place('u', kind, { x: percent(x), y: percent(y), t: t + 's', d: -(n * t / 3 + i * .9) + 's' }));
      }
    });
    rim.before(life);
  }
  for (const [file, s, b, t, d, air, back] of rides[style] || []) {
    const ride = place('div', air ? 'ride air' : 'ride', { s, b, t: t + 's', d: d + 's' });
    ride.toggleAttribute('data-back', !!back);
    ride.innerHTML = '<img src="assets/cenario/' + file + '.webp" alt="" loading="lazy">';
    // O dirigível passa atrás das casas; os carros, na frente.
    if (file === 'dirigivel') horizon.querySelector('.near').before(ride);
    else rim.before(ride);
  }
  lightWindows(horizon);
}
function lightWindows(horizon) {
  const progress = reducedMotion.matches ? 1 : Number(horizon.style.getPropertyValue('--p') || 0);
  horizon.querySelectorAll('.lit').forEach(light => light.toggleAttribute('data-on', progress >= light.dataset.at));
}
const allHorizons = document.querySelectorAll('.horizon');
const dressHorizons = () => allHorizons.forEach(dressHorizon);

// Um só quadro de rolagem move todos os horizontes visíveis.
const horizons = new Set();
let horizonFrame = 0;
function moveHorizons() {
  horizonFrame = 0;
  for (const horizon of horizons) {
    const { top, height } = horizon.getBoundingClientRect();
    const progress = (innerHeight - top - height * .25) / (innerHeight * .55);
    horizon.style.setProperty('--p', Math.max(0, Math.min(1, progress)).toFixed(3));
    horizon.style.setProperty('--q', ((innerHeight - top) / (innerHeight + height)).toFixed(3));
    lightWindows(horizon);
  }
}
function scheduleHorizons() {
  if (horizons.size && !horizonFrame) horizonFrame = requestAnimationFrame(moveHorizons);
}
// As imagens só são baixadas quando o horizonte está perto.
const nearby = new IntersectionObserver(entries => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    target.dataset.near = '';
    nearby.unobserve(target);
  }
}, { rootMargin: '900px 0px' });
allHorizons.forEach(horizon => {
  dressHorizon(horizon);
  nearby.observe(horizon);
  whenVisible(horizon, visible => {
    if (visible && !reducedMotion.matches) horizons.add(horizon);
    else horizons.delete(horizon);
    horizon.toggleAttribute('data-visible', visible && !reducedMotion.matches);
    if (reducedMotion.matches) {
      horizon.style.removeProperty('--p');
      horizon.style.removeProperty('--q');
    }
    // Fora da tela já espera na posição certa: escondido abaixo, montado acima.
    else if (!visible) horizon.style.setProperty('--p', horizon.getBoundingClientRect().top > 0 ? 0 : 1);
    lightWindows(horizon);
    scheduleHorizons();
  });
});
window.addEventListener('scroll', scheduleHorizons, { passive: true });
window.addEventListener('resize', () => {
  if (String(innerWidth > 2100) !== allHorizons[0].dataset.wide) dressHorizons();
  scheduleHorizons();
});

// O cabeçalho acompanha a página e marca a seção que está na tela.
const links = [...document.querySelectorAll('#nav a[href^="#"]')];
const spots = links.map(link => find(link.getAttribute('href')));
function markSection() {
  find('.bar').toggleAttribute('data-stuck', scrollY > 8);
  const line = innerHeight * .4;
  const past = find('#perguntas').getBoundingClientRect().top < line;
  const current = past ? -1 : spots.findLastIndex(spot => spot.getBoundingClientRect().top < line);
  links.forEach((link, i) => i === current ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current'));
}
window.addEventListener('scroll', markSection, { passive: true });
markSection();

const hole = document.createElement('canvas');
hole.width = hole.height = 128;
const mask = hole.getContext('2d');
const gradient = mask.createRadialGradient(64, 64, 0, 64, 64, 64);
gradient.addColorStop(0, '#000');
gradient.addColorStop(.48, '#000e');
gradient.addColorStop(1, '#0000');
mask.fillStyle = gradient;
mask.fillRect(0, 0, 128, 128);

// A névoa do topo cobre só as bordas e se afasta do mouse ou do dedo.
function animateFog(canvas) {
  const ctx = canvas.getContext('2d');
  const clouds = [];
  const paths = [];
  let time = 0;
  let previous = 0;
  let nextFrame = 0;
  let request = 0;
  let visible = false;
  let lastPoint;
  const gust = .45;

  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 9; col++) {
      const phase = Math.random() * Math.PI * 2;
      clouds.push({
        texture: textures[clouds.length % textures.length],
        x: col * 60 + Math.sin(phase) * 16,
        y: row * 60 + Math.cos(phase) * 15,
        phase,
        speed: .48 + Math.random() * .42,
        size: 1.03 + Math.random() * .45,
        dx: 0, dy: 0, vx: 0, vy: 0
      });
    }
  }

  function draw(dt) {
    const still = reducedMotion.matches;
    const age = time - gust;
    const openingFade = still ? .5 : Math.max(.5, 1 - Math.max(0, age) * .12);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const cloud of clouds) {
      const wave = cloud.phase + time * cloud.speed;
      const x = cloud.x + 27 * Math.sin(wave) + 11 * Math.cos(wave * .6);
      const y = cloud.y + 21 * Math.cos(wave) + 9 * Math.sin(wave * 1.5);
      // A rajada atravessa a tela da esquerda para a direita.
      const front = age - cloud.x / 650;
      const force = front > 0 && front < .65 ? 3100 * Math.sin(front * Math.PI / .65) : 0;
      cloud.vx += (force - cloud.vx * 2.1 - cloud.dx * .85) * dt;
      cloud.vy += (force * .23 * Math.sin(wave) - cloud.vy * 2.1 - cloud.dy * .85) * dt;
      cloud.dx += cloud.vx * dt;
      cloud.dy += cloud.vy * dt;
      const px = x + cloud.dx;
      const py = y + cloud.dy;
      const edge = Math.min(1, Math.hypot((x - 240) / 210, (y - 150) / 125));
      const opacity = Math.max(0, edge - .5) * 1.1 * openingFade;
      const stretch = Math.min(1.5, Math.abs(cloud.vx) / 420);
      ctx.setTransform(1, 0, 0, 1, px, py);
      ctx.rotate(.36 * Math.sin(wave) + .15 * Math.cos(wave * 1.5));
      ctx.scale(cloud.size + stretch, cloud.size / (1 + stretch * .62));
      ctx.globalAlpha = opacity;
      ctx.drawImage(cloud.texture, -80, -60);
      // Os fiapos ficam para trás quando a nuvem ganha velocidade.
      if (stretch > .12) {
        ctx.globalAlpha = opacity * .65 * stretch;
        ctx.drawImage(cloud.texture, -144, -24, 135, 38);
      }
    }
    ctx.resetTransform();
    ctx.globalCompositeOperation = 'destination-out';
    for (const point of paths) {
      ctx.globalAlpha = still ? 1 : Math.min(1, (5 - time + point.time) / 3);
      ctx.drawImage(hole, point.x - 72, point.y - 72, 144, 144);
    }
    while (paths.length && time - paths[0].time >= 5) paths.shift();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function tick(now) {
    if (now >= nextFrame - .5) {
      const dt = previous ? Math.min(.04, (now - previous) / 1000) : 0;
      previous = now;
      nextFrame = Math.max(nextFrame, now - 1000 / 60) + 1000 / 60;
      time += dt;
      draw(dt);
    }
    request = requestAnimationFrame(tick);
  }

  function refresh(shown) {
    visible = shown;
    cancelAnimationFrame(request);
    previous = 0;
    nextFrame = 0;
    if (!visible) return;
    if (reducedMotion.matches) {
      for (const cloud of clouds) cloud.dx = cloud.dy = cloud.vx = cloud.vy = 0;
      draw(0);
    } else {
      request = requestAnimationFrame(tick);
    }
  }

  function brush(event) {
    if (event.pointerType !== 'mouse' && !event.buttons) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(canvas.width, (event.clientX - rect.left) * canvas.width / rect.width));
    const y = Math.max(0, Math.min(canvas.height, (event.clientY - rect.top) * canvas.height / rect.height));
    const dx = lastPoint ? x - lastPoint.x : 0;
    const dy = lastPoint ? y - lastPoint.y : 0;
    const distance = Math.hypot(dx, dy);
    if (lastPoint && distance < 10) return;
    const steps = Math.max(1, Math.ceil(distance / 24));
    for (let i = 0; i < steps; i++) {
      paths.push({ x: x - dx * i / steps, y: y - dy * i / steps, time });
    }
    lastPoint = { x, y };
    if (reducedMotion.matches) {
      if (paths.length > 100) paths.splice(0, paths.length - 100);
      draw(0);
      return;
    }
    for (const cloud of clouds) {
      const rx = cloud.x + cloud.dx - x;
      const ry = cloud.y + cloud.dy - y;
      const influence = Math.max(0, 1 - Math.hypot(rx, ry) / 115);
      cloud.vx += influence * (rx * 2 + dx * 2.5);
      cloud.vy += influence * (ry * 2 + dy * 2.5);
    }
  }

  canvas.addEventListener('pointerdown', event => {
    canvas.setPointerCapture(event.pointerId);
    brush(event);
  });
  canvas.addEventListener('pointermove', brush);
  for (const event of ['pointerleave', 'pointerup', 'pointercancel']) {
    canvas.addEventListener(event, () => { lastPoint = null; });
  }
  whenVisible(canvas, refresh);

}

animateFog(find('#mist'));

// O vídeo do topo: o Mestre clica no PC e a TV responde. Só entra no estilo medieval, onde foi gravado.
const tour = find('#tour');
const tourPause = find('#tour-pause');
const tourSteps = [[0, 'O mapa vira maquete'], [6.9, 'A névoa revela a sala'], [10.2, 'O chefe entra em cena']];
let tourVisible = false;
let tourStopped = false;
function refreshTour() {
  const allowed = !reducedMotion.matches && !navigator.connection?.saveData && document.documentElement.dataset.style === 'medieval';
  tourPause.hidden = !allowed || !tour.hasAttribute('src');
  if (!allowed) {
    tour.pause();
    tour.removeAttribute('data-playing');
  } else if (!tourVisible || tourStopped || document.readyState !== 'complete') {
    tour.pause();
  } else {
    if (!tour.hasAttribute('src')) tour.src = 'assets/video/topo.mp4';
    tour.play().catch(() => {});
  }
}
tour.addEventListener('playing', () => {
  tour.setAttribute('data-playing', '');
  refreshTourButton();
});
tour.addEventListener('error', () => {
  tour.removeAttribute('data-playing');
  tourPause.hidden = true;
});
tour.addEventListener('timeupdate', () => {
  const text = tourSteps.findLast(([start]) => tour.currentTime >= start)[1];
  const step = find('#tour-step');
  if (step.textContent !== text) step.textContent = text;
});
function refreshTourButton() {
  tourPause.hidden = false;
  tourPause.setAttribute('aria-label', tourStopped ? 'Continuar vídeo' : 'Pausar vídeo');
  tourPause.querySelector('use').setAttribute('href', tourStopped ? '#play' : '#pause');
}
tourPause.addEventListener('click', () => {
  tourStopped = !tourStopped;
  refreshTourButton();
  refreshTour();
});
whenVisible(tour.parentElement, shown => {
  tourVisible = shown;
  refreshTour();
});
// O vídeo espera a página terminar de abrir para não atrasar a primeira imagem.
window.addEventListener('load', refreshTour);
reducedMotion.addEventListener('change', refreshTour);

// A foto fica por baixo até o navegador confirmar a reprodução.
function screenVideo(frame) {
  const video = frame.querySelector('video');
  let visible = false;
  let selected;

  function stop() {
    video.removeAttribute('data-playing');
    video.pause();
    if (video.hasAttribute('src')) {
      video.removeAttribute('src');
      video.load();
    }
  }

  function refresh() {
    if (reducedMotion.matches || navigator.connection?.saveData) {
      stop();
    } else if (!visible) {
      video.pause();
    } else if (selected?.ready && !selected.failed && video.paused) {
      const clip = selected;
      if (!video.hasAttribute('src')) video.src = clip.src;
      const playback = video.play();
      clip.playback = playback;
      playback.catch(() => {
        if (selected !== clip || clip.playback !== playback || !visible || !video.hasAttribute('src')) return;
        clip.failed = true;
        stop();
      });
    }
  }

  video.addEventListener('playing', () => {
    if (visible && video.hasAttribute('src') && !video.paused) video.setAttribute('data-playing', '');
  });
  video.addEventListener('error', () => {
    if (video.error && selected) {
      selected.failed = true;
      stop();
    }
  });
  whenVisible(frame, shown => {
    visible = shown;
    refresh();
  });
  navigator.connection?.addEventListener?.('change', refresh);

  return (src, photo) => {
    stop();
    selected = src ? { src } : null;
    if (!selected) return;
    const clip = selected;
    photo.then(ready => {
      if (selected !== clip || !ready) return;
      clip.ready = true;
      refresh();
    });
  };
}

const sceneButtons = [...document.querySelectorAll('[data-scene]')];
const sceneScreens = find('.screens');
const pcScreen = find('.pc img');
const tvScreen = find('.tv img');
const rain = { pc: screenVideo(pcScreen.parentElement), tv: screenVideo(tvScreen.parentElement) };
const sceneFile = (scene, screen) => 'assets/duas-' + scene + '-' + screen + '.webp';
const loadedPairs = new Set();
let sceneTimers = [];

function preloadPair(scene) {
  if (loadedPairs.has(scene)) return;
  loadedPairs.add(scene);
  for (const screen of ['pc', 'tv']) {
    const image = new Image();
    image.src = sceneFile(scene, screen);
  }
  if (scene === 'coberta') preloadPair('revelada');
}

function preloadNext() {
  const active = sceneButtons.findIndex(button => button.getAttribute('aria-pressed') === 'true');
  preloadPair(sceneButtons[(active + 1) % sceneButtons.length].dataset.scene);
}
whenVisible(find('#mesa'), visible => { if (visible) preloadNext(); });

function playScene(button) {
  rain.pc();
  rain.tv();
  sceneTimers.forEach(clearTimeout);
  sceneTimers = [];
  sceneScreens.classList.remove('pulse');
  selectButton(button);
  find('#mesa .note').textContent = button.dataset.note;
  const scene = button.dataset.scene;
  preloadPair(scene);
  preloadNext();

  function change(image, screen, name) {
    const title = name === 'revelada' ? 'Cripta revelada' : button.textContent;
    const alt = title + ' · ' + image.parentElement.dataset.preview;
    const photo = swapImage(image, sceneFile(name, screen), alt, screen === 'pc' ? 0 : name === 'revelada' ? 1100 : 450);
    if (name === 'tempestade') rain[screen]('assets/video/chuva-' + screen + '.mp4', photo);
  }

  if (reducedMotion.matches) {
    const finalScene = scene === 'coberta' ? 'revelada' : scene;
    change(pcScreen, 'pc', finalScene);
    change(tvScreen, 'tv', finalScene);
    return;
  }
  sceneTimers.push(setTimeout(() => {
    change(pcScreen, 'pc', scene);
    sceneScreens.classList.add('pulse');
  }, 120));
  sceneTimers.push(setTimeout(() => change(tvScreen, 'tv', scene), 420));
  if (scene === 'coberta') {
    sceneTimers.push(setTimeout(() => {
      change(pcScreen, 'pc', 'revelada');
      change(tvScreen, 'tv', 'revelada');
    }, 1320));
  }
}

sceneButtons.forEach(button => button.addEventListener('click', () => playScene(button)));
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) playScene(find('[data-scene][aria-pressed=true]'));
});

// Troca a imagem por cima da anterior, sem piscar.
const swaps = new WeakMap();
function swapImage(image, src, alt, duration = 700) {
  const frame = image.parentElement;
  const old = image.currentSrc;
  const previous = swaps.get(image);
  previous?.animation?.cancel();
  frame.style.background = '';
  const swap = {};
  swaps.set(image, swap);
  image.src = src;
  image.alt = alt;
  return image.decode().then(() => {
    if (swaps.get(image) !== swap) return false;
    if (reducedMotion.matches || !old || !duration || old === image.src) return true;
    frame.style.background = 'url("' + old + '") center / cover';
    swap.animation = image.animate([{ opacity: 0 }, { opacity: 1 }], { duration, easing: 'ease' });
    swap.animation.onfinish = () => { frame.style.background = ''; };
    return swap.animation.finished.then(() => swaps.get(image) === swap);
  }).catch(() => false);
}

const sky = find('.sky img');
const weatherVideo = screenVideo(sky.parentElement);
const skyNames = { sol: 'em dia de sol', tempestade: 'numa noite de tempestade', neve: 'coberta de neve',
  neblina: 'na neblina do amanhecer', folhas: 'com folhas ao vento no fim da tarde', vagalumes: 'à noite, com vaga-lumes' };

function showWeather() {
  const weather = find('[data-weather][aria-pressed=true]').dataset.weather;
  const style = document.documentElement.dataset.style;
  const photo = swapImage(sky, 'assets/' + style + '-clima-' + weather + '.webp', 'A mesma rua ' + skyNames[weather]);
  weatherVideo(weather === 'sol' ? null : 'assets/video/' + style + '-' + weather + '.mp4', photo);
}

showWeather();
document.querySelectorAll('[data-weather]').forEach(button => {
  button.addEventListener('click', () => {
    selectButton(button);
    showWeather();
  });
});

const layout = find('.layouts .capture');
document.querySelectorAll('[data-layout]').forEach(button => {
  button.addEventListener('click', () => {
    selectButton(button);
    const name = button.textContent;
    layout.dataset.preview = name;
    swapImage(layout.querySelector('img'), 'assets/' + button.dataset.layout + '.webp', 'Disposição ' + name);
  });
});

document.querySelectorAll('[data-paper]').forEach(button => {
  const paper = button.closest('.papers').querySelector('.capture');
  button.addEventListener('click', () => {
    selectButton(button);
    paper.dataset.preview = button.textContent;
    swapImage(paper.querySelector('img'), button.dataset.paper, button.dataset.alt);
  });
});

// Cards das últimas versões: o dedo rola, as setas e os pontos levam ao card.
const deck = find('.deck');
const deckCards = [...deck.children];
const deckDots = document.querySelectorAll('.highlights .dots button');
const deckArrows = document.querySelectorAll('[data-news]');
let deckIndex = 0;
function markCard() {
  const step = deckCards.length > 1 ? deckCards[1].offsetLeft - deckCards[0].offsetLeft : 1;
  deckIndex = Math.max(0, Math.min(deckCards.length - 1, Math.round(deck.scrollLeft / step)));
  deckCards.forEach((item, i) => { item.inert = i !== deckIndex; });
  if (deckDots[deckIndex]) selectButton(deckDots[deckIndex]);
}
function goToCard(index) {
  deck.scrollTo({
    left: deckCards[index].offsetLeft - deckCards[0].offsetLeft,
    behavior: reducedMotion.matches ? 'instant' : 'smooth'
  });
}
deckDots.forEach((dot, i) => dot.addEventListener('click', () => goToCard(i)));
deckArrows.forEach(arrow => arrow.addEventListener('click', () => goToCard((deckIndex + Number(arrow.dataset.news) + deckCards.length) % deckCards.length)));
deck.addEventListener('scroll', markCard, { passive: true });
addEventListener('resize', markCard);
markCard();

// Título, recorte da galeria, captura inteira, texto alternativo e frase.
const table = find('.round-table');
const seats = table.querySelectorAll('.seats button');
const feature = find('#feature');
const tableTv = find('.table-tv .capture');
const tableImage = tableTv.querySelector('img');
const tableVideo = screenVideo(tableTv);
const phrases = [
  feature.querySelector('p').textContent,
  'Sorteie a cidade, abra a porta da taverna e desça à masmorra. Tudo já vem mobiliado.',
  'A névoa se abre, o vilão entra em cena e a cortina sobe. Os segredos ficam com o Mestre.',
  'Levante da cadeira: mude o clima, a câmera e a cena da TV com um toque.',
  'Revele pistas aos poucos e ligue as descobertas do grupo com fios.',
  'Gere continentes e reinos, trace a rota e mostre a viagem na TV.'
];
// Imagens de cada lugar: arquivo, legenda, texto alternativo e, se houver, o vídeo e quanto ele dura (ms).
const styleNames = { medieval: 'Medieval', steampunk: 'Steampunk', cyberpunk: 'Cyberpunk', modern: 'Moderno' };
const others = style => Object.keys(styleNames).filter(name => name !== style);
const seatSlides = [
  style => [
    ['tv-grande-voo', 'O mapa ganha vida', 'Mapa plano de uma vila virando maquete em 3D, até a altura da rua', 'as-voo', 8400],
    [style + '-alto', 'Vista do alto', 'Vista do alto em 3D'],
    [style + '-rua', 'Na altura da rua', 'Rua em 3D ao entardecer'],
    [style + '-neve', style === 'cyberpunk' ? 'Chuva' : 'Neve', 'O mesmo lugar em 3D com outro clima'],
    [style + '-clima-vagalumes', 'Noite com vaga-lumes', 'Rua em 3D à noite, com vaga-lumes', style + '-vagalumes', 7000]
  ],
  style => [
    ['car/' + style + '-cidade', 'Cidade', 'Mapa de uma cidade grande em 2D'],
    style !== 'steampunk' && ['car/' + style + '-cidade-3d', 'Cidade em 3D', 'A cidade sorteada vista em 3D'],
    [style + '-interior-g', 'Interior', 'Interior mobiliado visto do alto em 3D'],
    style !== 'modern' && ['car/' + style + '-por-dentro', 'Por dentro', 'Interior em 3D na altura dos olhos'],
    ['car/masmorra-crypt', 'Cripta', 'Cripta em 3D iluminada por tochas'],
    ['car/masmorra-cave', 'Caverna', 'Caverna em 3D com cristais e fogueiras'],
    ['car/masmorra-sewer', 'Esgoto', 'Esgoto em 3D com canais de água']
  ].filter(Boolean),
  () => [
    ['tv-grande-sala', 'A névoa se abre', 'Sala de uma cripta aparecendo na TV quando a névoa se abre', 'as-sala', 5600],
    ['tv-grande-chefe', 'O vilão chega', 'Entrada do Espectro do sino na TV, com o nome em letras grandes', 'as-chefe', 9000],
    ['car/tv-abertura', 'Abertura', 'Abertura da sessão na TV, com retrato e texto do narrador'],
    ['car/tv-cortina', 'Cortina', 'Cortina vermelha abrindo sobre o mapa na TV'],
    ['car/tv-enigma', 'Enigma', 'Enigma de runas acesas na TV'],
    ['car/tv-grupo', 'Teste do grupo', 'Resultado de um teste do grupo na TV, com os retratos dos heróis'],
    ['car/tv-loja', 'Loja', 'Cardápio da taverna na TV, com preços e itens esgotados']
  ],
  () => [
    ['tv-grande-celular', 'Clima no toque', 'Celular do Mestre mudando a TV para chuva, noite e neve', 'as-celular', 10400],
    ['car/celular-mapa', 'O mapa na mão', 'O mapa da TV aberto também no celular do Mestre'],
    ['car/celular-camera', 'Câmera da TV', 'Celular do Mestre aproximando a câmera da TV'],
    ['car/celular-relogio', 'Relógio de ameaça', 'Relógio de ameaça criado no celular e mostrado na TV']
  ],
  style => [
    ['tv-grande-pistas', 'Os fios se ligam', 'Pistas aparecendo no quadro, ligadas por fios', 'as-pistas', 9000],
    ...[style, ...others(style)].map(name => ['car/pistas-' + name, 'Quadro ' + styleNames[name].toLowerCase(), 'Quadro de investigação no visual ' + styleNames[name].toLowerCase()])
  ],
  style => [
    ['car/mundo-rotas', 'Rotas dia a dia', 'Mapa-múndi com duas rotas marcadas dia a dia, em azul e vermelho'],
    ['tv-grande-mundo', 'Três dias de viagem', 'Mapa-múndi com a rota de uma viagem de três dias', 'as-mundo', 9000],
    ['car/foco-' + style, 'De perto', 'Mapa-múndi aproximado em uma cidade'],
    ...[style, ...others(style)].map(name => ['car/mundo-' + name, 'Mundo ' + styleNames[name].toLowerCase(), 'Mapa-múndi no visual ' + styleNames[name].toLowerCase()])
  ]
];
let activeSeat = 0;
let slides = [];
let slide = 0;
// Até a pessoa escolher, a TV percorre a mesa inteira; depois fica no lugar escolhido.
let touring = true;
const slideTitle = find('.slide-title');
const slideDots = find('.table-tv .dots');
const scheduleSlides = autoAdvance(find('.table-tv'), () => slides[slide]?.[4] ?? 5200, () => {
  if (touring && slide === slides.length - 1) showSeat(activeSeat + 1, false);
  else showSlide(slide + 1);
});

function showSlide(index) {
  slide = (index + slides.length) % slides.length;
  const [file, title, alt, clip] = slides[slide];
  selectButton(slideDots.children[slide]);
  slideTitle.textContent = title;
  const name = seats[activeSeat].textContent.trim() + ': ' + title;
  tableTv.dataset.preview = name;
  tableTv.setAttribute('aria-label', 'Ampliar imagem de ' + name);
  tableTv.toggleAttribute('data-photo', !clip);
  tableVideo(clip ? 'assets/video/' + clip + '.mp4' : null, swapImage(tableImage, 'assets/' + file + '.webp', alt, 700));
  if (tableTv.closest('[data-paused]')) return;
  new Image().src = 'assets/' + slides[(slide + 1) % slides.length][0] + '.webp';
}

function showSeat(index, chosen = true) {
  if (chosen) touring = false;
  activeSeat = (index + seats.length) % seats.length;
  const button = seats[activeSeat];
  const style = document.documentElement.dataset.style;
  table.querySelector('.tabletop').src = 'assets/cenario/' + style + '-mesa.webp';
  selectButton(button);
  // Só a escolha da pessoa é lida em voz alta; o passeio automático não interrompe.
  feature.setAttribute('aria-live', chosen ? 'polite' : 'off');
  feature.querySelector('b').textContent = activeSeat + 1;
  feature.querySelector('h3').textContent = button.textContent.trim();
  feature.querySelector('p').textContent = phrases[activeSeat];
  slides = seatSlides[activeSeat](style);
  slideDots.replaceChildren(...slides.map(([, title], i) => {
    const dot = document.createElement('button');
    dot.setAttribute('aria-label', title);
    dot.setAttribute('aria-pressed', 'false');
    dot.addEventListener('click', () => {
      touring = false;
      showSlide(i);
      scheduleSlides();
    });
    return dot;
  }));
  showSlide(0);
  scheduleSlides();
}

// No toque, arrastar a TV troca a imagem; um toque simples continua ampliando.
let swipe;
let swipedAt = -1000;
tableTv.addEventListener('pointerdown', event => { swipe = event.pointerType === 'mouse' ? undefined : event.clientX; });
tableTv.addEventListener('pointerup', event => {
  const dx = event.clientX - swipe;
  swipe = undefined;
  if (!(Math.abs(dx) > 35)) return;
  touring = false;
  showSlide(slide + (dx < 0 ? 1 : -1));
  scheduleSlides();
  swipedAt = event.timeStamp;
});
tableTv.addEventListener('click', event => {
  if (event.timeStamp - swipedAt < 400) event.stopPropagation();
});

seats.forEach((button, index) => {
  button.addEventListener('click', () => showSeat(index));
  button.addEventListener('keydown', event => {
    const directions = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    if (!(event.key in directions)) return;
    event.preventDefault();
    showSeat(index + directions[event.key]);
    seats[activeSeat].focus();
  });
});

feature.querySelectorAll('[data-turn]').forEach(button => {
  button.addEventListener('click', () => showSeat(activeSeat + Number(button.dataset.turn)));
});

showSeat(0, false);

const dialog = find('dialog');
const enlarged = find('#enlarged');
const previewVideo = screenVideo(enlarged.parentElement);
dialog.addEventListener('close', () => previewVideo());
document.addEventListener('click', event => {
  const button = event.target.closest('[data-preview]');
  if (!button) return;
  const image = button.querySelector('img');
  enlarged.src = button.dataset.full || image.src;
  enlarged.alt = image.alt;
  find('#caption').textContent = button.dataset.preview;
  dialog.showModal();
  const video = button.querySelector('video[data-playing]');
  if (video) previewVideo(video.src, enlarged.decode().then(() => true, () => false));
});
find('#close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
