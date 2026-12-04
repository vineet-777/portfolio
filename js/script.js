/* 
========================================================================
*  Portfolio Website Logic
*  Copyright (c) 2026 Vineet Gawali. All Rights Reserved.
========================================================================
*/

document.addEventListener('DOMContentLoaded', () => {
    const themeWaveState = {
        active: false,
        oldTheme: 'light',
        newTheme: 'light',
        originX: 0,
        originY: 0,
        endRadius: 0,
        animation: null
    };

    initTheme(themeWaveState);
    initNav();
    initScrollReveal();
    initForm();
    initGenerativeCanvas(themeWaveState);
    initPeekingBot();
});

/* --- Theme Toggle --- */
function initTheme(themeWaveState) {
    const themeToggle = document.getElementById('theme-toggle');
    const html = document.documentElement;
    const sunIcon = document.querySelector('.sun-icon');
    const moonIcon = document.querySelector('.moon-icon');

    if (!themeToggle || !sunIcon || !moonIcon) return;

    const THEME_WAVE_DURATION_MS = 650;
    const THEME_WAVE_EASING = 'cubic-bezier(0.76, 0, 0.24, 1)';
    let activeThemeTransition = null;
    let activeThemeAnimations = [];

    function applyTheme(theme) {
        const isDark = theme === 'dark';
        html.setAttribute('data-theme', theme);
        localStorage.setItem('theme', theme);

        sunIcon.style.display = isDark ? 'block' : 'none';
        moonIcon.style.display = isDark ? 'none' : 'block';
        themeToggle.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
        themeToggle.setAttribute('aria-pressed', String(isDark));

        // Dispatch event for canvas to update colors
        window.dispatchEvent(new Event('themeChanged'));
    }

    function getToggleOrigin() {
        const rect = themeToggle.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
            return null;
        }
        return {
            x: rect.left + rect.width / 2,
            y: rect.top + rect.height / 2
        };
    }

    function clearTransitionState(transition) {
        if (activeThemeTransition !== transition) return;
        activeThemeTransition = null;
        activeThemeAnimations = [];
        themeWaveState.active = false;
        themeWaveState.animation = null;
        html.classList.remove('theme-transitioning', 'vt-hero', 'vt-chat-open');
    }

    function getHeroWaveTargets(originX, originY) {
        const heroSection = document.getElementById('home');
        const heroCanvas = document.getElementById('hero-canvas');
        const navMenu = document.getElementById('nav-menu');
        const heroRect = heroSection?.getBoundingClientRect();
        const canvasRect = heroCanvas?.getBoundingClientRect();
        const supportsMaskAnim = typeof CSS !== 'undefined'
            && typeof CSS.registerProperty === 'function'
            && CSS.supports('mask-image', 'radial-gradient(circle, transparent 0px, #000 0px)');

        const useHeroSplit = Boolean(
            supportsMaskAnim
            && heroRect && heroRect.bottom > 0 && heroRect.top < window.innerHeight
            && canvasRect && canvasRect.width > 0 && canvasRect.height > 0
            && !navMenu?.classList.contains('active')
        );

        const waveTargets = [{ pseudo: 'root', ox: originX, oy: originY, masked: false }];
        const isChatOpen = document.body.classList.contains('chat-open');

        if (!useHeroSplit) {
            return { useHeroSplit: false, isChatOpen: false, waveTargets };
        }

        const overlayCandidates = [
            { el: document.querySelector('.hero-content'), pseudo: 'hero-content' },
            { el: document.getElementById('navbar'), pseudo: 'hero-navbar' },
            isChatOpen
                ? { el: document.getElementById('chat-panel'), pseudo: 'hero-chat' }
                : { el: document.getElementById('peeking-bot'), pseudo: 'hero-bot' }
        ];

        for (const { el, pseudo } of overlayCandidates) {
            if (!el) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            waveTargets.push({
                pseudo,
                ox: originX - r.left,
                oy: originY - r.top,
                masked: true
            });
        }

        return { useHeroSplit: true, isChatOpen, waveTargets };
    }

    async function toggleThemeWithWave() {
        const currentTheme = html.getAttribute('data-theme') || 'light';
        const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        if (prefersReducedMotion || typeof document.startViewTransition !== 'function') {
            applyTheme(nextTheme);
            return;
        }

        const origin = getToggleOrigin();
        if (!origin) {
            applyTheme(nextTheme);
            return;
        }

        for (const anim of activeThemeAnimations) {
            anim.cancel();
        }
        activeThemeAnimations = [];
        themeWaveState.active = false;
        themeWaveState.animation = null;

        if (activeThemeTransition && typeof activeThemeTransition.skipTransition === 'function') {
            activeThemeTransition.skipTransition();
        }

        const { x, y } = origin;
        const endRadius = Math.hypot(
            Math.max(x, window.innerWidth - x),
            Math.max(y, window.innerHeight - y)
        );
        const { useHeroSplit, isChatOpen, waveTargets } = getHeroWaveTargets(x, y);

        if (useHeroSplit) {
            themeWaveState.active = true;
            themeWaveState.oldTheme = currentTheme;
            themeWaveState.newTheme = nextTheme;
            themeWaveState.originX = x;
            themeWaveState.originY = y;
            themeWaveState.endRadius = endRadius;
            themeWaveState.animation = null;
        }

        html.classList.add('theme-transitioning');
        html.classList.toggle('vt-hero', useHeroSplit);
        html.classList.toggle('vt-chat-open', useHeroSplit && isChatOpen);

        let transition;
        try {
            transition = document.startViewTransition(() => {
                applyTheme(nextTheme);
            });
        } catch (err) {
            themeWaveState.active = false;
            themeWaveState.animation = null;
            html.classList.remove('theme-transitioning', 'vt-hero', 'vt-chat-open');
            if (html.getAttribute('data-theme') !== nextTheme) {
                applyTheme(nextTheme);
            }
            return;
        }

        activeThemeTransition = transition;

        transition.finished
            .catch(() => {})
            .finally(() => clearTransitionState(transition));

        try {
            await transition.ready;
            if (activeThemeTransition !== transition) return;

            const animOptions = {
                duration: THEME_WAVE_DURATION_MS,
                easing: THEME_WAVE_EASING,
                fill: 'forwards'
            };

            const spawnedAnimations = [];
            for (const target of waveTargets) {
                const revealAnim = document.documentElement.animate(
                    {
                        clipPath: [
                            `circle(0px at ${target.ox}px ${target.oy}px)`,
                            `circle(${endRadius}px at ${target.ox}px ${target.oy}px)`
                        ]
                    },
                    { ...animOptions, pseudoElement: `::view-transition-new(${target.pseudo})` }
                );
                spawnedAnimations.push(revealAnim);

                if (target.pseudo === 'root' && useHeroSplit) {
                    themeWaveState.animation = revealAnim;
                }

                if (target.masked) {
                    const maskAnim = document.documentElement.animate(
                        [
                            { '--vt-r': '0px', '--vt-ox': `${target.ox}px`, '--vt-oy': `${target.oy}px` },
                            { '--vt-r': `${endRadius}px`, '--vt-ox': `${target.ox}px`, '--vt-oy': `${target.oy}px` }
                        ],
                        { ...animOptions, pseudoElement: `::view-transition-old(${target.pseudo})` }
                    );
                    spawnedAnimations.push(maskAnim);
                }
            }

            activeThemeAnimations = spawnedAnimations;
        } catch (err) {
            clearTransitionState(transition);
        }
    }

    // Check saved theme or system preference
    const savedTheme = localStorage.getItem('theme');

    if (savedTheme === 'dark') {
        applyTheme('dark');
    } else {
        applyTheme('light');
    }

    themeToggle.addEventListener('click', toggleThemeWithWave);
}

