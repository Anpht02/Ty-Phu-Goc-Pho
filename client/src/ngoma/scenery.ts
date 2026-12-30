// Procedural, original scenery for the ten "Ngõ Ma" locations. No external model files needed.

import * as THREE from 'three';
import { LOCATIONS } from '../../../shared/ngoma';

/** Circular collider on the ground plane. */
export interface Obstacle {
  x: number;
  z: number;
  r: number;
}

export interface Scenery {
  group: THREE.Group;
  obstacles: Obstacle[];
  /** Per-frame idle animation (swinging bell, drifting boat). */
  animate: (time: number) => void;
}

export const ARENA_HALF = 17;

export const material = (color: number, emissive = 0x000000) => new THREE.MeshLambertMaterial({ color, emissive });

export function addMesh(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  emissive = 0x000000,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material(color, emissive));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cylinder = (top: number, bottom: number, h: number, seg = 10) => new THREE.CylinderGeometry(top, bottom, h, seg);
const sphere = (r: number) => new THREE.SphereGeometry(r, 12, 9);

export function buildScenery(index: number): Scenery {
  const group = new THREE.Group();
  const obstacles: Obstacle[] = [];
  const animations: ((time: number) => void)[] = [];
  const location = LOCATIONS[index];
  const block = (x: number, z: number, r: number) => obstacles.push({ x, z, r });

  const ground = addMesh(group, new THREE.PlaneGeometry(90, 90), 0x3a342e, 0, 0, 0);
  ground.rotation.x = -Math.PI / 2;
  // Paved alley stripe so the player can read their heading.
  const path = addMesh(group, new THREE.PlaneGeometry(4, ARENA_HALF * 2), 0x56493c, 0, 0.01, 0);
  path.rotation.x = -Math.PI / 2;

  // Crumbling boundary walls.
  for (let i = -ARENA_HALF; i <= ARENA_HALF; i += 2.4) {
    const height = 2.2 + Math.abs(Math.sin(i * 1.7)) * 1.2;
    for (const side of [-1, 1]) {
      addMesh(group, box(2.3, height, 0.6), 0x4b403a, i, height / 2, side * (ARENA_HALF + 0.8));
      addMesh(group, box(0.6, height, 2.3), 0x443a36, side * (ARENA_HALF + 0.8), height / 2, i);
    }
  }

  const lantern = (x: number, z: number, y = 2.6, lit = true) => {
    addMesh(group, cylinder(0.05, 0.05, y, 6), 0x2b1d14, x, y / 2, z);
    addMesh(group, sphere(0.32), location.lantern, x, y, z, location.lantern).scale.y = 1.25;
    if (lit) {
      const light = new THREE.PointLight(location.lantern, 28, 14);
      light.position.set(x, y, z);
      group.add(light);
    }
    block(x, z, 0.3);
  };

  const gate = (z: number, color: number) => {
    for (const x of [-3, 3]) {
      addMesh(group, cylinder(0.3, 0.35, 4.6), color, x, 2.3, z);
      block(x, z, 0.5);
    }
    addMesh(group, box(8, 0.5, 0.6), color, 0, 4.6, z);
    addMesh(group, box(6.6, 0.3, 0.4), color, 0, 3.8, z);
  };

  lantern(-4, 8);
  lantern(4, -8);

  switch (index) {
    case 0: // Entrance gate with bamboo clumps.
      gate(10, 0x5c3b22);
      for (const [cx, cz] of [[-9, 2], [9, -3], [-7, -10], [10, 9]]) {
        for (let i = 0; i < 7; i++) {
          const x = cx + Math.cos(i * 2.4) * (0.3 + i * 0.12);
          const z = cz + Math.sin(i * 2.4) * (0.3 + i * 0.12);
          addMesh(group, cylinder(0.09, 0.12, 5 + (i % 3), 6), 0x3f5a2a, x, 2.5 + (i % 3) / 2, z);
        }
        block(cx, cz, 1.2);
      }
      break;

    case 1: // Banyan tree with hanging roots and a small shrine.
      addMesh(group, cylinder(1.3, 2, 6), 0x4a3423, 0, 3, -2);
      block(0, -2, 2.1);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        addMesh(group, sphere(2.1), 0x1f3b1c, Math.cos(a) * 3, 6.6 + (i % 2), -2 + Math.sin(a) * 3);
        addMesh(group, cylinder(0.04, 0.06, 4, 5), 0x6b5236, Math.cos(a) * 2.6, 3.8, -2 + Math.sin(a) * 2.6);
      }
      addMesh(group, box(2.4, 1.6, 1.6), 0x8a2f23, -9, 0.8, -7);
      addMesh(group, new THREE.ConeGeometry(2.1, 1.2, 4), 0x3a1a14, -9, 2.2, -7).rotation.y = Math.PI / 4;
      block(-9, -7, 1.6);
      break;

    case 2: // Old two-storey house with one lit window.
      addMesh(group, box(9, 6, 4), 0x6d5a45, 0, 3, -8);
      addMesh(group, new THREE.ConeGeometry(7, 3, 4), 0x3b231a, 0, 7.5, -8).rotation.y = Math.PI / 4;
      for (const x of [-2.6, 0, 2.6]) {
        for (const y of [1.6, 4.2]) {
          const lit = x === 2.6 && y === 4.2;
          addMesh(group, box(1.1, 1.3, 0.1), 0x0b0b10, x, y, -5.95, lit ? 0xffc54d : 0x000000);
        }
      }
      for (const x of [-3.5, -1, 1.5, 3.5]) block(x, -8, 2.2);
      for (const [x, z] of [[-10, 4], [9, 6]]) {
        addMesh(group, cylinder(0.25, 0.4, 3.4, 7), 0x3b2a1d, x, 1.7, z);
        block(x, z, 0.6);
      }
      break;

    case 3: // Village well.
      addMesh(group, new THREE.TorusGeometry(2, 0.45, 8, 20), 0x6f7a78, 0, 0.55, -3).rotation.x = Math.PI / 2;
      addMesh(group, new THREE.CircleGeometry(1.8, 20), 0x05080a, 0, 0.12, -3).rotation.x = -Math.PI / 2;
      for (const x of [-2.3, 2.3]) addMesh(group, box(0.3, 3.6, 0.3), 0x4a3423, x, 1.8, -3);
      addMesh(group, box(5.6, 0.25, 1.8), 0x3b231a, 0, 3.7, -3);
      block(0, -3, 2.6);
      for (let i = 0; i < 40; i++) {
        const x = Math.sin(i * 12.9) * 14;
        const z = Math.cos(i * 7.3) * 14;
        addMesh(group, new THREE.ConeGeometry(0.12, 1.3, 5), 0x4f6b4a, x, 0.65, z);
      }
      break;

    case 4: // Night market stalls, some still stocked.
      for (let i = 0; i < 8; i++) {
        const x = i % 2 ? 7 : -7;
        const z = -11 + Math.floor(i / 2) * 6.5;
        addMesh(group, box(3, 0.9, 1.6), 0x5a3d28, x, 0.45, z);
        addMesh(group, box(3.4, 0.15, 2.2), [0x7a1f4f, 0x1f4f7a, 0x7a6a1f][i % 3], x, 2.5, z).rotation.z = x > 0 ? -0.12 : 0.12;
        for (const dx of [-1.5, 1.5]) addMesh(group, box(0.12, 2.5, 0.12), 0x2b1d14, x + dx, 1.25, z);
        for (let k = 0; k < 4; k++) addMesh(group, sphere(0.22), 0xc9772f, x - 1 + k * 0.65, 1.05, z);
        block(x, z, 1.7);
      }
      break;

    case 5: // Incense bundles fanned out to dry.
      for (const [x, z] of [[-8, -8], [8, -6], [-9, 4], [8, 8], [0, -9], [-4, 0], [5, 1]]) {
        addMesh(group, cylinder(0.45, 0.45, 0.5), 0x3b231a, x, 0.25, z);
        for (let i = 0; i < 24; i++) {
          const stick = new THREE.Group();
          stick.position.set(x, 0.45, z);
          stick.rotation.set(Math.cos(i * 2.1) * 0.8, 0, Math.sin(i * 2.1) * 0.8);
          addMesh(stick, cylinder(0.025, 0.025, 1.6, 4), 0xc0392b, 0, 0.8, 0, 0x4a0b05);
          group.add(stick);
        }
        block(x, z, 1);
      }
      break;

    case 6: { // Temple with a bell that swings by itself.
      for (const x of [-7, -3.5, 3.5, 7]) {
        addMesh(group, cylinder(0.45, 0.5, 6), 0x5c1f1a, x, 3, -8);
        block(x, -8, 0.7);
      }
      addMesh(group, box(17, 0.6, 4), 0x1c1a24, 0, 6.3, -8);
      addMesh(group, new THREE.ConeGeometry(10, 2.6, 4), 0x15131c, 0, 8, -8).rotation.y = Math.PI / 4;
      const bell = new THREE.Group();
      bell.position.set(0, 6, -4);
      addMesh(bell, cylinder(0.05, 0.05, 1.6, 5), 0x222222, 0, -0.8, 0);
      addMesh(bell, cylinder(0.9, 1.4, 2.2, 16), 0x2a2a33, 0, -2.7, 0, 0x0a0a14);
      addMesh(bell, sphere(0.9), 0x2a2a33, 0, -1.6, 0).scale.y = 0.6;
      group.add(bell);
      animations.push((t) => (bell.rotation.z = Math.sin(t * 1.4) * 0.22));
      break;
    }

    case 7: // Abandoned theatre: stage, curtains, rows of benches.
      addMesh(group, box(14, 1, 5), 0x4a2f22, 0, 0.5, -11);
      for (const x of [-6.2, 6.2]) addMesh(group, box(1.8, 5, 0.6), 0x8c1222, x, 3.5, -12.5);
      addMesh(group, box(14, 1.2, 0.7), 0x8c1222, 0, 6.4, -12.5);
      for (let x = -6; x <= 6; x += 3) block(x, -11, 2.2);
      for (let row = 0; row < 3; row++) {
        for (const x of [-6, 6]) {
          addMesh(group, box(4.5, 0.6, 0.7), 0x3b2a1d, x, 0.45, -3 + row * 3.2);
          block(x - 1.3, -3 + row * 3.2, 1);
          block(x + 1.3, -3 + row * 3.2, 1);
        }
      }
      break;

    case 8: { // Misty ferry landing with an unmanned boat.
      const water = addMesh(group, new THREE.PlaneGeometry(34, 10), 0x123240, 0, 0.03, -12, 0x06151c);
      water.rotation.x = -Math.PI / 2;
      for (let i = 0; i < 9; i++) addMesh(group, box(3, 0.18, 0.7), 0x5a4330, 0, 0.14, -6.4 - i * 0.75);
      const boat = new THREE.Group();
      addMesh(boat, box(5, 0.7, 1.8), 0x3b2a1d, 0, 0.4, 0);
      for (const x of [-2.9, 2.9]) {
        addMesh(boat, new THREE.ConeGeometry(0.9, 1.4, 4), 0x3b2a1d, x, 0.45, 0).rotation.z = x > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
      addMesh(boat, cylinder(0.06, 0.06, 3, 6), 0x2b1d14, 1.4, 2, 0);
      boat.position.set(-4.5, 0, -11);
      group.add(boat);
      animations.push((t) => {
        boat.position.y = Math.sin(t) * 0.12;
        boat.rotation.z = Math.sin(t * 0.7) * 0.05;
      });
      block(-6, -11, 1.8);
      block(-3.5, -11, 1.8);
      break;
    }

    default: // Exit gate at sunrise.
      gate(-7, 0xb8863b);
      addMesh(group, sphere(3), 0xffd27a, 0, 3, -26, 0xffb347);
      lantern(-4, -5, 2.6, false);
      lantern(4, -5, 2.6, false);
  }

  return { group, obstacles, animate: (t) => animations.forEach((fn) => fn(t)) };
}

export function disposeTree(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.geometry.dispose();
      for (const m of Array.isArray(node.material) ? node.material : [node.material]) m.dispose();
    }
    if (node instanceof THREE.PointLight) node.dispose();
  });
}
