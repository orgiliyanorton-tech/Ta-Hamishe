const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

(() => {
  // شعلهٔ فوتر هنگام ورود به دید
  if (!reduced && 'IntersectionObserver' in window) {
    const footerFlame = document.querySelector('.ember-flame');
    if (footerFlame) {
      const flameObserver = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        footerFlame.classList.add('flame-draw');
        flameObserver.disconnect();
      }, { threshold: .4 });
      flameObserver.observe(footerFlame);
    }
  }

  // اسکرول نرم با Lenis
  if (!reduced && window.Lenis) {
    const lenis = window.lenis = new Lenis({
      duration: 1.5,
      smoothWheel: true
    });

    if (window.ScrollTrigger) {
      lenis.on('scroll', ScrollTrigger.update);
    }

    function scrollFrame(time) {
      lenis.raf(time);
      requestAnimationFrame(scrollFrame);
    }

    requestAnimationFrame(scrollFrame);

    document.querySelectorAll('a[href^="#"]').forEach(link => {
      link.addEventListener('click', event => {
        event.preventDefault();
        const target = link.getAttribute('href');
        lenis.scrollTo(target === '#home' ? 0 : target, {
          offset: target === '#lights' ? 0 : -84
        });
      });
    });
  }

  // انیمیشن‌های GSAP و ScrollTrigger
  if (!reduced && window.gsap) {
    if (window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
    }

    gsap.from('.intro > *', {
      opacity: 0,
      y: 32,
      duration: 1.05,
      delay: .08,
      stagger: .11,
      ease: 'power3.out'
    });

    gsap.from('.flower', {
      opacity: 0,
      scale: .89,
      duration: 2.3,
      ease: 'power3.out'
    });

    gsap.to('#poppy', {
      rotation: 3,
      duration: 5,
      repeat: -1,
      yoyo: true,
      ease: 'sine.inOut'
    });

    gsap.to('.orbit-outer', {
      rotation: 360,
      duration: 130,
      repeat: -1,
      ease: 'none'
    });

    gsap.to('.orbit-inner', {
      rotation: -360,
      duration: 85,
      repeat: -1,
      ease: 'none'
    });

    if (window.ScrollTrigger) {
      gsap.utils.toArray('.verse').forEach(line => {
        gsap.fromTo(line,
          { opacity: .06, y: 45, filter: 'blur(8px)' },
          {
            opacity: 1,
            y: 0,
            filter: 'blur(0px)',
            scrollTrigger: {
              trigger: line,
              start: 'top 88%',
              end: 'top 55%',
              scrub: 1
            }
          });
      });

      gsap.to('.flower', {
        yPercent: 14,
        ease: 'none',
        scrollTrigger: {
          trigger: '.hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true
        }
      });

      gsap.to('.intro', {
        yPercent: -10,
        opacity: .2,
        ease: 'none',
        scrollTrigger: {
          trigger: '.hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true
        }
      });
    }
  }

  // جایگزین چرخش حلقه‌ها در صورت نبود GSAP
  if (!reduced && !window.gsap && window.anime) {
    anime({
      targets: '.orbit-outer',
      rotate: 360,
      duration: 130000,
      easing: 'linear',
      loop: true
    });
    anime({
      targets: '.orbit-inner',
      rotate: -360,
      duration: 85000,
      easing: 'linear',
      loop: true
    });
  }

  // آسمان ستاره‌ای WebGL
  function createUniverse() {
    const canvas = document.querySelector('#universe');
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true
    });

    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
    renderer.setSize(innerWidth, innerHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, .1, 100);
    camera.position.z = 5;

    const count = innerWidth < 700 ? 1300 : 4200;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    for (let index = 0; index < count; index++) {
      positions[index * 3] = (Math.random() - .5) * 18;
      positions[index * 3 + 1] = (Math.random() - .5) * 12;
      positions[index * 3 + 2] = (Math.random() - .5) * 6;
      seeds[index] = Math.random();
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,

      uniforms: {
        uTime: { value: 0 },
        uMouse: { value: new THREE.Vector2() },
        uScroll: { value: 0 }
      },

      vertexShader: `
        uniform float uTime;
        uniform vec2 uMouse;
        uniform float uScroll;

        attribute float seed;
        varying float vLight;
        varying float vSeed;

        void main() {
          vec3 point = position;

          point.x += sin(uTime * .16 + seed * 20.) * .13;
          point.y += cos(uTime * .12 + seed * 14.) * .18;
          point.y += uScroll * seed * .20;
          point.xy += uMouse * seed * .16;

          vec4 viewPosition = modelViewMatrix * vec4(point, 1.);
          gl_Position = projectionMatrix * viewPosition;

          gl_PointSize = (1. + seed * 3.8) * (3. / -viewPosition.z);

          vLight = .25 + .55 * (sin(uTime * .55 + seed * 40.) * .5 + .5);
          vSeed = seed;
        }
      `,

      fragmentShader: `
        varying float vLight;
        varying float vSeed;

        void main() {
          float distanceToCenter = length(gl_PointCoord - vec2(.5));
          float glow = 1. - smoothstep(.0, .5, distanceToCenter);

          vec3 color = mix(
            vec3(.58, .70, .85),
            vec3(1., .74, .38),
            vSeed
          );

          gl_FragColor = vec4(color, glow * vLight);
        }
      `
    });

    const stars = new THREE.Points(geometry, material);
    scene.add(stars);

    const mouse = new THREE.Vector2();
    addEventListener('pointermove', event => {
      mouse.x = event.clientX / innerWidth * 2 - 1;
      mouse.y = -event.clientY / innerHeight * 2 + 1;
    });

    function resize() {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
      renderer.render(scene, camera);
    }

    addEventListener('resize', resize);

    function render(time) {
      material.uniforms.uTime.value = time * .001;
      material.uniforms.uMouse.value.lerp(mouse, .025);
      material.uniforms.uScroll.value = scrollY / innerHeight;
      renderer.render(scene, camera);

      if (!reduced) {
        requestAnimationFrame(render);
      }
    }

    render(0);
  }

  if (window.THREE) {
    try {
      createUniverse();
    } catch (error) {
      console.warn('WebGL unavailable', error);
    }
  }

  // نوار پیشرفت و حالت اسکرول سربرگ
  const bar = document.getElementById('progress-bar');
  const header = document.querySelector('header');
  let ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? Math.min(1, scrollY / max) : 0;
      if (bar) bar.style.transform = `scaleX(${p})`;
      if (header) header.classList.toggle('scrolled', scrollY > 40);
    });
  }

  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
})();
