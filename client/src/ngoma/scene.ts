// Real-time layer of "Ngõ Ma": camera, controls, ghosts and pick-ups.

import * as THREE from 'three';
import { LOCATIONS, type Loot, type LootKind } from '../../../shared/ngoma';
import { ARENA_HALF, addMesh, buildScenery, disposeTree, type Scenery } from './scenery';

export interface SceneEvents {
  onHit: () => void;
  onLoot: (id: string) => void;
  onDie: () => void;
  /** Metres to the cursed die, or null once it has been found or there is none. */
  onDistance: (metres: number | null) => void;
}

export interface NgomaScene {
  load: (location: number, loot: Loot[]) => void;
  toggleView: () => void;
  setPaused: (paused: boolean) => void;
  destroy: () => void;
}

interface Ghost {
  body: THREE.Group;
  target: THREE.Vector3;
}

const PLAYER_SPEED = 5;
const GHOST_PATROL_SPEED = 1.4;
const GHOST_CHASE_SPEED = 2.7;
const GHOST_SIGHT = 7.5;
const HIT_COOLDOWN = 2;
const STICK_RADIUS = 45;

const randomSpot = () =>
  new THREE.Vector3((Math.random() * 2 - 1) * (ARENA_HALF - 2), 0, (Math.random() * 2 - 1) * (ARENA_HALF - 2));

function makeGhost(): THREE.Group {
  const ghost = new THREE.Group();
  const skin = new THREE.MeshLambertMaterial({ color: 0xcfe8ff, emissive: 0x33495e, transparent: true, opacity: 0.62 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), skin);
  head.position.y = 1.75;
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.7, 12, 1, true), skin.clone());
  robe.position.y = 0.95;
  ghost.add(head, robe);
  for (const x of [-0.16, 0.16]) addMesh(ghost, new THREE.SphereGeometry(0.07, 8, 6), 0x000000, x, 1.8, 0.41, 0xff2233);
  return ghost;
}

function makeAvatar(): THREE.Group {
  const avatar = new THREE.Group();
  addMesh(avatar, new THREE.CapsuleGeometry(0.32, 0.6, 4, 10), 0x2e86ab, 0, 0.75, 0);
  addMesh(avatar, new THREE.SphereGeometry(0.26, 12, 9), 0xf1c27d, 0, 1.55, 0);
  addMesh(avatar, new THREE.ConeGeometry(0.55, 0.32, 16), 0xe8d9a8, 0, 1.86, 0);
  addMesh(avatar, new THREE.SphereGeometry(0.11, 8, 6), 0xffd27a, 0.45, 0.85, 0.15, 0xffaa33);
  return avatar;
}

function makeDie(): THREE.Group {
  const die = new THREE.Group();
  addMesh(die, new THREE.BoxGeometry(0.7, 0.7, 0.7), 0xc0101a, 0, 0, 0, 0x550008);
  const pip = new THREE.SphereGeometry(0.06, 8, 6);
  const faces: [number, number, number][][] = [
    [[0, 0.36, 0]],
    [[0.36, 0.18, 0.18], [0.36, -0.18, -0.18]],
    [[0.18, 0.18, 0.36], [0, 0, 0.36], [-0.18, -0.18, 0.36]],
  ];
  for (const face of faces) {
    for (const [x, y, z] of face) addMesh(die, pip.clone(), 0xfff4d6, x, y, z, 0x998866);
  }
  const glow = new THREE.PointLight(0xff2a2a, 22, 10);
  glow.position.y = 0.8;
  die.add(glow);
  return die;
}

function makeLoot(kind: LootKind): THREE.Group {
  const item = new THREE.Group();
  if (kind === 'chest') {
    addMesh(item, new THREE.BoxGeometry(0.8, 0.45, 0.55), 0x7a4a21, 0, 0, 0);
    addMesh(item, new THREE.BoxGeometry(0.86, 0.18, 0.6), 0xd4af37, 0, 0.3, 0, 0x3a2a05);
  } else if (kind === 'cage') {
    const bars = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.7, 0.7, 3, 3, 3),
      new THREE.MeshBasicMaterial({ color: 0xd8d8d8, wireframe: true }),
    );
    item.add(bars);
    addMesh(item, new THREE.SphereGeometry(0.2, 10, 8), 0x8ff0c8, 0, -0.1, 0, 0x1f6a50);
  } else {
    addMesh(item, new THREE.BoxGeometry(0.55, 0.7, 0.16), 0x2456c9, 0, 0.1, 0, 0x0a2060);
    addMesh(item, new THREE.BoxGeometry(0.48, 0.64, 0.18), 0xfff4d6, 0.05, 0.1, 0);
  }
  return item;
}

