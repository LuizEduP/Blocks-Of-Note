/* ============================================
   homepage.js — Página inicial
   Changelog, navbar e o cubo 3D do hero
   Dependências: shared/base.css, Three.js, GSAP
   ============================================ */

'use strict';

document.addEventListener('DOMContentLoaded', () => {
    // --- Changelog ---
    const changelogBar = document.getElementById('changelog-bar');
    const overlay = document.getElementById('changelog-overlay');
    const modal = document.getElementById('changelog-modal');
    const closeBtn = document.getElementById('changelog-close');

    function openChangelog() {
        overlay.classList.add('open');
        modal.classList.add('open');
        closeBtn.focus();
    }
    function closeChangelog() {
        overlay.classList.remove('open');
        modal.classList.remove('open');
        changelogBar.focus();
    }

    changelogBar.addEventListener('click', openChangelog);
    closeBtn.addEventListener('click', closeChangelog);
    overlay.addEventListener('click', closeChangelog);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.classList.contains('open')) closeChangelog();
    });

    // --- Navbar ---
    const navbar = document.getElementById('navbar');
    if (navbar) setTimeout(() => navbar.classList.add('visible'), 100);

    // --- Cubo 3D ---
    initHeroCube();
});

/* ============================================
   Cubo 3D — wireframe com células que acendem sob o mouse
   ============================================ */

function initHeroCube() {
    if (typeof THREE === 'undefined') return;

    const container = document.getElementById('hero-cube');
    if (!container) return;

    /** Lê uma variável de cor do tema (sempre hex no theme.js) */
    function themeColor(varName, fallback) {
        const val = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
        return new THREE.Color(/^#[0-9a-f]{6}$/i.test(val) ? val : fallback);
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // --- Cena: fundo transparente, a página mostra a cor do tema ---
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);
    camera.position.z = 7;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    function resize() {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w === 0 || h === 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
    }
    resize();
    window.addEventListener('resize', resize);

    const group = new THREE.Group();
    scene.add(group);

    // 1. Arestas do cubo, na cor de texto discreta do tema
    const size = 5;
    const edgesMaterial = new THREE.LineBasicMaterial({ color: themeColor('--color-text-muted', '#7aaa9b') });
    const wireframeCube = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(size, size, size)), edgesMaterial);
    group.add(wireframeCube);

    // 2. Grade de células invisíveis (12×12×12) que acendem em âmbar
    let accent = themeColor('--color-accent', '#f9bc60');
    const cubes = [];
    const resolution = 12;
    const step = size / resolution;
    const cellGeo = new THREE.BoxGeometry(step * 0.9, step * 0.9, step * 0.9);

    for (let x = 0; x < resolution; x++) {
        for (let y = 0; y < resolution; y++) {
            for (let z = 0; z < resolution; z++) {
                const mesh = new THREE.Mesh(cellGeo, new THREE.MeshBasicMaterial({
                    color: accent,
                    transparent: true,
                    opacity: 0,
                    depthWrite: false,
                    depthTest: false,
                }));
                mesh.visible = false;
                mesh.position.set(
                    x * step - size / 2 + step / 2,
                    y * step - size / 2 + step / 2,
                    z * step - size / 2 + step / 2
                );
                group.add(mesh);
                cubes.push(mesh);
            }
        }
    }

    // O tema muda as variáveis inline do <html>: acompanha as duas cores
    new MutationObserver(() => {
        edgesMaterial.color.copy(themeColor('--color-text-muted', '#7aaa9b'));
        accent = themeColor('--color-accent', '#f9bc60');
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-theme'] });

    // 3. Interação: a célula sob o mouse acende e apaga devagar, deixando um rastro
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let lastHovered = null;

    function fadeOut(mesh) {
        gsap.to(mesh.material, {
            opacity: 0,
            duration: 1.5,
            onComplete: () => { mesh.visible = false; },
        });
    }

    renderer.domElement.addEventListener('mousemove', (event) => {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const hit = raycaster.intersectObjects(cubes)[0];

        if (!hit) {
            if (lastHovered) { fadeOut(lastHovered); lastHovered = null; }
            return;
        }
        const current = hit.object;
        if (lastHovered && lastHovered !== current) fadeOut(lastHovered);

        gsap.killTweensOf(current.material);
        current.visible = true;
        current.material.color.copy(accent);
        current.material.opacity = 0.85;
        lastHovered = current;
    });

    // Mensagem de versão: aparece depois de 5 s com o mouse no cubo
    const cubeMsg = document.getElementById('cube-message');
    let cubeHoverTimer = null;

    renderer.domElement.addEventListener('mouseenter', () => {
        cubeHoverTimer = setTimeout(() => cubeMsg && cubeMsg.classList.add('visible'), 5000);
    });
    renderer.domElement.addEventListener('mouseleave', () => {
        clearTimeout(cubeHoverTimer);
        if (cubeMsg) cubeMsg.classList.remove('visible');
        if (lastHovered) { fadeOut(lastHovered); lastHovered = null; }
    });

    // 4. Rotação lenta (parada para quem pede menos movimento)
    function animate() {
        requestAnimationFrame(animate);
        if (!prefersReducedMotion) {
            group.rotation.x += 0.002;
            group.rotation.y += 0.003;
        }
        renderer.render(scene, camera);
    }
    animate();
}