/* --- Navigation & Mobile Menu --- */
function initNav() {
    const navbar = document.getElementById('navbar');
    const hamburger = document.getElementById('hamburger');
    const navMenu = document.getElementById('nav-menu');
    const navLinks = document.querySelectorAll('.nav-link');
    const sections = document.querySelectorAll('section');
    const navGlass = navbar?.querySelector('.nav-glass');
    const glassTap = document.getElementById('nav-glass-tap');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let scrollRafPending = false;
    let activeTapAnim = null;

    // Scroll effect (rAF throttled)
    function syncNavbarScroll() {
        scrollRafPending = false;
        navbar.classList.toggle('scrolled', window.scrollY > 50);
        updateActiveLink();
    }

    function scheduleNavbarScroll() {
        if (!scrollRafPending) {
            scrollRafPending = true;
            requestAnimationFrame(syncNavbarScroll);
        }
    }

    window.addEventListener('scroll', scheduleNavbarScroll, { passive: true });
    syncNavbarScroll();

    // Touch & click caustic tap shimmer (PC & Mobile)
    if (navGlass && glassTap && !prefersReducedMotion) {
        navbar.addEventListener('pointerdown', (e) => {
            if (!navbar.classList.contains('scrolled')) return;
            const rect = navGlass.getBoundingClientRect();
            const tapX = e.clientX - rect.left;
            const tapY = e.clientY - rect.top;
            if (tapX < 0 || tapX > rect.width || tapY < -12 || tapY > rect.height + 12) return;

            if (activeTapAnim) {
                activeTapAnim.cancel();
            }
            activeTapAnim = glassTap.animate(
                [
                    {
                        opacity: 0.65,
                        transform: `translate3d(${tapX.toFixed(1)}px, ${tapY.toFixed(1)}px, 0) translate(-50%, -50%) scale(0.35)`
                    },
                    {
                        opacity: 0,
                        transform: `translate3d(${tapX.toFixed(1)}px, ${tapY.toFixed(1)}px, 0) translate(-50%, -50%) scale(1.55)`
                    }
                ],
                {
                    duration: 460,
                    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                    fill: 'forwards'
                }
            );
        }, { passive: true });
    }

    // Mobile menu toggle
    hamburger.addEventListener('click', () => {
        hamburger.classList.toggle('active');
        navMenu.classList.toggle('active');

        // Toggle mobile styling elements
        const mobileOnly = document.querySelectorAll('.mobile-only');
        mobileOnly.forEach(el => {
            el.style.display = navMenu.classList.contains('active') ? 'block' : 'none';
        });
    });

    // Close mobile menu on link click
    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            hamburger.classList.remove('active');
            navMenu.classList.remove('active');
        });
    });

    // Update active nav link based on scroll position
    function updateActiveLink() {
        let current = '';
        const scrollY = window.scrollY;

        sections.forEach(section => {
            const sectionTop = section.offsetTop - 100;
            const sectionHeight = section.clientHeight;
            if (scrollY >= sectionTop && scrollY < sectionTop + sectionHeight) {
                current = section.getAttribute('id');
            }
        });

        navLinks.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === `#${current}`) {
                link.classList.add('active');
            }
        });
    }
}

