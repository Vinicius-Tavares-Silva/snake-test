import * as THREE from 'three';
import { GRID } from './game.js';

const HALF = (GRID - 1) / 2;
const BEAD_GAP = 0.1;
const BODY_RADIUS = 0.36;
const BODY_Y = 0.36;
const TAIL_TAPER = 2.4;
const MAX_BEADS = Math.ceil((GRID * GRID) / BEAD_GAP) + 1;
const PARTICLES = 48;

const COLORS = {
  sky: '#a9def0',
  grassLight: '#93d35c',
  grassDark: '#83c64e',
  hedge: '#3f8f45',
  soil: '#a8693f',
  soilDark: '#8a5231',
  body: '#4a37c9',
  stripe: '#ffd23f',
  dead: '#8f8aa8',
  apple: '#ee3a3a',
  gold: '#ffc21a',
};

const up = new THREE.Vector3(0, 1, 0);
const clamp01 = (v) => Math.min(1, Math.max(0, v));

export class Scene {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.reducedMotion = reducedMotion;
    this.time = 0;
    this.shake = 0;
    this.deadness = 0;
    this.gulps = [];

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(COLORS.sky);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
    this.cameraHome = new THREE.Vector3();

    this.addLights();
    this.addIsland();
    this.addClouds();
    this.addSnake();
    this.addFood();
    this.addParticles();
    this.resize();
  }

  addLights() {
    this.scene.add(new THREE.HemisphereLight('#eaf8ff', '#8fae62', 2));
    const sun = new THREE.DirectionalLight('#fff0cf', 2.6);
    sun.position.set(-9, 18, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    const extent = GRID * 0.8;
    Object.assign(sun.shadow.camera, {
      left: -extent, right: extent, top: extent, bottom: -extent, near: 1, far: 50,
    });
    this.scene.add(sun);
  }

  addIsland() {
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();

    const tiles = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.3, 1),
      new THREE.MeshStandardMaterial({ roughness: 1 }),
      GRID * GRID,
    );
    for (let i = 0; i < GRID * GRID; i++) {
      const x = i % GRID;
      const z = Math.floor(i / GRID);
      tiles.setMatrixAt(i, matrix.makeTranslation(x - HALF, -0.15, z - HALF));
      tiles.setColorAt(i, color.set((x + z) % 2 ? COLORS.grassDark : COLORS.grassLight));
    }
    tiles.receiveShadow = true;
    this.scene.add(tiles);

    const layer = (size, height, y, hex) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size, height, size),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 1 }),
      );
      mesh.position.y = y;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    layer(GRID + 2.2, 0.5, -0.36, COLORS.grassDark);
    layer(GRID + 2, 1, -1.1, COLORS.soil);
    layer(GRID + 1.2, 0.9, -2, COLORS.soilDark);

    // Cerca viva: mostra onde fica a parede.
    const spots = [];
    const edge = HALF + 1;
    for (let i = -edge; i < edge; i += 0.8) {
      spots.push([i, -edge], [edge, i], [-i, edge], [-edge, -i]);
    }
    const hedge = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.5, 2),
      new THREE.MeshStandardMaterial({ roughness: 1 }),
      spots.length,
    );
    const rotation = new THREE.Quaternion();
    spots.forEach(([x, z], i) => {
      const vary = Math.sin(i * 12.9898) * 0.5 + 0.5;
      const scale = 0.86 + vary * 0.24;
      rotation.setFromAxisAngle(up, vary * 6);
      matrix.compose(
        new THREE.Vector3(x, 0.1, z), rotation, new THREE.Vector3(scale, scale, scale),
      );
      hedge.setMatrixAt(i, matrix);
      hedge.setColorAt(i, color.set(COLORS.hedge).offsetHSL(0, 0, (vary - 0.5) * 0.07));
    });
    hedge.castShadow = true;
    hedge.receiveShadow = true;
    this.scene.add(hedge);
  }

  addClouds() {
    const material = new THREE.MeshStandardMaterial({
      color: '#ffffff', roughness: 1, emissive: '#cfeaf5', emissiveIntensity: 0.35,
    });
    const geometry = new THREE.SphereGeometry(1, 20, 14);
    this.clouds = [[-15, -8, -9, 1.5], [14, -9, -12, 1.9], [16, -8, 7, 1.4], [-14, -9, 9, 1.7]].map(
      ([x, y, z, size]) => {
        const cloud = new THREE.Group();
        for (const [px, py, r] of [[-1.1, 0, 0.8], [0, 0.25, 1.1], [1.2, 0, 0.85]]) {
          const puff = new THREE.Mesh(geometry, material);
          puff.position.set(px, py, 0);
          puff.scale.setScalar(r);
          cloud.add(puff);
        }
        cloud.position.set(x, y, z);
        cloud.scale.setScalar(size);
        cloud.userData.x = x;
        this.scene.add(cloud);
        return cloud;
      },
    );
  }

  addSnake() {
    this.bodyMaterial = new THREE.MeshStandardMaterial({ roughness: 0.45 });
    this.body = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 16, 12), this.bodyMaterial, MAX_BEADS,
    );
    this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.body.setColorAt(0, new THREE.Color());
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.body.frustumCulled = false;
    this.scene.add(this.body);

    this.headMaterial = new THREE.MeshStandardMaterial({ color: COLORS.body, roughness: 0.45 });
    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 });
    const black = new THREE.MeshStandardMaterial({ color: '#1a1433', roughness: 0.2 });
    const red = new THREE.MeshStandardMaterial({ color: COLORS.apple, roughness: 0.6 });
    const ball = new THREE.SphereGeometry(1, 24, 18);

    this.head = new THREE.Group();
    const add = (geometry, material, position, scale) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.scale.set(...scale);
      mesh.castShadow = true;
      this.head.add(mesh);
      return mesh;
    };
    add(ball, this.headMaterial, [0, 0.04, 0.02], [0.47, 0.41, 0.52]);
    this.eyes = [-1, 1].map((side) => {
      add(ball, white, [side * 0.25, 0.35, 0.16], [0.165, 0.175, 0.165]);
      return add(ball, black, [side * 0.27, 0.41, 0.25], [0.09, 0.1, 0.09]);
    });
    this.tongue = add(new THREE.BoxGeometry(1, 1, 1), red, [0, -0.04, 0.6], [0.09, 0.03, 0.4]);
    this.scene.add(this.head);
  }

  addFood() {
    this.food = new THREE.Group();
    this.appleMaterial = new THREE.MeshStandardMaterial({ roughness: 0.3 });
    const apple = new THREE.Mesh(new THREE.SphereGeometry(0.36, 28, 20), this.appleMaterial);
    apple.scale.y = 0.9;
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.04, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: '#6b4226' }),
    );
    stem.position.y = 0.4;
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 14, 10),
      new THREE.MeshStandardMaterial({ color: '#2f8a3a' }),
    );
    leaf.scale.set(1, 0.25, 0.5);
    leaf.position.set(0.13, 0.45, 0);
    leaf.rotation.z = 0.4;
    for (const mesh of [apple, stem, leaf]) {
      mesh.castShadow = true;
      this.food.add(mesh);
    }
    this.scene.add(this.food);
  }

  addParticles() {
    this.particles = Array.from({ length: PARTICLES }, () => ({
      life: 0, position: new THREE.Vector3(), velocity: new THREE.Vector3(),
    }));
    this.nextParticle = 0;
    this.particleMesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(0.11, 0),
      new THREE.MeshStandardMaterial({ roughness: 0.6 }),
      PARTICLES,
    );
    this.particleMesh.setColorAt(0, new THREE.Color());
    this.particleMesh.frustumCulled = false;
    this.scene.add(this.particleMesh);
  }

  /** Afasta a câmera até o tabuleiro caber na tela, em pé ou deitada. */
  resize() {
    const width = this.canvas.clientWidth || 1;
    const height = this.canvas.clientHeight || 1;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();

    // Em pé, a visão mais de cima aproveita melhor a altura da tela.
    const angle = THREE.MathUtils.degToRad(width < height ? 74 : 58);
    const edge = HALF + 1.6;
    const corners = [-edge, edge].flatMap((x) =>
      [-edge, edge].map((z) => new THREE.Vector3(x, 0.4, z)));
    // Em telas estreitas o placar fica em cima do tabuleiro, então reserva espaço.
    const top = width < height ? 0.7 : 0.94;
    const point = new THREE.Vector3();
    for (let distance = 18; distance < 120; distance += 0.5) {
      this.cameraHome.set(0, Math.sin(angle) * distance, Math.cos(angle) * distance);
      this.camera.position.copy(this.cameraHome);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateMatrixWorld();
      const fits = corners.every((corner) => {
        point.copy(corner).project(this.camera);
        return Math.abs(point.x) < 0.97 && point.y < top && point.y > -0.94;
      });
      if (fits) break;
    }
  }

  reset() {
    this.deadness = 0;
    this.shake = 0;
    this.gulps = [];
  }

  onEat(cell, golden) {
    this.gulps.push(0);
    this.burst(cell, golden ? COLORS.gold : COLORS.apple, golden ? 20 : 10);
  }

  onDie() {
    this.shake = this.reducedMotion ? 0 : 1;
  }

  burst(cell, hex, count) {
    if (this.reducedMotion) return;
    const color = new THREE.Color(hex);
    for (let i = 0; i < count; i++) {
      const index = this.nextParticle;
      this.nextParticle = (index + 1) % PARTICLES;
      const particle = this.particles[index];
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 2.5;
      particle.life = 1;
      particle.position.set(cell.x - HALF, 0.4, cell.z - HALF);
      particle.velocity.set(Math.cos(angle) * speed, 3 + Math.random() * 3, Math.sin(angle) * speed);
      this.particleMesh.setColorAt(index, color);
    }
    this.particleMesh.instanceColor.needsUpdate = true;
  }

  /** progress: de 0 a 1, quanto do passo atual já foi percorrido. */
  render(game, { progress, dead, delta }) {
    this.time += delta;
    this.deadness = dead ? Math.min(1, this.deadness + delta * 3) : 0;
    this.updateSnake(game, progress, delta);
    this.updateFood(game.food);
    this.updateParticles(delta);
    this.updateCamera(delta);
    this.renderer.render(this.scene, this.camera);
  }

  updateSnake({ snake, previousTail, direction }, progress, delta) {
    // Caminho da cabeça ao rabo. As pontas deslizam, o meio segue as casas.
    const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
    const path = [
      lerp(snake[1], snake[0], progress),
      ...snake.slice(1),
      lerp(previousTail, snake.at(-1), progress),
    ];

    const starts = [0];
    for (let i = 1; i < path.length; i++) {
      starts.push(starts[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z));
    }
    const length = starts.at(-1);
    const at = (distance) => {
      const d = Math.min(length, Math.max(0, distance));
      let i = 1;
      while (i < path.length - 1 && starts[i] < d) i++;
      const span = starts[i] - starts[i - 1];
      return lerp(path[i - 1], path[i], span ? (d - starts[i - 1]) / span : 0);
    };
    // A média de pontos vizinhos arredonda as curvas.
    const smooth = (d) => {
      const reach = Math.min(0.35, d, length - d);
      const a = at(d - reach);
      const b = at(d);
      const c = at(d + reach);
      return { x: (a.x + b.x + c.x) / 3, z: (a.z + b.z + c.z) / 3 };
    };

    this.gulps = this.gulps.map((g) => g + delta * 11).filter((g) => g < length + 1);

    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    const base = new THREE.Color(COLORS.body);
    const stripe = new THREE.Color(COLORS.stripe);
    const grey = new THREE.Color(COLORS.dead);
    const squash = 1 - this.deadness * 0.3;
    const count = Math.min(MAX_BEADS, Math.floor(length / BEAD_GAP) + 1);
    for (let i = 0; i < count; i++) {
      const d = i * BEAD_GAP;
      const point = smooth(d);
      const taper = 0.32 + 0.68 * Math.sqrt(clamp01((length - d) / TAIL_TAPER));
      const bulge = this.gulps.reduce((sum, g) => sum + Math.exp(-((d - g) ** 2) * 5), 0);
      const radius = BODY_RADIUS * taper * (1 + Math.min(bulge, 1) * 0.35);
      matrix.makeScale(radius, radius * squash, radius);
      matrix.setPosition(point.x - HALF, BODY_Y * taper * squash, point.z - HALF);
      this.body.setMatrixAt(i, matrix);
      color.copy(d > 0.6 && d % 1.28 < 0.4 ? stripe : base).lerp(grey, this.deadness * 0.8);
      this.body.setColorAt(i, color);
    }
    this.body.count = count;
    this.body.instanceMatrix.needsUpdate = true;
    this.body.instanceColor.needsUpdate = true;

    const nose = path[0];
    this.head.position.set(nose.x - HALF, 0.4 * squash, nose.z - HALF);
    this.head.scale.y = squash;
    const target = Math.atan2(direction.x, direction.z);
    const turn = Math.atan2(
      Math.sin(target - this.head.rotation.y), Math.cos(target - this.head.rotation.y),
    );
    this.head.rotation.y += turn * (1 - Math.exp(-delta * 24));
    this.headMaterial.color.set(COLORS.body).lerp(grey, this.deadness * 0.8);
    for (const eye of this.eyes) eye.scale.y = 0.1 * (1 - this.deadness * 0.8);
    this.tongue.visible = this.deadness > 0 || Math.sin(this.time * 3) > 0.75;
  }

  updateFood(food) {
    this.food.visible = food !== null;
    if (!food) return;
    if (this.currentFood !== food) {
      this.currentFood = food;
      this.foodBorn = this.time;
    }
    const pop = clamp01((this.time - this.foodBorn) / 0.25);
    const scale = (1 - (1 - pop) ** 3) * (food.golden ? 1.15 : 1);
    const bob = this.reducedMotion ? 0 : Math.sin(this.time * 3.5) * 0.06;
    this.appleMaterial.color.set(food.golden ? COLORS.gold : COLORS.apple);
    this.food.position.set(food.x - HALF, 0.42 + bob, food.z - HALF);
    this.food.scale.setScalar(Math.max(0.001, scale));
    this.food.rotation.y = this.reducedMotion ? 0 : this.time * 1.2;
  }

  updateParticles(delta) {
    const matrix = new THREE.Matrix4();
    this.particles.forEach((particle, i) => {
      particle.life = Math.max(0, particle.life - delta * 1.7);
      particle.velocity.y -= 14 * delta;
      particle.position.addScaledVector(particle.velocity, delta);
      if (particle.position.y < 0.08) {
        particle.position.y = 0.08;
        particle.velocity.multiplyScalar(0.4).setY(0);
      }
      matrix.makeScale(particle.life, particle.life, particle.life);
      matrix.setPosition(particle.position);
      this.particleMesh.setMatrixAt(i, matrix);
    });
    this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  updateCamera(delta) {
    this.shake = Math.max(0, this.shake - delta * 2.4);
    const force = this.shake ** 2 * 0.5;
    this.camera.position.copy(this.cameraHome);
    this.camera.position.x += Math.sin(this.time * 71) * force;
    this.camera.position.y += Math.cos(this.time * 83) * force;
    if (this.reducedMotion) return;
    this.clouds.forEach((cloud, i) => {
      cloud.position.x = cloud.userData.x + Math.sin(this.time * 0.15 + i * 2) * 1.5;
    });
  }
}