/** Throws when WebGL is unavailable; the caller shows a message instead. */
export function createNgomaScene(host: HTMLElement, events: SceneEvents): NgomaScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 80);
  camera.rotation.order = 'YXZ';
  scene.add(new THREE.HemisphereLight(0x9fb4ff, 0x3a2a20, 1.1));
  const moon = new THREE.DirectionalLight(0xbcd0ff, 0.6);
  moon.position.set(5, 12, 4);
  scene.add(moon);

  const avatar = makeAvatar();
  const carried = new THREE.PointLight(0xffd9a0, 14, 11);
  carried.position.set(0.4, 1.6, 0.3);
  avatar.add(carried);
  scene.add(avatar);

  let scenery: Scenery | null = null;
  const actors = new THREE.Group();
  scene.add(actors);
  let ghosts: Ghost[] = [];
  let die: THREE.Group | null = null;
  let loot: { id: string; mesh: THREE.Group }[] = [];

  let yaw = 0;
  let pitch = 0;
  let thirdPerson = true;
  let paused = true;
  let invulnerable = 0;
  let distanceTimer = 0;

  const keys = new Set<string>();
  const stick = { id: -1, originX: 0, originY: 0, x: 0, y: 0 };
  const look = { id: -1, x: 0, y: 0 };

  const stickElement = document.createElement('div');
  stickElement.className = 'stick';
  const knob = document.createElement('i');
  stickElement.appendChild(knob);
  stickElement.hidden = true;
  host.appendChild(stickElement);

  function load(index: number, items: Loot[]) {
    if (scenery) {
      scene.remove(scenery.group);
      disposeTree(scenery.group);
    }
    disposeTree(actors);
    actors.clear();

    const location = LOCATIONS[index];
    scenery = buildScenery(index);
    scene.add(scenery.group);
    scene.background = new THREE.Color(location.fog);
    scene.fog = new THREE.Fog(location.fog, 9, 40);

    avatar.position.set(0, 0, ARENA_HALF - 6);
    yaw = 0;
    pitch = 0;
    invulnerable = HIT_COOLDOWN;

    ghosts = Array.from({ length: location.ghosts }, () => {
      const body = makeGhost();
      // Never spawn on top of the player.
      do body.position.copy(randomSpot());
      while (body.position.distanceTo(avatar.position) < 14);
      actors.add(body);
      return { body, target: randomSpot() };
    });

    const freeSpot = (minDistance: number) => {
      let spot = randomSpot();
      for (let tries = 0; tries < 60; tries++) {
        spot = randomSpot();
        const clear = scenery!.obstacles.every((o) => Math.hypot(spot.x - o.x, spot.z - o.z) > o.r + 1);
        if (clear && spot.distanceTo(avatar.position) > minDistance) break;
      }
      return spot;
    };

    die = null;
    if (location.ghosts > 0) {
      die = makeDie();
      die.position.copy(freeSpot(18)).setY(1);
      actors.add(die);
    }
    loot = items
      .filter((item) => !item.taken)
      .map((item) => {
        const mesh = makeLoot(item.kind);
        mesh.position.copy(freeSpot(6)).setY(0.7);
        actors.add(mesh);
        return { id: item.id, mesh };
      });
    events.onDistance(die ? Math.round(flatDistance(die.position)) : null);
  }

  const flatDistance = (p: THREE.Vector3) => Math.hypot(p.x - avatar.position.x, p.z - avatar.position.z);

  function move(dt: number) {
    const turn = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0);
    yaw += turn * dt * 2.2;

    const down = (...codes: string[]) => (codes.some((c) => keys.has(c)) ? 1 : 0);
    let ahead = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') - stick.y;
    let side = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + stick.x;
    const length = Math.hypot(ahead, side);
    if (length < 0.05) return;
    if (length > 1) {
      ahead /= length;
      side /= length;
    }

    const dx = (-Math.sin(yaw) * ahead + Math.cos(yaw) * side) * PLAYER_SPEED * dt;
    const dz = (-Math.cos(yaw) * ahead - Math.sin(yaw) * side) * PLAYER_SPEED * dt;
    const p = avatar.position;
    p.x += dx;
    p.z += dz;
    avatar.rotation.y = Math.atan2(dx, dz);

    for (const o of scenery!.obstacles) {
      const distance = Math.hypot(p.x - o.x, p.z - o.z);
      const min = o.r + 0.4;
      if (distance < min && distance > 0.0001) {
        p.x = o.x + ((p.x - o.x) / distance) * min;
        p.z = o.z + ((p.z - o.z) / distance) * min;
      }
    }
    p.x = THREE.MathUtils.clamp(p.x, -ARENA_HALF, ARENA_HALF);
    p.z = THREE.MathUtils.clamp(p.z, -ARENA_HALF, ARENA_HALF);
  }

  function haunt(dt: number, time: number) {
    invulnerable = Math.max(0, invulnerable - dt);
    ghosts.forEach((ghost, i) => {
      const position = ghost.body.position;
      const chasing = invulnerable <= 0 && flatDistance(position) < GHOST_SIGHT;
      const goal = chasing ? avatar.position : ghost.target;
      const direction = new THREE.Vector3(goal.x - position.x, 0, goal.z - position.z);
      if (!chasing && direction.length() < 0.5) ghost.target = randomSpot();
      direction.normalize().multiplyScalar((chasing ? GHOST_CHASE_SPEED : GHOST_PATROL_SPEED) * dt);
      position.add(direction);
      position.y = 0.15 + Math.sin(time * 2 + i) * 0.15;
      ghost.body.rotation.y = Math.atan2(goal.x - position.x, goal.z - position.z);

      if (invulnerable <= 0 && flatDistance(position) < 1) {
        invulnerable = HIT_COOLDOWN;
        ghost.target = randomSpot();
        events.onHit();
      }
    });
  }

  function collect(dt: number, time: number) {
    if (die) {
      die.rotation.x = time;
      die.rotation.y = time * 1.4;
      die.position.y = 1 + Math.sin(time * 3) * 0.15;
      distanceTimer += dt;
      if (flatDistance(die.position) < 1.4) {
        actors.remove(die);
        disposeTree(die);
        die = null;
        events.onDistance(null);
        events.onDie();
      } else if (distanceTimer > 0.3) {
        distanceTimer = 0;
        events.onDistance(Math.round(flatDistance(die.position)));
      }
    }
    for (const item of [...loot]) {
      item.mesh.rotation.y = time * 1.2;
      if (flatDistance(item.mesh.position) < 1.3) {
        actors.remove(item.mesh);
        disposeTree(item.mesh);
        loot = loot.filter((l) => l !== item);
        events.onLoot(item.id);
      }
    }
  }

  function aim() {
    const { x, z } = avatar.position;
    avatar.visible = true;
    if (thirdPerson) {
      // The camera stays inside the walls and rises when a wall pushes it closer to the player.
      const distance = 5.5;
      const limit = ARENA_HALF + 0.2;
      const cameraX = THREE.MathUtils.clamp(x + Math.sin(yaw) * distance, -limit, limit);
      const cameraZ = THREE.MathUtils.clamp(z + Math.cos(yaw) * distance, -limit, limit);
      const squeezed = distance - Math.hypot(cameraX - x, cameraZ - z);
      camera.position.set(cameraX, 3.6 - pitch * 3 + squeezed * 0.7, cameraZ);
      camera.lookAt(x, 1.3, z);
    } else {
      // Hide the body but keep the carried lantern lit.
      camera.position.set(x, 1.65, z);
      camera.rotation.set(pitch, yaw, 0);
    }
    for (const child of avatar.children) {
      if (child instanceof THREE.Mesh) child.visible = thirdPerson;
    }
  }

  // ---------------- input ----------------

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'KeyC' && !e.repeat) thirdPerson = !thirdPerson;
    keys.add(e.code);
  };
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.code);
  const onBlur = () => keys.clear();

  const onPointerDown = (e: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    renderer.domElement.setPointerCapture(e.pointerId);
    // Touch: left half steers, right half looks. A mouse always looks.
    if (e.pointerType !== 'mouse' && x < rect.width / 2 && stick.id < 0) {
      Object.assign(stick, { id: e.pointerId, originX: x, originY: y, x: 0, y: 0 });
      stickElement.style.left = `${x}px`;
      stickElement.style.top = `${y}px`;
      stickElement.hidden = false;
      knob.style.transform = '';
    } else if (look.id < 0) {
      Object.assign(look, { id: e.pointerId, x: e.clientX, y: e.clientY });
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect();
    if (e.pointerId === stick.id) {
      let dx = e.clientX - rect.left - stick.originX;
      let dy = e.clientY - rect.top - stick.originY;
      const length = Math.hypot(dx, dy);
      if (length > STICK_RADIUS) {
        dx *= STICK_RADIUS / length;
        dy *= STICK_RADIUS / length;
      }
      stick.x = dx / STICK_RADIUS;
      stick.y = dy / STICK_RADIUS;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    } else if (e.pointerId === look.id) {
      yaw -= (e.clientX - look.x) * 0.006;
      pitch = THREE.MathUtils.clamp(pitch - (e.clientY - look.y) * 0.004, -0.6, 0.6);
      look.x = e.clientX;
      look.y = e.clientY;
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerId === stick.id) {
      Object.assign(stick, { id: -1, x: 0, y: 0 });
      stickElement.hidden = true;
    } else if (e.pointerId === look.id) {
      look.id = -1;
    }
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);

  const resize = () => {
    const width = host.clientWidth || 1;
    const height = host.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  let previous = performance.now();
  let elapsed = 0;
  renderer.setAnimationLoop((now) => {
    // Clamp the step so a backgrounded tab does not teleport ghosts into the player.
    const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
    previous = now;
    if (!scenery) return;
    elapsed += dt;
    scenery.animate(elapsed);
    if (!paused) {
      move(dt);
      haunt(dt, elapsed);
      collect(dt, elapsed);
    }
    aim();
    renderer.render(scene, camera);
  });

  return {
    load,
    toggleView: () => {
      thirdPerson = !thirdPerson;
    },
    setPaused: (value) => {
      paused = value;
      if (value) keys.clear();
    },
    destroy: () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      if (scenery) disposeTree(scenery.group);
      disposeTree(actors);
      disposeTree(avatar);
      renderer.dispose();
      canvas.remove();
      stickElement.remove();
    },
  };
}