/* --- Scroll Reveal & Skill Bars --- */
function initScrollReveal() {
    const reveals = document.querySelectorAll('.reveal');
    const skillBars = document.querySelectorAll('.skill-bar-fill');
    const timeline = document.querySelector('.timeline');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function clearRevealDelay(target, delayMs) {
        let cleared = false;
        const cleanup = () => {
            if (cleared) return;
            cleared = true;
            target.style.transitionDelay = '';
            target.classList.add('reveal-settled');
            target.removeEventListener('transitionend', onTransitionEnd);
        };
        const onTransitionEnd = (e) => {
            if (e.target === target && e.propertyName === 'opacity') {
                cleanup();
            }
        };
        target.addEventListener('transitionend', onTransitionEnd);
        setTimeout(cleanup, 850 + delayMs);
    }

    const observer = new IntersectionObserver((entries) => {
        const newlyVisible = entries
            .filter(entry => entry.isIntersecting && !entry.target.classList.contains('active'))
            .map(entry => entry.target);

        newlyVisible.forEach((target, batchIndex) => {
            const delayMs = prefersReducedMotion ? 0 : Math.min(batchIndex, 4) * 85;
            if (delayMs > 0) {
                target.style.transitionDelay = `${delayMs}ms`;
            }
            clearRevealDelay(target, delayMs);
            target.classList.add('active');

            // If it's a skill bar container, animate the bars inside in a waterfall
            if (target.classList.contains('skill-category')) {
                const bars = target.querySelectorAll('.skill-bar-fill');
                bars.forEach((bar, barIndex) => {
                    const width = bar.getAttribute('data-width');
                    bar.style.transitionDelay = prefersReducedMotion ? '0ms' : `${barIndex * 70}ms`;
                    bar.style.transform = `scaleX(${parseInt(width, 10) / 100})`;
                });
            }
        });
    }, {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    });

    reveals.forEach(reveal => observer.observe(reveal));

    // Initialize skill bars to 0
    skillBars.forEach(bar => {
        bar.style.transform = 'scaleX(0)';
    });

    // Progressive timeline accent rail synced with scroll
    if (timeline) {
        const timelineItems = Array.from(timeline.querySelectorAll('.timeline-item'));
        if (prefersReducedMotion) {
            timeline.style.setProperty('--timeline-progress', '1');
            timelineItems.forEach(item => item.classList.add('timeline-reached'));
        } else {
            let rafPending = false;
            const updateTimelineProgress = () => {
                rafPending = false;
                const rect = timeline.getBoundingClientRect();
                const triggerY = window.innerHeight * 0.72;
                const progress = rect.height > 0
                    ? Math.max(0, Math.min(1, (triggerY - rect.top) / rect.height))
                    : 0;
                timeline.style.setProperty('--timeline-progress', progress.toFixed(4));

                const railBottomY = rect.top + progress * rect.height;
                timelineItems.forEach((item) => {
                    const marker = item.querySelector('.timeline-marker');
                    if (!marker) return;
                    const markerCenterY = marker.getBoundingClientRect().top + marker.offsetHeight / 2;
                    item.classList.toggle('timeline-reached', progress > 0 && markerCenterY <= railBottomY + 2);
                });
            };
            const scheduleTimelineUpdate = () => {
                if (!rafPending) {
                    rafPending = true;
                    requestAnimationFrame(updateTimelineProgress);
                }
            };
            window.addEventListener('scroll', scheduleTimelineUpdate, { passive: true });
            window.addEventListener('resize', scheduleTimelineUpdate, { passive: true });
            updateTimelineProgress();
        }
    }
}

