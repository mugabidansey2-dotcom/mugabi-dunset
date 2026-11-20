// ═══════════════════════════════════════════════════════════════════════════
// MOTION.JS — Stylized motion layer
// Cursor · split-text reveals · hero choreography · marquee · page curtain
// Self-contained: if anything here fails, the site still works.
// ═══════════════════════════════════════════════════════════════════════════
(function () {
    'use strict';

    const root   = document.documentElement;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const fine   = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const $  = (s, c = document) => c.querySelector(s);
    const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
    const lerp = (a, b, t) => a + (b - a) * t;

    root.classList.add('js');

    // ── Ready gate: wait for the logo loader and (on first visit) the intro ──
    function whenReady(cb) {
        let loaded = document.readyState === 'complete';
        if (!loaded) addEventListener('load', () => { loaded = true; }, { once: true });
        const t = setInterval(() => {
            const ls = $('#loading-screen');
            const io = $('#intro-overlay');
            const loaderGone = !ls || getComputedStyle(ls).display === 'none';
            const introGone  = !io || getComputedStyle(io).display === 'none';
            if (loaded && loaderGone && introGone) { clearInterval(t); cb(); }
        }, 120);
    }

    // ── Helpers ──────────────────────────────────────────────────────────────
    function splitChars(el) {
        const lines = $$('.line', el);
        let c = 0;
        lines.forEach(line => {
            const text = line.textContent.trim();
            line.setAttribute('aria-hidden', 'true');
            line.textContent = '';
            Array.from(text).forEach(ch => {
                const s = document.createElement('span');
                s.className = 'ch';
                s.style.setProperty('--c', c++);
                s.textContent = ch === ' ' ? '\u00A0' : ch;
                line.appendChild(s);
            });
        });
        const sr = document.createElement('span');
        sr.className = 'sr-only';
        sr.textContent = lines.map(l => Array.from(l.children).map(x => x.textContent).join('')).join(' ');
        el.appendChild(sr);
    }

    function splitWords(el) {
        const text = el.textContent.trim().replace(/\s+/g, ' ');
        el.setAttribute('aria-label', text);
        el.innerHTML = '';
        el.classList.add('split');
        text.split(' ').forEach((w, i, arr) => {
            const mask = document.createElement('span');
            mask.className = 'sw';
            mask.setAttribute('aria-hidden', 'true');
            const inner = document.createElement('i');
            inner.style.setProperty('--w', i);
            inner.textContent = w;
            mask.appendChild(inner);
            el.appendChild(mask);
            if (i < arr.length - 1) el.appendChild(document.createTextNode(' '));
        });
    }

    // ── 1. Cursor ────────────────────────────────────────────────────────────
    function initCursor() {
        if (!fine || reduce) return null;
        const dot  = Object.assign(document.createElement('div'), { id: 'cur-dot' });
        const ring = Object.assign(document.createElement('div'), { id: 'cur-ring' });
        const label = document.createElement('span');
        label.textContent = 'View';
        ring.appendChild(label);
        document.body.append(ring, dot);

        let mx = innerWidth / 2, my = innerHeight / 2, rx = mx, ry = my;
        addEventListener('mousemove', e => {
            mx = e.clientX; my = e.clientY;
            dot.style.transform = `translate(${mx}px, ${my}px)`;
            root.classList.add('cur-on');
        }, { passive: true });
        document.addEventListener('mouseleave', () => root.classList.remove('cur-on'));
        document.addEventListener('mouseenter', () => root.classList.add('cur-on'));
        addEventListener('mousedown', () => root.classList.add('cur-down'));
        addEventListener('mouseup',   () => root.classList.remove('cur-down'));

        document.addEventListener('mouseover', e => {
            const t = e.target;
            ring.classList.remove('is-link', 'is-view', 'is-text');
            if (t.closest('input, textarea, select')) ring.classList.add('is-text');
            else if (t.closest('.gal-card, .vc-item')) ring.classList.add('is-view');
            else if (t.closest('a, button, .btn')) ring.classList.add('is-link');
            else if (t.closest('.project-card, .work-card')) ring.classList.add('is-view');
        });

        root.classList.add('has-cursor');
        return () => {
            rx = lerp(rx, mx, .16); ry = lerp(ry, my, .16);
            ring.style.transform = `translate(${rx}px, ${ry}px)`;
        };
    }

    // ── 2. Hero: split name, role ticker, pointer parallax ───────────────────
    function initHero() {
        const hero = $('.hero');
        if (!hero) return null;

        const name = $('.hero-name', hero);
        if (name) {
            splitChars(name);
            // Once the entrance has played, let letters lift on hover without clipping
            whenReady(() => setTimeout(() => name.classList.add('settled'), 2400));
        }

        // Aurora backdrop
        const aurora = document.createElement('div');
        aurora.className = 'aurora';
        aurora.innerHTML = '<i></i><i></i><i></i>';
        hero.prepend(aurora);

        if (!fine || reduce) return null;
        const img = $('.hero-image', hero);
        let tx = 0, ty = 0, cx = 0, cy = 0;
        hero.addEventListener('mousemove', e => {
            const r = hero.getBoundingClientRect();
            tx = (e.clientX - r.left) / r.width  - .5;
            ty = (e.clientY - r.top)  / r.height - .5;
        }, { passive: true });
        hero.addEventListener('mouseleave', () => { tx = 0; ty = 0; });
        return () => {
            cx = lerp(cx, tx, .07); cy = lerp(cy, ty, .07);
            if (img) { img.style.setProperty('--px', cx.toFixed(3)); img.style.setProperty('--py', cy.toFixed(3)); }
        };
    }

    // ── 3. Marquees: drift constantly, surge with scroll speed/direction ─────
    function makeMarquee(m, speed, baseDir, pauseOnHover) {
        const track = $('.marquee-track, .gal-track', m);
        const group = track.firstElementChild;
        const clone = group.cloneNode(true);
        clone.setAttribute('aria-hidden', 'true');
        $$('a', clone).forEach(a => a.tabIndex = -1);
        track.appendChild(clone);
        if (reduce) return null;

        let x = 0, vel = 0, lastY = scrollY, visible = true, dir = baseDir, mul = 1, targetMul = 1;
        new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(m);
        if (pauseOnHover) {
            m.addEventListener('mouseover', e => { targetMul = e.target.closest('.gal-card') ? 0.1 : 1; });
            m.addEventListener('mouseleave', () => { targetMul = 1; });
        }
        return (dt) => {
            const y = scrollY, dy = y - lastY; lastY = y;
            vel = lerp(vel, Math.min(Math.abs(dy), 60), .08);
            if (dy !== 0) dir = dy > 0 ? baseDir : -baseDir;
            mul = lerp(mul, targetMul, .08);
            if (!visible) return;
            const w = group.offsetWidth;
            x += dir * (speed + vel * 14) * mul * dt;
            if (x <= -w) x += w;
            if (x > 0) x -= w;
            track.style.transform = `translate3d(${x}px,0,0)`;
        };
    }
    function initMarquee() {
        const out = [];
        const m = $('.marquee'); if (m) out.push(makeMarquee(m, 55, -1, false));
        const g = $('.gallery'); if (g) out.push(makeMarquee(g, 42, 1, true));
        return out.filter(Boolean);
    }

    // ── 3b. Scroll-driven effects: hero scrub, image parallax, ghost titles ──
    function initScrollFX() {
        const hero = $('.hero');
        const imgs = $$('.reveal-img');
        const ghosts = [];
        [['.about-content', 'About'], ['.projects-content', 'Projects'], ['.contact-content', 'Contact']].forEach(([sel, word]) => {
            const s = $(sel); if (!s) return;
            const g = document.createElement('div');
            g.className = 'ghost'; g.setAttribute('aria-hidden', 'true'); g.textContent = word;
            s.prepend(g); ghosts.push([s, g]);
        });
        if (reduce) return null;
        let lastY = -1;
        return () => {
            const y = scrollY;
            if (y === lastY) return; lastY = y;
            const vh = innerHeight;
            if (hero) hero.style.setProperty('--hs', Math.min(1, y / (hero.offsetHeight * .85)).toFixed(3));
            imgs.forEach(el => {
                const r = el.getBoundingClientRect();
                if (r.bottom < -100 || r.top > vh + 100) return;
                el.style.setProperty('--ip', (((r.top + r.height / 2) - vh / 2) / vh).toFixed(3));
            });
            ghosts.forEach(([s, g]) => {
                const r = s.getBoundingClientRect();
                g.style.setProperty('--gx0', (-60 - (-r.top) * .22).toFixed(1) + 'px');
            });
        };
    }

    // ── 3c. Photo tilt with glare ────────────────────────────────────────────
    function initTilt() {
        if (!fine || reduce) return;
        $$('.about-image').forEach(card => {
            const gl = document.createElement('div'); gl.className = 'glare'; card.appendChild(gl);
            card.addEventListener('mousemove', e => {
                const r = card.getBoundingClientRect();
                const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
                card.style.setProperty('--ry', ((px - .5) * 14).toFixed(2) + 'deg');
                card.style.setProperty('--rx', ((.5 - py) * 14).toFixed(2) + 'deg');
                card.style.setProperty('--gx', (px * 100) + '%');
                card.style.setProperty('--gy', (py * 100) + '%');
            }, { passive: true });
            card.addEventListener('mouseleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
        });
    }

    // ── 3d. Visual Communication gallery lightbox ────────────────────────────
    function initGallery() {
        const dataEl = $('#vc-data');
        const openers = $$('[data-open-gallery]');
        if (!dataEl || !openers.length) return;
        const items = JSON.parse(dataEl.textContent);
        const cats = ['All'].concat(Array.from(new Set(items.map(i => i.cat))));

        const box = document.createElement('div');
        box.className = 'vc'; box.hidden = true;
        box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Visual Communication gallery');
        box.innerHTML = `
            <div class="vc-head">
                <div><h2 class="vc-title">Visual Communication</h2><p class="vc-sub">${items.length} posters and campaign designs</p></div>
                <div class="vc-filters" role="group" aria-label="Filter designs">${cats.map((c, i) => `<button type="button" class="vc-chip" aria-pressed="${i === 0}" data-cat="${c}">${c}</button>`).join('')}</div>
                <button type="button" class="vc-close">Close ✕</button>
            </div>
            <div class="vc-grid">${items.map((it, i) => `<button type="button" class="vc-item" data-i="${i}" data-cat="${it.cat}" aria-label="Open: ${it.cap}"><img src="${it.src}" alt="${it.alt}" width="${it.w}" height="${it.h}" loading="lazy"><span>${it.cap}</span></button>`).join('')}</div>
            <div class="vc-viewer" hidden>
                <button type="button" class="vc-vclose">Back ✕</button>
                <button type="button" class="vc-nav vc-prev" aria-label="Previous design">←</button>
                <figure class="vc-fig"><img alt=""><figcaption></figcaption></figure>
                <button type="button" class="vc-nav vc-next" aria-label="Next design">→</button>
            </div>`;
        document.body.appendChild(box);

        const grid = $('.vc-grid', box), viewer = $('.vc-viewer', box), vImg = $('.vc-fig img', box), vCap = $('.vc-fig figcaption', box);
        const cards = $$('.vc-item', box);
        let current = 0, lastFocus = null, cat = 'All';
        const visible = () => cards.filter(c => !c.hidden);

        function animateIn() {
            let n = 0;
            cards.forEach(c => { c.classList.remove('anim'); if (!c.hidden) c.style.setProperty('--i', Math.min(n++, 10)); });
            void grid.offsetWidth;
            cards.forEach(c => { if (!c.hidden) c.classList.add('anim'); });
        }
        function openBox() {
            lastFocus = document.activeElement;
            box.hidden = false; document.body.classList.add('vc-open');
            box.scrollTop = 0; animateIn();
            requestAnimationFrame(() => { box.classList.add('open'); $('.vc-close', box).focus({ preventScroll: true }); });
        }
        function closeBox() {
            viewer.hidden = true; box.classList.remove('open'); document.body.classList.remove('vc-open');
            setTimeout(() => { box.hidden = true; }, 450);
            if (lastFocus) lastFocus.focus({ preventScroll: true });
        }
        function show(idx) {
            const list = visible(); if (!list.length) return;
            current = (idx + list.length) % list.length;
            const it = items[+list[current].dataset.i];
            vImg.style.animation = 'none'; void vImg.offsetWidth; vImg.style.animation = '';
            vImg.src = it.src; vImg.alt = it.alt;
            vCap.innerHTML = '';
            vCap.append(it.cap);
            const cnt = document.createElement('span'); cnt.className = 'vc-count'; cnt.textContent = `${current + 1} / ${list.length}`; vCap.appendChild(cnt);
            [list[(current + 1) % list.length], list[(current - 1 + list.length) % list.length]].forEach(c => { new Image().src = items[+c.dataset.i].src; });
        }
        function openViewer(card) {
            const list = visible(); viewer.hidden = false; show(list.indexOf(card)); $('.vc-vclose', box).focus({ preventScroll: true });
        }
        function closeViewer() { viewer.hidden = true; const c = visible()[current]; if (c) c.focus({ preventScroll: true }); }

        openers.forEach(b => b.addEventListener('click', openBox));
        $('.vc-close', box).addEventListener('click', closeBox);
        $('.vc-vclose', box).addEventListener('click', closeViewer);
        $('.vc-prev', box).addEventListener('click', () => show(current - 1));
        $('.vc-next', box).addEventListener('click', () => show(current + 1));
        viewer.addEventListener('click', e => { if (e.target === viewer) closeViewer(); });
        grid.addEventListener('click', e => { const c = e.target.closest('.vc-item'); if (c) openViewer(c); });
        $('.vc-filters', box).addEventListener('click', e => {
            const chip = e.target.closest('.vc-chip'); if (!chip) return;
            cat = chip.dataset.cat;
            $$('.vc-chip', box).forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
            cards.forEach(c => { c.hidden = !(cat === 'All' || c.dataset.cat === cat); });
            animateIn();
        });
        document.addEventListener('keydown', e => {
            if (box.hidden) return;
            if (e.key === 'Escape') { viewer.hidden ? closeBox() : closeViewer(); }
            else if (!viewer.hidden && e.key === 'ArrowRight') show(current + 1);
            else if (!viewer.hidden && e.key === 'ArrowLeft') show(current - 1);
            else if (e.key === 'Tab') {                                   // keep focus inside the dialog
                const f = $$('button', viewer.hidden ? box : viewer).filter(b => !b.closest('[hidden]') && b.offsetParent !== null);
                if (!f.length) return;
                const first = f[0], last = f[f.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
        });
        let tx = 0;
        viewer.addEventListener('touchstart', e => { tx = e.changedTouches[0].clientX; }, { passive: true });
        viewer.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) show(current + (dx < 0 ? 1 : -1)); }, { passive: true });
    }

    // ── 4. Scroll reveals ────────────────────────────────────────────────────
    function initReveals() {
        // Headings → masked word rise
        $$('.container > h3, .container > h2:not([data-type-title]), .about-text h3, .contact-form-wrapper h3, .contact-info h3')
            .forEach(splitWords);

        // Stagger groups
        const groups = [
            '.skill-item', '.timeline-item', '.project-card', '.work-card',
            '.collab-card', '.info-item', '.social-follow a'
        ];
        const targets = [];
        groups.forEach(sel => {
            const bySibling = new Map();
            $$(sel).forEach(el => {
                const p = el.parentElement;
                const n = bySibling.get(p) || 0;
                bySibling.set(p, n + 1);
                el.style.setProperty('--i', Math.min(n, 5));
                el.classList.add('reveal');
                targets.push(el);
            });
        });
        $$('.section-intro, .about-text p, .contact-form, .contact-form-wrapper > p, .cta .btn, .whatsapp-note').forEach(el => {
            el.classList.add('reveal'); targets.push(el);
        });
        $$('.about-image, .project-image-wrap').forEach(el => {
            el.classList.add('reveal-img'); targets.push(el);
        });
        $$('.split').forEach(el => targets.push(el));
        const foot = $('.foot-mark');
        if (foot) targets.push(foot);

        const io = new IntersectionObserver(entries => {
            entries.forEach(en => {
                if (!en.isIntersecting) return;
                const el = en.target;
                el.classList.add('in');
                if (el.classList.contains('timeline-item')) el.classList.add('tl-visible');
                io.unobserve(el);
                // Drop the stagger delay afterwards so hover/tilt stays snappy
                if (el.classList.contains('reveal')) {
                    setTimeout(() => el.classList.remove('reveal', 'in'), 1300 + (parseInt(el.style.getPropertyValue('--i')) || 0) * 90);
                }
            });
        }, { threshold: .15, rootMargin: '0px 0px -6% 0px' });
        targets.forEach(el => io.observe(el));
    }

    // ── 5. Card spotlight ────────────────────────────────────────────────────
    function initSpotlight() {
        if (!fine) return;
        $$('.project-card, .skill-item, .collab-card, .contact-form').forEach(card => {
            const s = document.createElement('div');
            s.className = 'spot';
            card.prepend(s);
            card.addEventListener('mousemove', e => {
                const r = card.getBoundingClientRect();
                card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
                card.style.setProperty('--my', (e.clientY - r.top) + 'px');
            }, { passive: true });
        });
    }

    // ── 6. Rolling link text ─────────────────────────────────────────────────
    function initRollText() {
        $$('.nav-links a, a.btn:not(.whatsapp-btn), .link-btn, .social-links a, .social-follow a').forEach(a => {
            if (a.children.length || !a.textContent.trim()) return;
            const t = a.textContent.trim();
            a.setAttribute('aria-label', t);
            a.innerHTML = `<b class="rl" aria-hidden="true"><b>${t}</b><b>${t}</b></b>`;
        });
    }

    // ── 7. Smart navbar ──────────────────────────────────────────────────────
    function initNavbar() {
        const nav = $('.navbar');
        if (!nav) return;
        let last = scrollY, ticking = false;
        addEventListener('scroll', () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(() => {
                const y = scrollY;
                if (y > 140 && y > last + 4)      nav.classList.add('nav-hidden');
                else if (y < last - 4 || y < 140) nav.classList.remove('nav-hidden');
                last = y; ticking = false;
            });
        }, { passive: true });
    }

    // ── 8. Footer wordmark + film grain ──────────────────────────────────────
    function initAtmosphere() {
        const footer = $('footer');
        if (footer) {
            const mark = document.createElement('div');
            mark.className = 'foot-mark';
            mark.setAttribute('aria-hidden', 'true');
            mark.innerHTML = '<span class="line">Mugabi Dunset</span>';
            footer.parentNode.insertBefore(mark, footer);
            splitChars(mark);
            // Scale the wordmark so it always spans the page edge to edge
            const fit = () => {
                const chars = $$('.ch', mark);
                mark.style.fontSize = '';
                const w = chars[chars.length - 1].getBoundingClientRect().right - chars[0].getBoundingClientRect().left;
                const fs = parseFloat(getComputedStyle(mark).fontSize);
                mark.style.fontSize = (fs * (mark.clientWidth * .97) / w).toFixed(1) + 'px';
            };
            fit();
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
            addEventListener('resize', fit);
        }
        if (!reduce) {
            const g = document.createElement('div');
            g.id = 'grain';
            document.body.appendChild(g);
        }
    }

    // ── 9. Page curtain ──────────────────────────────────────────────────────
    function initCurtain() {
        // Entrance: the head script already added .curtain-in if we arrived via a link.
        const lift = () => requestAnimationFrame(() => requestAnimationFrame(() => {
            root.classList.remove('curtain-in');
            sessionStorage.removeItem('curtain');
        }));
        if (root.classList.contains('curtain-in')) {
            if (document.readyState === 'complete') lift(); else addEventListener('load', lift, { once: true });
        }
        addEventListener('pageshow', e => {
            if (e.persisted) root.classList.remove('curtain-in', 'curtain-pre', 'curtain-out');
        });

        if (reduce) return;
        document.addEventListener('click', e => {
            const a = e.target.closest('a[href]');
            if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            if (a.target === '_blank' || a.hasAttribute('download')) return;
            const url = new URL(a.href, location.href);
            if (url.origin !== location.origin) return;
            if (url.pathname === location.pathname) return;          // same page / hash links
            if (!/\.html?$|\/$/.test(url.pathname)) return;
            e.preventDefault();
            sessionStorage.setItem('curtain', '1');
            root.classList.add('curtain-pre');
            void root.offsetWidth;                                   // commit start position
            root.classList.remove('curtain-pre');
            root.classList.add('curtain-out');
            setTimeout(() => { location.href = a.href; }, 650);
        });
    }

    // ── Boot ─────────────────────────────────────────────────────────────────
    function boot() {
        const ticks = [];
        const safe = (fn) => { try { return fn(); } catch (err) { console.warn('[motion]', err); } };

        safe(initAtmosphere);
        safe(initRollText);
        safe(initReveals);
        safe(initSpotlight);
        safe(initNavbar);
        safe(initCurtain);
        safe(initTilt);
        safe(initGallery);
        [safe(initCursor), safe(initHero), safe(initScrollFX)].forEach(t => t && ticks.push(t));
        (safe(initMarquee) || []).forEach(t => ticks.push(t));

        // Shared animation loop
        let prev = performance.now();
        (function loop(now) {
            const dt = Math.min((now - prev) / 1000, .05); prev = now;
            if (!document.hidden) ticks.forEach(t => t(dt));
            requestAnimationFrame(loop);
        })(prev);

        if (reduce) root.classList.add('is-ready');
        else whenReady(() => root.classList.add('is-ready'));
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
})();
