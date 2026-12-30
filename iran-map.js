(() => {
  const canvas = document.getElementById('iran-map');
  if (!canvas) return;

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fa = n => n.toLocaleString('fa-IR');
  const storageKey = 'ta-hamishe-lights-v1';

  const LON0 = 53.6, LAT0 = 32.4, SCALE = 0.42;
  const wx = lon => (lon - LON0) * SCALE;
  const wz = lat => -(lat - LAT0) * SCALE;
  const placeById = new Map();
  candlePlaces.forEach(place => place[4].forEach(id => placeById.set(id, place)));
  const countEl = document.getElementById('map-count');
  const mapActivity = document.getElementById('map-activity');
  const mapJump = document.getElementById('map-jump');
  const unmapped = document.getElementById('map-unmapped');
  const placesEl = document.getElementById('map-places');
  let drawCandles;
  function updateCandles(ids, change) {
    const groups = new Map();
    let located = 0;
    for (const id of ids) {
      const place = placeById.get(id);
      if (!place) continue;
      groups.set(place, (groups.get(place) || 0) + 1);
      located++;
    }
    countEl.textContent = fa(located);
    unmapped.textContent = ids.length > located
      ? `${fa(ids.length - located)} شمع روشن بدون مکان قابل‌تطبیق`
      : '';
    placesEl.replaceChildren(...[...groups].map(([[name, , , kind], count]) => {
      const item = document.createElement('li');
      item.textContent = `${name}${kind === 'province' ? ' (استان)' : kind === 'district' ? ' (شهرستان)' : ''} · ${fa(count)} شمع`;
      return item;
    }));
    placesEl.parentElement.hidden = !groups.size;
    const place = change && placeById.get(change.id);
    if (change) {
      mapJump.textContent = change.on && place ? `دیدن شمع ${place[0]} روی نقشه ↓` : 'دیدن نقشهٔ شمع‌ها ↓';
      mapActivity.textContent = place
        ? change.on ? `شمعی در ${place[0]} روشن شد.` : `یک شمع در ${place[0]} خاموش شد.`
        : change.on ? 'شمع روشن شد؛ مکان آن در نقشه مشخص نیست.' : '';
    }
    drawCandles(groups, change?.on ? place : undefined);
  }

  function readLit() {
    try {
      const ids = JSON.parse(localStorage.getItem(storageKey) || '[]');
      return Array.isArray(ids) ? [...new Set(ids)].filter(id => Number.isInteger(id) && id >= 0 && id < names.length) : [];
    } catch { return []; }
  }

  function connectCandles() {
    updateCandles(readLit());
    document.addEventListener('candle:change', event => updateCandles(event.detail.ids, event.detail));
    addEventListener('storage', event => {
      if (event.key === storageKey || event.key === null) updateCandles(readLit());
    });
  }

  if (!window.THREE) {
    showFallback();
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (error) {
    showFallback();
    return;
  }

  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 200);
  const tilt = new THREE.Group();
  const world = new THREE.Group();
  tilt.add(world);
  scene.add(tilt);

  scene.add(new THREE.AmbientLight(0x8fa3b8, 1.1));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
  key.position.set(4, 9, 6);
  scene.add(key);
  const cool = new THREE.DirectionalLight(0x6f9bd1, 1.1);
  cool.position.set(-6, 4, -5);
  scene.add(cool);
  // Extruded landmass
  const depth = .36;
  const shapes = iranBorders.map(([outline, ...holes]) => {
    const toPoints = ring => ring.map(([lon, lat]) => new THREE.Vector2(wx(lon), -wz(lat)));
    const land = new THREE.Shape(toPoints(outline));
    land.holes = holes.map(ring => new THREE.Path(toPoints(ring)));
    return land;
  });
  const geo = new THREE.ExtrudeGeometry(shapes, {
    depth, steps: 1, curveSegments: 1,
    bevelEnabled: false
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const offX = -(box.min.x + box.max.x) / 2;
  const offZ = -(box.min.z + box.max.z) / 2;
  geo.translate(offX, -box.min.y, offZ);
  const topY = box.max.y - box.min.y;
  const toXZ = (lon, lat) => [wx(lon) + offX, wz(lat) + offZ];

  const capMat = new THREE.MeshStandardMaterial({
    color: 0x1c2d3d, metalness: .55, roughness: .45,
    emissive: 0x0a1624, emissiveIntensity: .9
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: 0x0d1a26, metalness: .9, roughness: .3,
    emissive: 0x081320, emissiveIntensity: .7
  });
  world.add(new THREE.Mesh(geo, [capMat, sideMat]));

  const edgeMaterial = new THREE.LineBasicMaterial({ color: 0x668394, transparent: true, opacity: .68 });
  for (const ring of iranBorders.flat()) {
    const edge = ring.map(([lon, lat]) => {
      const [x, z] = toXZ(lon, lat);
      return new THREE.Vector3(x, topY + .008, z);
    });
    world.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(edge), edgeMaterial));
  }

  const labelBox = document.getElementById('map-labels');
  let labels = [];

  // Lit-candle constellation
  const CANDLE_MAX = candlePlaces.length;
  const cPos = new Float32Array(CANDLE_MAX * 3);
  const cSeed = new Float32Array(CANDLE_MAX);
  const cGeo = new THREE.BufferGeometry();
  cGeo.setAttribute('position', new THREE.BufferAttribute(cPos, 3));
  cGeo.setAttribute('aSeed', new THREE.BufferAttribute(cSeed, 1));
  cGeo.setDrawRange(0, 0);
  const candleMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: Math.min(devicePixelRatio, 1.8) } },
    vertexShader: `
      uniform float uTime;
      uniform float uPixelRatio;
      attribute float aSeed;
      varying float vPulse;
      varying float vSeed;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vPulse = .65 + .35 * sin(uTime * (1.2 + aSeed * 1.6) + aSeed * 50.0);
        gl_PointSize = (12.0 + aSeed * 19.0) * uPixelRatio * (9.0 / -mv.z) * (.85 + .15 * vPulse);
        vSeed = aSeed;
      }
    `,
    fragmentShader: `
      varying float vPulse;
      varying float vSeed;
      void main() {
        float d = length(gl_PointCoord - .5);
        float core = 1.0 - smoothstep(0.0, .18, d);
        float halo = 1.0 - smoothstep(0.0, .5, d);
        vec3 col = mix(vec3(1.0, .78, .45), vec3(1.0, .95, .8), vSeed);
        gl_FragColor = vec4(col, (core * .95 + halo * .45) * vPulse);
      }
    `
  });
  const candlePoints = new THREE.Points(cGeo, candleMat);
  candlePoints.frustumCulled = false;
  world.add(candlePoints);

  const columnGeometry = new THREE.PlaneGeometry(1, 1);
  const columnSeed = new THREE.InstancedBufferAttribute(new Float32Array(CANDLE_MAX), 1);
  const columnPower = new THREE.InstancedBufferAttribute(new Float32Array(CANDLE_MAX), 1);
  columnGeometry.setAttribute('aPhase', columnSeed);
  columnGeometry.setAttribute('aPower', columnPower);
  const columnMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uMotion: { value: reduced ? 0 : 1 } },
    vertexShader: `
      attribute float aPhase;
      attribute float aPower;
      uniform float uTime;
      uniform float uMotion;
      varying vec2 vUv;
      varying float vPhase;
      varying float vFlicker;
      void main() {
        vUv = uv;
        vPhase = aPhase;
        vFlicker = 1. + .16 * sin(uTime * 2.5 + aPhase * 41.) * uMotion;
        vec4 origin = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
        vec3 up = mat3(modelViewMatrix) * vec3(0., 1., 0.);
        vec2 right = normalize(vec2(up.y, -up.x) + vec2(.0001, 0.));
        origin.xy += right * position.x * (.40 + .14 * aPower);
        origin.xyz += up * uv.y * (.9 + aPower * .53) * vFlicker;
        gl_Position = projectionMatrix * origin;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uMotion;
      varying vec2 vUv;
      varying float vPhase;
      varying float vFlicker;
      void main() {
        float height = vUv.y;
        float taper = mix(.46, .17, height);
        float across = abs(vUv.x - .5);
        float skirt = 1. - smoothstep(0., taper, across);
        float core = 1. - smoothstep(.01, taper * .32, across);
        float fade = pow(1. - height, 1.35);
        float rise = fract(uTime * .7 + vPhase);
        float ember = 1. - smoothstep(.015, .10, abs(height - rise));
        ember *= smoothstep(0., .14, rise) * (1. - smoothstep(.65, 1., rise));
        float alpha = ((.29 * skirt + .32 * core) * fade + .52 * ember * core * uMotion) * vFlicker;
        vec3 color = mix(vec3(1., .44, .18), vec3(1., .86, .58), core);
        gl_FragColor = vec4(color, alpha);
      }
    `
  });
  const columns = new THREE.InstancedMesh(columnGeometry, columnMaterial, CANDLE_MAX);
  columns.count = 0;
  columns.frustumCulled = false;
  const columnPosition = new THREE.Matrix4();
  world.add(columns);

  const ripple = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 56), new THREE.MeshBasicMaterial({
    color: 0xffbf73, transparent: true, depthWrite: false, opacity: 0
  }));
  ripple.rotation.x = -Math.PI / 2;
  ripple.visible = false;
  world.add(ripple);
  let pulsePlace;
  let pulseStart = 0;
  let time = 0;

  drawCandles = (groups, ignition) => {
    let index = 0;
    for (const [[, lon, lat], count] of groups) {
      const [x, z] = toXZ(lon, lat);
      cPos[index * 3] = x;
      cPos[index * 3 + 1] = topY + .05;
      cPos[index * 3 + 2] = z;
      cSeed[index] = Math.min(1, Math.log2(count) / 8);
      columns.setMatrixAt(index, columnPosition.makeTranslation(x, topY + .052, z));
      columnSeed.setX(index, ((lon * 17.93 + lat * 31.77) % 1 + 1) % 1);
      columnPower.setX(index, cSeed[index]);
      index++;
    }
    cGeo.setDrawRange(0, index);
    cGeo.attributes.position.needsUpdate = true;
    cGeo.attributes.aSeed.needsUpdate = true;
    columns.count = index;
    columns.instanceMatrix.needsUpdate = true;
    columnSeed.needsUpdate = true;
    columnPower.needsUpdate = true;

    if (ignition && !reduced) {
      pulsePlace = ignition;
      pulseStart = time;
      const [x, z] = toXZ(ignition[1], ignition[2]);
      ripple.position.set(x, topY + .025, z);
      ripple.scale.setScalar(.075);
      ripple.material.opacity = .9;
    }
    ripple.visible = Boolean(pulsePlace && groups.has(pulsePlace) && time - pulseStart < 1.45);
    if (!ripple.visible) pulsePlace = undefined;

    const labeled = [...groups].sort(([first, firstCount], [second, secondCount]) =>
      first === pulsePlace ? -1 : second === pulsePlace ? 1 : secondCount - firstCount).slice(0, 8);
    labels = labeled.map(([[name, lon, lat], count]) => {
      const el = document.createElement('span');
      el.textContent = `${name} · ${fa(count)}`;
      const [x, z] = toXZ(lon, lat);
      return { el, pos: new THREE.Vector3(x, topY + .14, z) };
    });
    labelBox.replaceChildren(...labels.map(label => label.el));
    renderScene();
  };

  function placeCamera() {
    const w = canvas.clientWidth || innerWidth;
    const h = canvas.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const dist = 10.4 * Math.max(1, 1.3 / camera.aspect);
    camera.position.set(0, dist * .5, dist * .86);
    camera.lookAt(0, .25, 0);
    camera.updateProjectionMatrix();
  }
  placeCamera();
  addEventListener('resize', () => { placeCamera(); renderScene(); });

  // Pointer tilt + drag spin
  let spin = -.35, spinVel = 0, dragging = false, lastX = 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };

  canvas.addEventListener('pointerdown', event => {
    dragging = true;
    lastX = event.clientX;
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', event => {
    const rect = canvas.getBoundingClientRect();
    pointer.tx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.ty = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    if (dragging) {
      const dx = event.clientX - lastX;
      lastX = event.clientX;
      spin += dx * .006;
      spinVel = dx * .006;
    }
  });
  const endDrag = () => {
    dragging = false;
    canvas.style.cursor = 'grab';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => { pointer.tx = 0; pointer.ty = 0; });

  if (window.gsap && window.ScrollTrigger && !reduced) {
    gsap.registerPlugin(ScrollTrigger);
    gsap.from(world.position, {
      y: -1.5, duration: 1.6, ease: 'power3.out',
      scrollTrigger: { trigger: '#map', start: 'top 72%', once: true }
    });
    gsap.from(world.scale, {
      x: .72, y: .72, z: .72, duration: 1.8, ease: 'power3.out',
      scrollTrigger: { trigger: '#map', start: 'top 72%', once: true }
    });
  }

  const v = new THREE.Vector3();
  let running = false, visible = false, last = 0;

  function updateLabels() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    labels.forEach(({ el, pos }) => {
      v.copy(pos).applyMatrix4(world.matrixWorld);
      v.project(camera);
      const px = (v.x * .5 + .5) * w;
      const py = (-v.y * .5 + .5) * h - 11;
      el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-100%)`;
      el.style.opacity = Math.abs(v.x) < .96 && Math.abs(v.y) < .96 ? '1' : '0';
    });
  }

  function renderScene() {
    renderer.render(scene, camera);
    updateLabels();
  }

  function tick(now) {
    if (!visible) { running = false; return; }
    const dt = Math.min(.05, (now - last) / 1000);
    last = now;
    time += dt;

    if (!dragging) {
      spin += spinVel + dt * .09;
      spinVel *= .94;
    }
    world.rotation.y = spin;
    pointer.x += (pointer.tx - pointer.x) * .06;
    pointer.y += (pointer.ty - pointer.y) * .06;
    tilt.rotation.x = pointer.y * .12;
    tilt.rotation.z = pointer.x * .04;
    tilt.position.y = Math.sin(time * .9) * .06;

    candleMat.uniforms.uTime.value = time;
    columnMaterial.uniforms.uTime.value = time;
    if (ripple.visible) {
      const progress = Math.min(1, (time - pulseStart) / 1.45);
      ripple.scale.setScalar(.075 + (1 - (1 - progress) ** 2) * .69);
      ripple.material.opacity = .9 * (1 - progress) ** 2;
      ripple.visible = progress < 1;
    }
    renderScene();
    requestAnimationFrame(tick);
  }

  const io = new IntersectionObserver(entries => {
    visible = entries[0].isIntersecting;
    if (visible && !running && !reduced) {
      running = true;
      last = performance.now();
      requestAnimationFrame(tick);
    }
  }, { rootMargin: '120px' });
  io.observe(canvas);

  world.rotation.y = spin;
  connectCandles();

  function showFallback() {
    canvas.hidden = true;
    const box = document.getElementById('map-fallback');
    if (!box) return;
    box.hidden = false;
    const project = (lon, lat) => [wx(lon) * 92 + 400, wz(lat) * 92 + 310];
    const outline = iranBorders.flat().map(ring =>
      ring.map(([lon, lat], index) => `${index ? 'L' : 'M'}${project(lon, lat).join(' ')}`).join(' ') + 'Z'
    ).join(' ');
    box.innerHTML = `<svg viewBox="0 0 800 600" role="img" aria-label="نقشهٔ دوبعدی ایران">
      <defs><linearGradient id="map-beam" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#ff9852" stop-opacity="0"/>
        <stop offset="1" stop-color="#ffd49a" stop-opacity=".84"/>
      </linearGradient></defs>
      <path d="${outline}" fill="#16222e" fill-rule="evenodd" stroke="#668394" stroke-width="2"/>
      <g fill="#ffce80"></g></svg>`;
    const dots = box.querySelector('g');
    drawCandles = (groups, ignition) => {
      dots.replaceChildren(...[...groups].map(([place, count]) => {
        const [name, lon, lat] = place;
        const group = document.createElementNS(dots.namespaceURI, 'g');
        const dot = document.createElementNS(dots.namespaceURI, 'circle');
        const [x, y] = project(lon, lat);
        group.setAttribute('transform', `translate(${x} ${y})`);
        const beam = document.createElementNS(dots.namespaceURI, 'path');
        const rise = 42 + Math.min(26, Math.log2(count) * 6);
        beam.setAttribute('d', `M-5 0 Q-2 -${rise * .55} 0 -${rise} Q2 -${rise * .55} 5 0Z`);
        beam.setAttribute('fill', 'url(#map-beam)');
        beam.setAttribute('class', 'map-beam');
        group.appendChild(beam);
        dot.setAttribute('r', 4 + Math.min(7, Math.log2(count)));
        const title = document.createElementNS(dots.namespaceURI, 'title');
        title.textContent = `${name} · ${fa(count)} شمع`;
        dot.appendChild(title);
        group.appendChild(dot);
        if (!reduced) {
          const ember = document.createElementNS(dots.namespaceURI, 'circle');
          ember.setAttribute('r', '2');
          ember.setAttribute('class', 'map-beam-ember');
          ember.style.setProperty('--beam-rise', `-${rise}px`);
          ember.style.animationDelay = `-${(x + y) % 2}s`;
          group.appendChild(ember);
        }
        if (!reduced && place === ignition) {
          const wave = document.createElementNS(dots.namespaceURI, 'circle');
          wave.setAttribute('class', 'map-ripple');
          wave.setAttribute('r', '12');
          group.appendChild(wave);
        }
        return group;
      }));
    };
    connectCandles();
  }
})();