/* --- Contact Form (Input CTA + Formspree AJAX) --- */
function initForm() {
    const stage1 = document.getElementById('contact-stage-1');
    const ctaInput = document.getElementById('contact-cta-input');
    const ctaSend = document.getElementById('contact-cta-send');
    const ctaClick = document.getElementById('contact-cta-click-text');
    const formWrapper = document.getElementById('contact-form-wrapper');
    const form = document.getElementById('contact-form');
    const messageInput = document.getElementById('message');
    const backButton = document.getElementById('contact-back-btn');
    const status = document.getElementById('form-status');

    if (!stage1 || !ctaInput || !ctaSend || !ctaClick || !formWrapper || !form || !messageInput || !backButton || !status) {
        return;
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stageTimer = null;
    let stageToken = 0;

    function updateCtaButton() {
        const hasInput = !!ctaInput.value.trim();
        ctaSend.classList.toggle('contact-send-btn-hidden', !hasInput);
        ctaClick.classList.toggle('contact-cta-click-text-hidden', hasInput);
    }

    function setStageVisible(el, visible) {
        if (el === stage1) {
            el.classList.toggle('hidden', !visible);
        } else {
            el.classList.toggle('active', visible);
        }
    }

    function switchContactStage(outgoing, incoming, onSwap, onShown) {
        clearTimeout(stageTimer);
        const token = ++stageToken;

        stage1.classList.remove('is-leaving', 'is-entering');
        formWrapper.classList.remove('is-leaving', 'is-entering');

        if (prefersReducedMotion) {
            setStageVisible(outgoing, false);
            onSwap?.();
            setStageVisible(incoming, true);
            onShown?.();
            return;
        }

        outgoing.classList.add('is-leaving');
        stageTimer = setTimeout(() => {
            if (token !== stageToken) return;
            outgoing.classList.remove('is-leaving');
            setStageVisible(outgoing, false);

            onSwap?.();

            setStageVisible(incoming, true);
            incoming.classList.add('is-entering');
            void incoming.offsetWidth;
            incoming.classList.remove('is-entering');

            onShown?.();
        }, 240);
    }

    function showForm() {
        if (!ctaInput.value.trim()) return;
        switchContactStage(
            stage1,
            formWrapper,
            () => {
                messageInput.value = ctaInput.value;
            },
            () => requestAnimationFrame(() => messageInput.focus({ preventScroll: true }))
        );
    }

    function showCta(message = '', shouldFocus = false) {
        switchContactStage(
            formWrapper,
            stage1,
            () => {
                ctaInput.value = message;
                updateCtaButton();
            },
            () => {
                if (shouldFocus) {
                    requestAnimationFrame(() => ctaInput.focus({ preventScroll: true }));
                }
            }
        );
    }

    ctaInput.addEventListener('input', updateCtaButton);
    ctaInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            showForm();
        }
    });
    ctaSend.addEventListener('click', showForm);
    backButton.addEventListener('click', () => showCta(messageInput.value, true));

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        status.textContent = 'Sending...';
        status.className = 'form-status';
        status.style.opacity = '1';

        try {
            const response = await fetch(form.action, {
                method: form.method,
                body: new FormData(form),
                headers: { Accept: 'application/json' }
            });

            if (!response.ok) {
                throw new Error('Submission failed');
            }

            status.textContent = "Thanks! I'll get back to you personally by email.";
            status.className = 'form-status success';
            form.reset();
            setTimeout(() => showCta(), 1800);
        } catch (error) {
            status.textContent = 'Oops! There was a problem submitting your form.';
            status.className = 'form-status error';
        }
    });

    updateCtaButton();
}

