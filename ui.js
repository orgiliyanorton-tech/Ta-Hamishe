(() => {
  const root = document.documentElement;

  // نشان دادن بخش فعلی در ناوبری و دکمهٔ بازگشت به بالا
  const links = [...document.querySelectorAll('nav a')];
  const toTop = document.getElementById('to-top');
  const toTopRing = document.getElementById('to-top-progress');
  const scrollCue = document.getElementById('scroll-cue');
  const ringLength = 2 * Math.PI * 21;
  const areas = [['home', '#home'], ['memory', '#memory'], ['lights', '#lights'], ['names', '#names'], ['map', '#map']]
    .map(([id, href]) => [document.getElementById(id), href]);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ticking = false;

  // عملکرد دکمهٔ بازگشت به بالا
  if (toTop) {
    toTop.addEventListener('click', () => {
      if (window.lenis && !still) {
        window.lenis.scrollTo(0, { duration: 1.4 });
      } else {
        window.scrollTo({ top: 0, behavior: still ? 'auto' : 'smooth' });
      }
    });
  }

  // نشانگر لغزان زیر بخش فعلی؛ با ماوس، گزینهٔ زیر نشانگر را دنبال می‌کند
  const nav = document.querySelector('nav');
  const glider = nav.querySelector('.nav-glider');
  let hovered = null;
  function glide() {
    const link = hovered || nav.querySelector('[aria-current]');
    if (!link) return;
    glider.style.width = `${link.offsetWidth}px`;
    glider.style.transform = `translateX(${link.offsetLeft}px)`;
  }
  nav.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = event.target.closest('a') || hovered;
    glide();
  });
  nav.addEventListener('pointerleave', () => { hovered = null; glide(); });
  if (document.fonts) document.fonts.ready.then(glide);

  function update() {
    ticking = false;
    const line = innerHeight * .45;
    let current = '#home';
    for (const [section, href] of areas) {
      if (section.getBoundingClientRect().top <= line) current = href;
    }
    if (scrollY + innerHeight >= root.scrollHeight - 4) current = '#map';
    links.forEach(link => {
      if (link.getAttribute('href') === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    glide();
    const showTop = scrollY > Math.min(innerHeight * .6, 460);
    if (toTop) {
      toTop.classList.toggle('show', showTop);
      if (toTopRing) {
        const maxScroll = root.scrollHeight - innerHeight;
        const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;
        toTopRing.style.strokeDashoffset = `${(ringLength * (1 - ratio)).toFixed(2)}`;
      }
    }
    if (scrollCue) {
      scrollCue.classList.toggle('hide', scrollY > 90);
    }
  }

  function queue() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  }

  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  update();

  // بستن پنجرهٔ سند با کلیک روی فضای بیرون آن
  const dialog = document.querySelector('dialog');
  let pressedOutside = false;
  const outside = event => {
    const box = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom);
  };
  dialog.addEventListener('pointerdown', event => { pressedOutside = outside(event); });
  dialog.addEventListener('click', event => {
    if (pressedOutside && outside(event)) dialog.close();
  });

  // دعوت به روشن کردن نخستین شمع، وقتی نقشه خالی است
  const invite = document.getElementById('map-invite');
  const stored = () => {
    try { return JSON.parse(localStorage.getItem('ta-hamishe-lights-v1') || '[]').length; }
    catch { return 0; }
  };
  invite.hidden = stored() > 0;
  document.addEventListener('candle:change', event => { invite.hidden = event.detail.count > 0; });

  // شمارندهٔ شمع‌ها در سربرگ و بخش آغاز
  const badge = document.getElementById('head-candle');
  const badgeCount = document.getElementById('head-candle-count');
  const heroCandles = document.getElementById('hero-candles');
  const heroCandlesLink = document.getElementById('hero-candles-link');
  const mine = document.getElementById('mine');
  let total = stored(), lastLamp = null;
  function paintBadge() {
    const faTotal = total.toLocaleString('fa-IR');
    badgeCount.textContent = faTotal;
    if (heroCandles) heroCandles.textContent = faTotal;
    badge.classList.toggle('has-light', total > 0);
    badge.setAttribute('aria-label', total
      ? `شمع‌های من، ${faTotal} شمع روشن`
      : 'شمع‌های من، هنوز شمعی روشن نیست');
  }
  function bump() {
    paintBadge();
    if (still || !badge.animate) return;
    badge.animate([
      { transform: 'scale(1)' },
      { transform: 'scale(1.09)', boxShadow: '0 0 30px #ffb34799', offset: .35 },
      { transform: 'scale(1)' }
    ], { duration: 520, easing: 'ease-out' });
  }
  paintBadge();
  function openMyCandles() {
    if (total && mine.getAttribute('aria-pressed') !== 'true') mine.click();
  }
  badge.addEventListener('click', openMyCandles);
  if (heroCandlesLink) heroCandlesLink.addEventListener('click', openMyCandles);
  addEventListener('storage', () => {
    total = stored();
    invite.hidden = total > 0;
    paintBadge();
  });

  // شمارندهٔ کل و زمزمهٔ نام‌ها در بخش آغاز
  const heroTotal = document.getElementById('hero-total');
  const heroWhisper = document.getElementById('hero-whisper');
  const heroWhisperName = document.getElementById('hero-whisper-name');
  if (Array.isArray(window.names) && window.names.length) {
    const totalNames = window.names.length;
    if (heroTotal) {
      if (still) {
        heroTotal.textContent = totalNames.toLocaleString('fa-IR');
      } else {
        const start = performance.now();
        const duration = 1100;
        const tickTotal = now => {
          const p = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          heroTotal.textContent = Math.round(totalNames * eased).toLocaleString('fa-IR');
          if (p < 1) requestAnimationFrame(tickTotal);
        };
        requestAnimationFrame(tickTotal);
      }
    }

    if (heroWhisper && heroWhisperName) {
      let currentWhisper = '';
      let paused = false;
      const pickName = () => {
        const row = window.names[Math.floor(Math.random() * totalNames)];
        return row ? row[0] : '';
      };
      const showNextWhisper = immediate => {
        const next = pickName();
        if (!next) return;
        if (immediate || still) {
          currentWhisper = next;
          heroWhisperName.textContent = next;
          return;
        }
        heroWhisperName.classList.add('is-fading');
        setTimeout(() => {
          currentWhisper = next;
          heroWhisperName.textContent = next;
          heroWhisperName.classList.remove('is-fading');
        }, 380);
      };
      showNextWhisper(true);
      if (!still) {
        setInterval(() => {
          if (!paused && !document.hidden) showNextWhisper(false);
        }, 4200);
      }
      heroWhisper.addEventListener('pointerenter', () => { paused = true; });
      heroWhisper.addEventListener('pointerleave', () => { paused = false; });
      heroWhisper.addEventListener('click', () => {
        if (!currentWhisper) return;
        const query = document.getElementById('query');
        const group = document.getElementById('group');
        if (group && group.value !== 'all') group.value = 'all';
        if (mine && mine.getAttribute('aria-pressed') === 'true') mine.click();
        if (query) {
          query.value = currentWhisper;
          query.dispatchEvent(new Event('input', { bubbles: true }));
        }
        const firstEntry = document.querySelector('#list .entry');
        if (firstEntry) {
          firstEntry.classList.add('entry-focus');
          setTimeout(() => firstEntry.classList.remove('entry-focus'), 2400);
        }
        if (window.lenis && !still) {
          window.lenis.scrollTo('#names', { offset: -84, duration: 1.3 });
        } else {
          document.getElementById('names')?.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
        }
      });
    }
  }

  // میان‌بر صفحه‌کلید: کلید / برای جست‌وجوی سریع و Escape برای پاک کردن
  const queryInput = document.getElementById('query');
  if (queryInput) {
    queryInput.title = 'برای جست‌وجوی سریع کلید / را بزنید';
    document.addEventListener('keydown', event => {
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (dialog?.open) return;
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        event.preventDefault();
        if (window.lenis && !still) {
          window.lenis.scrollTo('#names', { offset: -84, duration: 1.1 });
        } else {
          document.getElementById('names')?.scrollIntoView({ behavior: still ? 'auto' : 'smooth' });
        }
        queryInput.focus({ preventScroll: true });
      } else if (event.key === 'Escape' && document.activeElement === queryInput && queryInput.value) {
        queryInput.value = '';
        queryInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  }

  // با روشن شدن هر شمع، شراره‌ای از آن به سربرگ پرواز می‌کند
  document.addEventListener('click', event => { lastLamp = event.target.closest('.lamp'); }, true);
  document.addEventListener('candle:change', event => {
    total = event.detail.count;
    if (!event.detail.on || still || !lastLamp || !lastLamp.animate) { paintBadge(); return; }
    const from = lastLamp.getBoundingClientRect();
    const to = badge.querySelector('svg').getBoundingClientRect();
    const x0 = from.left + from.width / 2, y0 = from.top + from.height * .35;
    const x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
    const bend = x0 < innerWidth / 2 ? 90 : -90;
    const frames = Array.from({ length: 13 }, (_, step) => {
      const t = step / 12, u = 1 - t;
      const x = u * u * x0 + 2 * u * t * ((x0 + x1) / 2 + bend) + t * t * x1;
      const y = u * u * y0 + 2 * u * t * ((y0 + y1) / 2 - 40) + t * t * y1;
      return { transform: `translate(${x}px,${y}px) scale(${1.15 - t * .5})`, opacity: step ? 1 : 0 };
    });
    const ember = document.createElement('i');
    ember.className = 'fly-ember';
    document.body.append(ember);
    const flight = ember.animate(frames, { duration: 950, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'both' });
    flight.onfinish = () => { ember.remove(); bump(); };
  });

  // نور دنبال‌کنندهٔ ماوس روی کارت‌ها و شیشه
  function follow(event, target) {
    if (event.pointerType !== 'mouse' || !target) return;
    const box = target.getBoundingClientRect();
    target.style.setProperty('--mx', `${event.clientX - box.left}px`);
    target.style.setProperty('--my', `${event.clientY - box.top}px`);
  }
  document.getElementById('list').addEventListener('pointermove', event => follow(event, event.target.closest('.entry')));
  const glass = document.querySelector('.memorial-frame');
  glass.addEventListener('pointermove', event => follow(event, glass));

  if (still) return;

  // تیترها هنگام رسیدن به دید پدیدار می‌شوند
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('in');
      seen.unobserve(entry.target);
    }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.book > h2, .book > .subtitle, .map-section > .eyebrow, .map-section > h2, .map-section > .subtitle, footer h3')
      .forEach(element => { element.classList.add('reveal'); seen.observe(element); });
  }

  // نور و عمق چندلایه در بخش آغاز با حرکت ماوس
  const hero = document.getElementById('home');
  if (hero && matchMedia('(hover: hover)').matches) {
    const movePoppyX = window.gsap && gsap.quickTo('#poppy', 'x', { duration: 1.3, ease: 'power3.out' });
    const movePoppyY = window.gsap && gsap.quickTo('#poppy', 'y', { duration: 1.3, ease: 'power3.out' });
    const moveOuterX = window.gsap && gsap.quickTo('.orbit-outer', 'x', { duration: 1.8, ease: 'power3.out' });
    const moveOuterY = window.gsap && gsap.quickTo('.orbit-outer', 'y', { duration: 1.8, ease: 'power3.out' });
    const moveInnerX = window.gsap && gsap.quickTo('.orbit-inner', 'x', { duration: 1.5, ease: 'power3.out' });
    const moveInnerY = window.gsap && gsap.quickTo('.orbit-inner', 'y', { duration: 1.5, ease: 'power3.out' });
    const moveHaloX = window.gsap && gsap.quickTo('.flower-halo', 'x', { duration: 2, ease: 'power3.out' });
    const moveHaloY = window.gsap && gsap.quickTo('.flower-halo', 'y', { duration: 2, ease: 'power3.out' });

    const setParallax = (nx, ny) => {
      if (!window.gsap) return;
      movePoppyX(nx * 32);
      movePoppyY(ny * 18);
      moveOuterX(nx * -18);
      moveOuterY(ny * -12);
      moveInnerX(nx * 14);
      moveInnerY(ny * 9);
      moveHaloX(nx * -24);
      moveHaloY(ny * -16);
    };

    hero.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      const box = hero.getBoundingClientRect();
      hero.style.setProperty('--hx', `${event.clientX - box.left}px`);
      hero.style.setProperty('--hy', `${event.clientY - box.top}px`);
      setParallax(event.clientX / innerWidth - .5, event.clientY / innerHeight - .5);
    });

    hero.addEventListener('pointerleave', () => setParallax(0, 0));
  }
})();
