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
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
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
    }, delay);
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
const dots = find('.dots');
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
    showSeat(activeSeat);
    showWeather();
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

// A TV mostra uma captura por vez.
const scenes = {
  'mundo-rotas': 'Mapa-múndi com reinos e rotas de viagem',
  '3d-tv-dentro': 'Interior de uma taverna em 3D durante uma tempestade',
  'tv-dialogo': 'Retrato e fala de um personagem na TV',
  'tv-pistas': 'Quadro de investigação com retratos e pistas ligados por fios',
  'tv-chefe': 'Entrada de um chefe na TV, com seu símbolo e título'
};
const tv = find('#show');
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

document.querySelectorAll('[data-scene]').forEach(button => {
  button.addEventListener('click', () => {
    selectButton(button);
    const scene = button.dataset.scene;
    swapImage(tv, 'assets/' + scene + '.webp', scenes[scene]);
  });
});

// Troca a imagem por cima da anterior, sem piscar.
function swapImage(image, src, alt) {
  const frame = image.parentElement;
  const old = image.currentSrc;
  image.src = src;
  image.alt = alt;
  if (reducedMotion.matches || !old) return;
  image.decode().then(() => {
    if (!image.src.endsWith(src)) return;
    frame.style.background = 'url("' + old + '") center / cover';
    image.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease' });
  }).catch(() => {});
}

const sky = find('.sky img');
const skyNames = { sol: 'em dia de sol', tempestade: 'numa noite de tempestade', neve: 'coberta de neve',
  neblina: 'na neblina do amanhecer', folhas: 'com folhas ao vento no fim da tarde', vagalumes: 'à noite, com vaga-lumes' };

function showWeather() {
  const weather = find('[data-weather][aria-pressed=true]').dataset.weather;
  const style = document.documentElement.dataset.style;
  swapImage(sky, 'assets/' + style + '-clima-' + weather + '.webp', 'A mesma rua ' + skyNames[weather]);
}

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

// Título, recorte da galeria, captura inteira, texto alternativo e frase.
const features = [
  ['Cenas e mapas', 'g-cenas', 'nova-cena', 'Escolha de um mapa na janela Nova cena', 'Use um mapa pronto, uma imagem sua ou desenhe do zero.'],
  ['Masmorras', 'g-masmorras', 'nova-masmorra', 'Planta de uma masmorra com portas, armadilhas e tesouros', 'Gere salas, portas, armadilhas e monstros em segundos.'],
  ['Combate e iniciativa', 'g-combate', 'combate', 'Ordem dos turnos sobre o mapa, com o próximo da vez', 'A vez de cada um aparece na TV, e você avança com um clique.'],
  ['Fichas de D&D 5e', 'g-fichas', 'ficha-2024', 'Escolha da classe, espécie e antecedente nas regras de 2024', 'Regras de 2014 ou 2024, com magias, itens e ataques.'],
  ['Bestiário', 'g-bestiario', 'p-bestiario', 'Lista de criaturas com classe de armadura e pontos de vida', 'Busque criaturas e monte encontros na dificuldade certa.'],
  ['Biblioteca', 'g-biblioteca', 'p-biblioteca', 'Mesas, tesouro, poção e espada marcados como favoritos', 'Arraste móveis, tesouros e tokens para o mapa.'],
  ['Som e trilha', 'g-som', 'p-som-mixer', 'Volumes de música, ambiente e efeitos', 'Misture música, ambiente e efeitos enquanto narra.'],
  ['Histórias prontas', 'g-historias', 'historias', 'Catálogo de aventuras com filtros por estilo e nível', 'Baixe uma aventura com mapas, monstros e roteiro.']
];

const table = find('.round-table');
const seats = table.querySelectorAll('.seats button');
const feature = find('#feature');
const seatDetails = [
  ['alto', 'Vista do alto em 3D', feature.querySelector('p').textContent],
  ['mapa', 'Mapa da vila em 2D', 'Sorteie ruas, casas, rio e moradores, de uma aldeia a uma megacidade.'],
  ['interior2-alto', 'Interior mobiliado visto do alto', 'Abra a porta de uma casa e explore cada andar, já mobiliado.'],
  ['tv-chefe', scenes['tv-chefe'], 'A TV escurece, a câmera se aproxima e o nome do chefe toma a tela.'],
  ['tv-pistas', scenes['tv-pistas'], 'Revele pistas aos poucos e ligue as descobertas do grupo com fios.'],
  ['diario-mundo', 'Editor de mapa-múndi com reinos, cidades e estradas', 'Gere continentes e reinos, trace a rota e mostre a viagem na TV.']
];
let activeSeat = 0;

function showSeat(index) {
  activeSeat = (index + seats.length) % seats.length;
  const button = seats[activeSeat];
  const title = button.textContent.trim();
  const [file, alt, description] = seatDetails[activeSeat];
  const style = document.documentElement.dataset.style;
  const capture = feature.querySelector('.capture');
  const image = capture.querySelector('img');
  const name = activeSeat < 3 ? style + '-' + file : file;
  selectButton(button);
  capture.dataset.preview = title;
  capture.setAttribute('aria-label', 'Ampliar imagem de ' + title);
  image.src = 'assets/' + name + '.webp';
  image.alt = alt;
  feature.querySelector('h3').textContent = title;
  feature.querySelector('p').textContent = description;
}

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

const gallery = find('.parchment .gallery');
for (const [title, crop, full, alt, phrase] of features) {
  const button = document.createElement('button');
  button.className = 'capture';
  button.dataset.preview = title;
  button.dataset.full = 'assets/' + full + '.webp';
  button.innerHTML = '<img loading="lazy" width="720" height="480" alt=""><strong></strong><span></span>' +
    '<svg class="icon" aria-hidden="true"><use href="#expand"/></svg>';
  const image = button.querySelector('img');
  image.src = 'assets/' + crop + '.webp';
  image.alt = alt;
  button.querySelector('strong').textContent = title;
  button.querySelector('span').textContent = phrase;
  gallery.append(button);
}

const dialog = find('dialog');
const enlarged = find('#enlarged');
document.querySelectorAll('[data-preview]').forEach(button => {
  button.addEventListener('click', () => {
    const image = button.querySelector('img');
    enlarged.src = button.dataset.full || image.src;
    enlarged.alt = image.alt;
    find('#caption').textContent = button.dataset.preview;
    dialog.showModal();
  });
});
find('#close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});