/* --- Generative Canvas (Synaptic Flow) --- */
function initGenerativeCanvas(themeWaveState) {
    const canvas = document.getElementById('hero-canvas');
    if (!canvas) return;

    // Respect reduced motion
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
    }

    const heroSection = document.getElementById('home');
    const ctx = canvas.getContext('2d');
    let width, height;
    let particles = [];
    let animationId;

    const CANVAS_PALETTES = {
        dark: {
            bg: '#0a0e17',
            particles: ['rgba(110, 231, 183, 0.4)', 'rgba(56, 189, 248, 0.4)'],
            connectionRgb: '110, 231, 183'
        },
        light: {
            bg: '#f8f9fc',
            particles: ['rgba(5, 150, 105, 0.3)', 'rgba(2, 132, 199, 0.3)'],
            connectionRgb: '5, 150, 105'
        }
    };

    let config = {
        bg: CANVAS_PALETTES.dark.bg,
        particleCount: window.innerWidth < 768 ? 60 : 120,
        colors: CANVAS_PALETTES.dark.particles
    };

    function getActiveTheme() {
        return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    }

    function isHeroVisible() {
        if (!heroSection) return window.scrollY <= height;
        const rect = heroSection.getBoundingClientRect();
        return rect.bottom > 0 && rect.top < window.innerHeight;
    }

    function drawConnections(palette) {
        for (let a = 0; a < particles.length; a++) {
            for (let b = a + 1; b < particles.length; b++) {
                let dx = particles[a].x - particles[b].x;
                let dy = particles[a].y - particles[b].y;
                let distance = dx * dx + dy * dy;

                if (distance < 12000) {
                    let opacity = 1 - (distance / 12000);
                    ctx.beginPath();
                    ctx.strokeStyle = `rgba(${palette.connectionRgb}, ${opacity * 0.15})`;
                    ctx.lineWidth = 1;
                    ctx.moveTo(particles[a].x, particles[a].y);
                    ctx.lineTo(particles[b].x, particles[b].y);
                    ctx.stroke();
                }
            }
        }
    }

    function drawGraphForTheme(theme) {
        const palette = CANVAS_PALETTES[theme] || CANVAS_PALETTES.light;
        for (let i = 0; i < particles.length; i++) {
            particles[i].draw(palette.particles);
        }
        drawConnections(palette);
    }

    function drawWaveFrame() {
        const { oldTheme, newTheme, originX, originY, endRadius, animation } = themeWaveState;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) {
            drawGraphForTheme(newTheme);
            return;
        }

        const rawProgress = animation?.effect?.getComputedTiming?.().progress;
        const progress = typeof rawProgress === 'number' ? Math.max(0, Math.min(1, rawProgress)) : 0;
        const radius = progress * endRadius;

        const scaleX = width / rect.width;
        const scaleY = height / rect.height;
        const cx = (originX - rect.left) * scaleX;
        const cy = (originY - rect.top) * scaleY;
        const rx = radius * scaleX;
        const ry = radius * scaleY;

        ctx.clearRect(0, 0, width, height);

        if (progress < 1) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, width, height);
            if (rx > 0 && ry > 0) {
                ctx.moveTo(cx + rx, cy);
                ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2, true);
            }
            ctx.clip('evenodd');
            drawGraphForTheme(oldTheme);
            ctx.restore();
        }

        if (rx > 0 && ry > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
            ctx.clip();
            drawGraphForTheme(newTheme);
            ctx.restore();
        }
    }

    function renderFrame() {
        if (!width || !height) return;

        if (themeWaveState?.active) {
            drawWaveFrame();
            return;
        }

        ctx.clearRect(0, 0, width, height);
        drawGraphForTheme(getActiveTheme());
    }

    function updateColors() {
        const palette = CANVAS_PALETTES[getActiveTheme()];
        config.bg = palette.bg;
        config.colors = palette.particles;

        for (let i = 0; i < particles.length; i++) {
            particles[i].color = config.colors[particles[i].colorIndex % config.colors.length];
        }

        if (isHeroVisible()) {
            renderFrame();
        }
    }

    window.addEventListener('themeChanged', updateColors);
    updateColors();

    // Mouse interaction
    let mouse = { x: -1000, y: -1000, radius: 150 };

    window.addEventListener('mousemove', (e) => {
        // Only track if in top portion of screen
        if (e.clientY < window.innerHeight) {
            mouse.x = e.clientX;
            mouse.y = e.clientY;
        } else {
            mouse.x = -1000;
        }
    });

    function resize() {
        width = canvas.width = window.innerWidth;
        height = canvas.height = window.innerHeight;
        initParticles();
    }

    class Particle {
        constructor() {
            this.x = Math.random() * width;
            this.y = Math.random() * height;
            this.vx = (Math.random() - 0.5) * 1;
            this.vy = (Math.random() - 0.5) * 1;
            this.baseX = this.x;
            this.baseY = this.y;
            this.size = Math.random() * 2 + 1;
            this.colorIndex = Math.floor(Math.random() * config.colors.length);
            this.color = config.colors[this.colorIndex];
            this.density = (Math.random() * 30) + 1;
        }

        draw(paletteColors) {
            const fillColor = paletteColors
                ? paletteColors[this.colorIndex % paletteColors.length]
                : this.color;
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
            ctx.fillStyle = fillColor;
            ctx.fill();
        }

        update() {
            // Flow movement
            this.x += this.vx;
            this.y += this.vy;

            // Boundary wrap
            if (this.x < 0) this.x = width;
            if (this.x > width) this.x = 0;
            if (this.y < 0) this.y = height;
            if (this.y > height) this.y = 0;

            // Mouse interaction
            let dx = mouse.x - this.x;
            let dy = mouse.y - this.y;
            let distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < mouse.radius) {
                // Repel
                let forceDirectionX = dx / distance;
                let forceDirectionY = dy / distance;
                let force = (mouse.radius - distance) / mouse.radius;

                let directionX = forceDirectionX * force * this.density * 0.05;
                let directionY = forceDirectionY * force * this.density * 0.05;

                this.x -= directionX;
                this.y -= directionY;
            }
        }
    }

    function initParticles() {
        particles = [];
        for (let i = 0; i < config.particleCount; i++) {
            particles.push(new Particle());
        }
    }

    function animate() {
        animationId = requestAnimationFrame(animate);

        // Stop animation if hero is out of view
        if (!isHeroVisible()) return;

        for (let i = 0; i < particles.length; i++) {
            particles[i].update();
        }
        renderFrame();
    }

    window.addEventListener('resize', () => {
        clearTimeout(window.resizeTimer);
        window.resizeTimer = setTimeout(resize, 200);
    });

    resize();
    animate();
}

