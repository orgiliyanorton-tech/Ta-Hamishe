(() => {
  const scene = document.getElementById('lights');
  const canvas = document.getElementById('memorial-particles');
  const count = names.length;
  const format = value => value.toLocaleString('fa-IR');
  const countText = format(count);
  document.getElementById('memorial-count').textContent = countText;
  if (!count) return;

  const context = canvas.getContext('2d');
  const mask = document.createElement('canvas');
  const ink = mask.getContext('2d', { willReadFrequently: true });
  if (!context || !ink || !window.Path2D) return;

  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const frame = scene.querySelector('.memorial-frame');
  const steps = scene.querySelector('.memorial-steps');
  const buttons = [...steps.querySelectorAll('button')];
  const hint = scene.querySelector('.memorial-heading p');
  const caption = document.getElementById('memorial-caption');
  const nameplate = document.getElementById('memorial-name');
  const flame = new Path2D('M120 16C134 85 204 101 210 174C219 236 182 278 121 280C62 281 32 240 37 201C40 165 66 147 76 120C85 149 63 161 73 190C87 183 125 154 120 16Z');
  const inner = new Path2D('M120 139C132 182 159 185 160 221C162 246 147 265 123 268C98 270 83 252 85 234C88 215 109 200 120 139Z');
  const clamp = value => Math.min(1, Math.max(0, value));
  const ease = value => {
    const unit = clamp(value);
    return unit * unit * (3 - 2 * unit);
  };
  const captions = [
    'هر نقطه، یاد یک جاویدنام از دفتر است.',
    'نورهای جدا از هم، یک شعله می‌شوند.',
    `${countText} نام در این دفتر ثبت شده است.`
  ];
  const stops = [0, .5, .94];
  let discreteStage = 0, activeStage = -1, pendingFrame = 0, tapTimer;
  let width = 0, height = 0, selected = -1;
  const numeralFont = '550 174px Vazirmatn, sans-serif';
  const numeralInk = document.createElement('canvas');
  const numeralBrush = numeralInk.getContext('2d');
  let numeralRatio = .52;

  let seed = 9136;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const lights = names.map(([name]) => ({
    name, across: random(), down: random(),
    sample: random(), shade: random(), delay: random(),
    bend: random() * 2 - 1, x: 0, y: 0
  }));

  function rasterize(maskWidth, maskHeight, paint) {
    mask.width = maskWidth;
    mask.height = maskHeight;
    paint();
    const data = ink.getImageData(0, 0, maskWidth, maskHeight).data;
    const pixels = [];
    for (let y = 0; y < maskHeight; y += 2) {
      for (let x = 0; x < maskWidth; x += 2) {
        if (data[(y * maskWidth + x) * 4 + 3] > 128) pixels.push([x / maskWidth, y / maskHeight]);
      }
    }
    return pixels;
  }

  const outerPixels = rasterize(240, 300, () => ink.fill(flame));
  const innerPixels = rasterize(240, 300, () => ink.fill(inner));

  function buildNumerals() {
    const glyphs = Array.from(countText);
    const tracking = 13;
    ink.font = numeralFont;
    const measures = glyphs.map(glyph => ink.measureText(glyph));
    const ascent = Math.ceil(Math.max(...measures.map(metric => metric.actualBoundingBoxAscent || 125)));
    const descent = Math.ceil(Math.max(...measures.map(metric => metric.actualBoundingBoxDescent || 0)));
    const maskWidth = Math.ceil(measures.reduce((sum, metric) => sum + metric.width, 0) + tracking * (glyphs.length - 1)) + 24;
    const maskHeight = ascent + descent + 24;
    numeralRatio = maskHeight / maskWidth;
    const numeralMask = rasterize(maskWidth, maskHeight, () => {
      ink.font = numeralFont;
      ink.direction = 'ltr';
      ink.textAlign = 'left';
      ink.textBaseline = 'alphabetic';
      let cursor = 12;
      glyphs.forEach((glyph, index) => {
        ink.fillText(glyph, cursor, 12 + ascent);
        cursor += measures[index].width + tracking;
      });
    });
    numeralInk.width = maskWidth;
    numeralInk.height = maskHeight;
    const wash = numeralBrush.createLinearGradient(0, 0, 0, maskHeight);
    wash.addColorStop(0, '#fff4da');
    wash.addColorStop(1, '#d99c71');
    numeralBrush.drawImage(mask, 0, 0);
    numeralBrush.globalCompositeOperation = 'source-in';
    numeralBrush.fillStyle = wash;
    numeralBrush.fillRect(0, 0, maskWidth, maskHeight);
    for (const [index, light] of lights.entries()) {
      const hot = index % 6 === 0;
      const pixels = hot ? innerPixels : outerPixels;
      const flameIndex = Math.floor(light.sample * pixels.length);
      const numberIndex = Math.floor(((index / count + light.shade * .09) % 1) * numeralMask.length);
      light.flame = pixels[flameIndex];
      light.number = numeralMask[numberIndex];
    }
    queue();
  }

  const colors = ['#8faaca', '#ebb677', '#ffe2a6', '#ff9b64', '#fff6dd'];
  const sprites = colors.map(color => {
    const stamp = document.createElement('canvas');
    stamp.width = stamp.height = 32;
    const brush = stamp.getContext('2d');
    const light = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
    light.addColorStop(0, color);
    light.addColorStop(.24, color + 'e0');
    light.addColorStop(.5, color + '30');
    light.addColorStop(1, color + '00');
    brush.fillStyle = light;
    brush.fillRect(0, 0, 32, 32);
    return stamp;
  });

  function setStage(stage) {
    if (activeStage === stage) return;
    activeStage = stage;
    caption.textContent = captions[stage];
    buttons.forEach((button, index) => button.setAttribute('aria-pressed', stage === index));
  }

  // فاصلهٔ قاب چسبان از بالای صفحه
  const dock = () => parseFloat(getComputedStyle(frame).top) || 0;

  let dirty = true, lastDraw = 0;

  function sync(now) {
    pendingFrame = 0;
    // در حالت سکون حدود ۳۰ فریم کافی است؛ هنگام اسکرول هر فریم رسم می‌شود
    if (!dirty && now - lastDraw < 30) {
      pendingFrame = requestAnimationFrame(sync);
      return;
    }
    dirty = false;
    lastDraw = now;
    const still = preference.matches;
    const time = still ? 0 : now / 1000;
    const bounds = scene.getBoundingClientRect();
    if (bounds.bottom < 0 || bounds.top > innerHeight) return;
    const display = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(devicePixelRatio || 1, 1.75);
    width = display.width;
    height = display.height;
    if (!width || !height) return;
    const displayWidth = Math.round(width * pixelRatio);
    const displayHeight = Math.round(height * pixelRatio);
    if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
      canvas.width = displayWidth;
      canvas.height = displayHeight;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    }
    const travel = Math.max(1, bounds.height - frame.offsetHeight);
    const progress = preference.matches ? stops[discreteStage] : clamp((dock() - bounds.top) / travel);
    const toFlame = ease((progress - .07) / .37);
    const toNumber = ease((progress - .55) / .36);
    frame.style.setProperty('--ember', (toFlame * (1 - toNumber * .65)).toFixed(3));
    setStage(progress < .27 ? 0 : progress < .72 ? 1 : 2);

    const flameHeight = Math.min(height * 1.03, width * 1.12);
    const flameWidth = flameHeight * .8;
    const numeralWidth = Math.min(width * .9, height * .8 / numeralRatio, 850);
    const numeralHeight = numeralWidth * numeralRatio;
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = 'lighter';
    if (toNumber > .74) {
      context.globalAlpha = ease((toNumber - .74) / .26) * .46;
      context.drawImage(numeralInk, (width - numeralWidth) * .5, (height - numeralHeight) * .5, numeralWidth, numeralHeight);
    }

    for (const [index, light] of lights.entries()) {
      const gather = ease(toFlame * 1.31 - light.delay * .31);
      const form = ease(toNumber * 1.29 - (1 - light.delay) * .29);
      const startX = (.035 + light.across * .93) * width;
      const startY = (.04 + light.down * .92) * height;
      const flameX = width * .5 + (light.flame[0] - .5) * flameWidth;
      const flameY = height * .5 + (light.flame[1] - .5) * flameHeight;
      const numeralX = width * .5 + (light.number[0] - .5) * numeralWidth;
      const numeralY = height * .5 + (light.number[1] - .5) * numeralHeight;
      const rise = Math.sin(gather * Math.PI);
      const arc = Math.sin(form * Math.PI);
      light.x = startX + (flameX - startX) * gather + rise * light.bend * width * .11;
      light.y = startY + (flameY - startY) * gather - rise * height * (.05 + light.delay * .2);
      light.x += (numeralX - light.x) * form;
      light.y += (numeralY - light.y) * form + arc * light.bend * height * .32;

      if (!still) {
        const phase = light.delay * 6.283;
        const loose = 1 - gather;
        light.x += Math.sin(time * .5 + phase) * 5 * loose;
        light.y += Math.cos(time * .4 + phase * 2) * 5 * loose;
        // نوک شعله بیشتر از پایهٔ آن می‌رقصد
        const sway = (1 - light.flame[1]) ** 1.5 * gather * (1 - form);
        light.x += (Math.sin(time * 1.7 - light.flame[1] * 5) + .4 * Math.sin(time * 3.9 + phase)) * sway * flameWidth * .035;
      }

      const color = gather < .43 && light.shade < .55 ? 0 :
        form > .64 || index % 6 === 0 ? 2 :
        light.shade > .65 ? 3 : 1;
      const size = (3.8 + light.shade * 2.3 - form * 1.3) * (width < 520 ? .77 : 1);
      context.globalAlpha = (.35 + light.shade * .52) * (1 - gather * .38 - form * .09)
        * (still ? 1 : .78 + .22 * Math.sin(time * (1 + light.shade * 1.8) + light.bend * 9));
      context.drawImage(sprites[color], light.x - size / 2, light.y - size / 2, size, size);
    }
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    if (selected >= 0) drawSelection();
    if (!still && !pendingFrame) pendingFrame = requestAnimationFrame(sync);
  }

  function drawSelection() {
    const light = lights[selected];
    context.drawImage(sprites[4], light.x - 11, light.y - 11, 22, 22);
    nameplate.textContent = light.name;
    nameplate.hidden = false;
    const left = Math.max(0, Math.min(width - nameplate.offsetWidth, light.x - nameplate.offsetWidth / 2));
    const top = Math.min(height - nameplate.offsetHeight, Math.max(0, light.y - nameplate.offsetHeight - 12));
    nameplate.style.transform = `translate(${left}px,${top}px)`;
  }

  function queue() {
    dirty = true;
    if (!pendingFrame) pendingFrame = requestAnimationFrame(sync);
  }

  function clearSelection() {
    if (selected < 0) return;
    selected = -1;
    nameplate.hidden = true;
    queue();
  }

  function pointAt(event, radius) {
    const box = canvas.getBoundingClientRect();
    const targetX = event.clientX - box.left, targetY = event.clientY - box.top;
    let hit = -1, distance = radius ** 2;
    lights.forEach((light, index) => {
      const candidate = (light.x - targetX) ** 2 + (light.y - targetY) ** 2;
      if (candidate < distance) { distance = candidate; hit = index; }
    });
    if (hit < 0) clearSelection();
    else { selected = hit; queue(); }
  }

  function applyPreference() {
    scene.classList.toggle('is-static', preference.matches);
    hint.textContent = preference.matches ? 'یکی از سه صحنه را انتخاب کن.' : 'با اسکرول، روشنایی‌ها را دنبال کن.';
    queue();
  }

  buttons.forEach((button, index) => button.addEventListener('click', () => {
    clearSelection();
    if (preference.matches) {
      discreteStage = index;
      queue();
      return;
    }
    const top = scrollY + scene.getBoundingClientRect().top;
    const travel = scene.offsetHeight - frame.offsetHeight;
    const goal = top - dock() + stops[index] * travel;
    if (window.lenis) window.lenis.scrollTo(goal);
    else scrollTo({ top: goal, behavior: 'smooth' });
  }));
  canvas.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') pointAt(event, 12);
  });
  canvas.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse') clearSelection();
  });
  canvas.addEventListener('click', event => {
    pointAt(event, 22);
    clearTimeout(tapTimer);
    tapTimer = setTimeout(clearSelection, 3600);
  });
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  preference.addEventListener('change', applyPreference);
  scene.classList.add('is-ready');
  steps.hidden = false;
  buildNumerals();
  if (document.fonts) document.fonts.load(numeralFont).then(buildNumerals, () => {});
  applyPreference();
})();
