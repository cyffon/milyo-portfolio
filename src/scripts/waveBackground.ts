import {
	AmbientLight, BufferGeometry, DirectionalLight, Mesh, MeshBasicMaterial,
	MeshLambertMaterial, OrthographicCamera, PlaneGeometry, Points,
	PointsMaterial, Scene, WebGLRenderer,
} from 'three';

export function startWaves(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
	const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
	const scene = new Scene();
	const camera = new OrthographicCamera(-1, 1, 6, -6, 0.1, 60);
	const light = new DirectionalLight(0xffffff, 2.2);
	light.position.set(-4, 2, 5);
	scene.add(light, new AmbientLight(0xffffff, 1.3));

	const surface = new Mesh(new PlaneGeometry(), new MeshLambertMaterial({
		color: 0xb6d9f4, flatShading: true, transparent: true, opacity: 0.35, depthWrite: false,
	}));
	const lines = new Mesh(surface.geometry, new MeshBasicMaterial({
		color: 0x78aed6, wireframe: true, transparent: true, opacity: 0.42, depthWrite: false,
	}));
	const dots = new Points(new BufferGeometry(), new PointsMaterial({
		color: 0xeaa6c4, size: 3, transparent: true, opacity: 0.9,
	}));
	lines.renderOrder = 1;
	dots.renderOrder = 2;
	scene.add(surface, lines, dots);

	const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
	const pointer = { x: 0, y: 0 };
	let time = 0;
	let lastFrame = 0;
	let frame = 0;
	let visible = false;

	function resize() {
		const { clientWidth: width, clientHeight: height } = canvas;
		if (!width || !height) return;
		const mobile = width < 768;
		renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1 : 1.5));
		renderer.setSize(width, height, false);

		// カメラを傾けても画面端まで波が届くよう、平面を広めに取る。
		const halfWidth = 6 * width / height;
		camera.left = -halfWidth;
		camera.right = halfWidth;
		camera.updateProjectionMatrix();

		const columns = Math.ceil(width / (mobile ? 48 : 64)) + 6;
		const geometry = new PlaneGeometry(halfWidth * 2 + 6, 26, columns, mobile ? 22 : 32);
		surface.geometry.dispose();
		surface.geometry = lines.geometry = geometry;

		// 同じ座標を参照し、一部の頂点だけをピンクの点として描画する。
		const positions = geometry.getAttribute('position');
		const accents: number[] = [];
		for (let i = 0; i < positions.count; i++) {
			if (Math.sin(i * 78.23) > 0.97) accents.push(i);
		}
		dots.geometry.dispose();
		dots.geometry = new BufferGeometry().setAttribute('position', positions).setIndex(accents);
		refresh();
	}

	function draw() {
		const positions = surface.geometry.getAttribute('position');
		for (let i = 0; i < positions.count; i++) {
			const x = positions.getX(i);
			const y = positions.getY(i);
			positions.setZ(i,
				0.85 * Math.sin(0.78 * y + 0.38 * x + time) +
				0.55 * Math.cos(0.92 * x - 0.22 * y - 0.6 * time) +
				0.25 * Math.sin(1.1 * y - 0.7 * x + 0.8 * time)
			);
		}
		positions.needsUpdate = true;
		camera.position.set(pointer.x, -10 + pointer.y, 9);
		camera.lookAt(0, 0, 0);
		renderer.render(scene, camera);
	}

	function animate(now: number) {
		frame = requestAnimationFrame(animate);
		const elapsed = now - lastFrame;
		if (elapsed < 1000 / 30 - 1) return;
		lastFrame = now;
		time += Math.min(elapsed, 100) * 0.0005;
		draw();
	}

	function refresh() {
		cancelAnimationFrame(frame);
		if (!visible || document.hidden || context.isContextLost()) return;
		draw();
		lastFrame = performance.now();
		if (!reducedMotion.matches) frame = requestAnimationFrame(animate);
	}

	window.addEventListener('pointermove', (event) => {
		if (event.pointerType !== 'mouse' || reducedMotion.matches) return;
		pointer.x = (event.clientX / innerWidth - 0.5) * 0.8;
		pointer.y = (event.clientY / innerHeight - 0.5) * 0.5;
	});
	new ResizeObserver(resize).observe(canvas);
	new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		refresh();
	}).observe(canvas);
	document.addEventListener('visibilitychange', refresh);
	reducedMotion.addEventListener('change', refresh);
	canvas.addEventListener('webglcontextlost', refresh);
	canvas.addEventListener('webglcontextrestored', refresh);
}