/* --- Peeking Bot --- */
function initPeekingBot() {
    const bot = document.getElementById('peeking-bot');
    const botImage = document.getElementById('peeking-bot-image');
    const chatClose = document.getElementById('chat-close');
    const chatPanel = document.getElementById('chat-panel');
    const chatLauncher = document.getElementById('open-ai-assistant');
    const chatInput = document.getElementById('chat-input');
    const chatSend = document.getElementById('chat-send');
    const chatMessages = document.getElementById('chat-messages');

    if (!bot || !chatPanel) return;

    // Rate-limit countdown state (survives panel open/close)
    let rateLimitCountdownInterval = null;
    let originalPlaceholder = chatInput?.placeholder ?? 'Ask a question...';

    function clearRateLimitCountdown() {
        if (rateLimitCountdownInterval) {
            clearInterval(rateLimitCountdownInterval);
            rateLimitCountdownInterval = null;
        }
    }

    function startRateLimitCountdown(seconds) {
        clearRateLimitCountdown();
        
        if (!chatInput) return;
        
        originalPlaceholder = chatInput.placeholder;
        setChatState(false);
        
        const updatePlaceholder = () => {
            if (seconds <= 0) {
                clearRateLimitCountdown();
                setChatState(true);
                chatInput.placeholder = originalPlaceholder;
                chatInput.focus();
                return;
            }
            const mins = Math.floor(seconds / 60);
            const secs = seconds % 60;
            const timeStr = mins > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : `0:${secs.toString().padStart(2, '0')}`;
            chatInput.placeholder = `You can send another message in ${timeStr}...`;
            seconds--;
        };
        
        updatePlaceholder(); // immediate first render
        rateLimitCountdownInterval = setInterval(updatePlaceholder, 1000);
    }

    function openChat() {
        chatPanel.classList.add('active');
        bot.classList.add('hidden-by-chat');
        document.body.classList.add('chat-open');
        if (chatLauncher) chatLauncher.setAttribute('aria-expanded', 'true');
        if (chatInput) setTimeout(() => chatInput.focus(), 100);
    }

    function closeChat() {
        chatPanel.classList.remove('active');
        bot.classList.remove('hidden-by-chat');
        document.body.classList.remove('chat-open');
        if (chatLauncher) chatLauncher.setAttribute('aria-expanded', 'false');
    }

    botImage.addEventListener('click', openChat);

    botImage.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openChat();
        }
    });

    if (chatClose) {
        chatClose.addEventListener('click', closeChat);
    }

    if (chatLauncher) {
        chatLauncher.addEventListener('click', openChat);
    }

    // Send message on click
    if (chatSend) {
        chatSend.addEventListener('click', handleSendMessage);
    }

    // Send message on Enter
    if (chatInput) {
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                handleSendMessage();
            }
        });
    }

    // Entrance animation
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        bot.classList.add('visible');
    } else {
        setTimeout(() => {
            bot.classList.add('visible');
        }, 600);
    }

    /** Parse Retry-After header (seconds or HTTP-date) and return human-readable suffix. */
    function parseRetryAfter(header) {
        if (!header) return null;
        const seconds = Number(header);
        if (!Number.isNaN(seconds) && seconds > 0) return seconds;
        const date = new Date(header);
        if (!Number.isNaN(date.valueOf())) {
            const diff = Math.ceil((date - Date.now()) / 1000);
            return diff > 0 ? diff : null;
        }
        return null;
    }

    async function handleSendMessage() {
        const message = chatInput.value.trim();
        if (!message) return;

        // 1. Add user message to UI
        appendMessage(message, 'user-message');
        chatInput.value = '';

        // 2. Disable input and button
        setChatState(false);

        // 3. Show typing indicator
        const typingId = showTypingIndicator();

        let isRateLimited = false;

        try {
            // 4. Send to Worker
            const response = await fetch('https://worker-plain-union-782d.vineetgavali24.workers.dev', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message })
            });

            if (response.status === 429) {
                isRateLimited = true;
                const errorData = await response.json().catch(() => null);
                const baseMsg = errorData?.error ?? 'Too many requests. Please slow down and try again shortly.';
                const retryAfterHeader = response.headers.get('Retry-After');
                console.log('[RateLimit] Retry-After header:', retryAfterHeader);
                const seconds = parseRetryAfter(retryAfterHeader);
                console.log('[RateLimit] Parsed seconds:', seconds);
                
                let finalMsg = baseMsg;
                if (seconds) {
                    const mins = Math.floor(seconds / 60);
                    const secs = seconds % 60;
                    if (mins > 0 && secs > 0) {
                        finalMsg = `${baseMsg} (try again in ${mins} minute${mins === 1 ? '' : 's'} ${secs} second${secs === 1 ? '' : 's'})`;
                    } else if (mins > 0) {
                        finalMsg = `${baseMsg} (try again in ${mins} minute${mins === 1 ? '' : 's'})`;
                    } else {
                        finalMsg = `${baseMsg} (try again in ${secs} second${secs === 1 ? '' : 's'})`;
                    }
                } else {
                    // Fallback: show generic message but still start a reasonable countdown
                    finalMsg = `${baseMsg} (try again shortly)`;
                }
                
                removeMessage(typingId);
                appendMessage(finalMsg, 'system-message');
                
                // Start countdown with parsed seconds or default fallback (60s)
                const countdownSeconds = seconds ?? 60;
                startRateLimitCountdown(countdownSeconds);
                return;
            }

            if (!response.ok) {
                throw new Error('Network response was not ok');
            }

            const data = await response.json();
            const reply = data?.reply ?? data?.error ?? "I'm sorry, I couldn't process that response.";
            removeMessage(typingId);
            appendMessage(reply, 'system-message');

        } catch (error) {
            console.error('Chat error:', error);
            removeMessage(typingId);
            appendMessage("Sorry, I'm having trouble connecting right now. Please try again later.", 'system-message');
        } finally {
            if (!isRateLimited) {
                setChatState(true);
                chatInput.focus();
            }
        }
    }

    function appendMessage(text, className, id = null) {
        const msgDiv = document.createElement('div');
        msgDiv.className = `message ${className} message-enter`;

        if (className === 'system-message') {
            // Assistant replies may contain Markdown — parse then sanitize before inserting
            const rawHtml = marked.parse(text);
            const cleanHtml = DOMPurify.sanitize(rawHtml);
            
            // Create temp container to manipulate tables
            const temp = document.createElement('div');
            temp.innerHTML = cleanHtml;
            
            // Wrap each table for containment + responsive labels
            temp.querySelectorAll('table').forEach(table => {
                // 1. Add header labels to cells for mobile card view
                const headers = Array.from(table.querySelectorAll('th')).map(th => th.textContent.trim());
                table.querySelectorAll('tbody td').forEach((td, i) => {
                    const colIndex = i % headers.length;
                    if (headers[colIndex]) td.setAttribute('data-label', headers[colIndex]);
                });
                
                // 2. Wrap in scrolling container
                const wrapper = document.createElement('div');
                wrapper.className = 'chat-table-wrapper';
                table.parentNode.insertBefore(wrapper, table);
                wrapper.appendChild(table);
            });
            
            msgDiv.innerHTML = temp.innerHTML;
        } else {
            // User messages: always plain text, never parsed as HTML/Markdown
            msgDiv.textContent = text;
        }

        if (id) msgDiv.id = id;

        chatMessages.appendChild(msgDiv);
        scrollToBottom();
        return msgDiv;
    }

    function showTypingIndicator() {
        const id = 'typing-' + Date.now();
        const msgDiv = document.createElement('div');
        msgDiv.className = 'message system-message message-enter';
        msgDiv.id = id;

        msgDiv.innerHTML = `
            <div class="typing-indicator">
                <div class="typing-dot"></div>
                <div class="typing-dot"></div>
                <div class="typing-dot"></div>
            </div>
        `;

        chatMessages.appendChild(msgDiv);
        scrollToBottom();
        return id;
    }

    function removeMessage(id) {
        const el = document.getElementById(id);
        if (el) el.remove();
    }

    function scrollToBottom() {
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function setChatState(enabled) {
        chatInput.disabled = !enabled;
        chatSend.disabled = !enabled;
    }
}
