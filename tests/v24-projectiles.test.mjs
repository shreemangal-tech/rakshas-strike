import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {buildArrowTrail, buildEnemyProjectile} from '../dist/archery.js';

test('V24 buildArrowTrail creates crossed orthogonal aerodynamic fins trailing along +Z', () => {
  const steelTrail = buildArrowTrail(0xffe08a, false, 1.0);
  assert.ok(steelTrail.group instanceof T.Group);
  assert.equal(steelTrail.fins.length, 2);
  assert.ok(steelTrail.mats.length >= 3);
  const box = new T.Box3().setFromObject(steelTrail.group);
  assert.ok(box.max.z >= 0.9, `expected trailing wake along +Z, got max.z=${box.max.z}`);
  assert.ok(box.min.z >= -0.05, `trail should stay behind arrow tip, got min.z=${box.min.z}`);
  // Two fins must be orthogonal (one horizontal XZ, one vertical YZ) both trailing along +Z
  steelTrail.group.updateMatrixWorld(true);
  const finABox = new T.Box3().setFromObject(steelTrail.fins[0]);
  const finBBox = new T.Box3().setFromObject(steelTrail.fins[1]);
  const finASize = finABox.getSize(new T.Vector3());
  const finBSize = finBBox.getSize(new T.Vector3());
  assert.ok(finASize.z >= 0.9 && finASize.x > 0.05 && finASize.y < 0.01, `finA should be horizontal along +Z, got ${finASize.toArray()}`);
  assert.ok(finBSize.z >= 0.9 && finBSize.y > 0.05 && finBSize.x < 0.01, `finB should be vertical along +Z, got ${finBSize.toArray()}`);
});

test('V24 buildEnemyProjectile builds distinct weapon-matched 3D silhouettes for all 4 archetypes', () => {
  const kinds = [
    { kind: 'scout', label: 'VENOM ARROW', minWidth: 0.12 },
    { kind: 'warrior', label: 'FIRE SPEAR', minWidth: 0.20 },
    { kind: 'guard', label: 'TRISHUL', minWidth: 0.28 },
    { kind: 'boss', label: 'HELLFIRE TRISHUL', minWidth: 0.36 },
  ];
  const meshCounts = {};
  for (const spec of kinds) {
    const proj = buildEnemyProjectile(spec.kind);
    assert.equal(proj.label, spec.label);
    assert.ok(proj.group instanceof T.Group);
    assert.ok(proj.spinGroup instanceof T.Group);
    assert.ok(proj.halo instanceof T.Group);
    assert.ok(proj.wake instanceof T.Group);
    assert.ok(proj.mats.length >= 5);

    let meshes = 0;
    proj.spinGroup.traverse(o => { if (o.isMesh) meshes++; });
    meshCounts[spec.kind] = meshes;
    assert.ok(meshes >= 5, `${spec.kind} projectile should have detailed forged weapon geometry, got ${meshes}`);

    // Verify local -Z nose forward and +Z trailing shaft/wake
    const spinBox = new T.Box3().setFromObject(proj.spinGroup);
    assert.ok(spinBox.min.z < -0.15, `${spec.kind} nose should point along -Z, got min.z=${spinBox.min.z}`);
    assert.ok(spinBox.max.z > 0.75, `${spec.kind} shaft should trail along +Z, got max.z=${spinBox.max.z}`);
    const width = spinBox.max.x - spinBox.min.x;
    assert.ok(width >= spec.minWidth, `${spec.kind} silhouette width ${width.toFixed(3)} should be >= ${spec.minWidth}`);
    // Verify crossed wake planes both trail along +Z (one horizontal XZ, one vertical YZ)
    proj.group.updateMatrixWorld(true);
    const wakeSize = new T.Box3().setFromObject(proj.wake).getSize(new T.Vector3());
    assert.ok(wakeSize.z >= 0.9, `${spec.kind} wake should trail along +Z, got z=${wakeSize.z}`);
    assert.ok(Math.abs(wakeSize.x - wakeSize.y) < 0.01, `${spec.kind} crossed wake should have equal X/Y spans, got x=${wakeSize.x}, y=${wakeSize.y}`);
    assert.ok(wakeSize.x >= 0.14 && wakeSize.x <= 0.40, `${spec.kind} wake width should stay sleek, got ${wakeSize.x}`);
  }
  // Boss Maha-Trishul should have more geometry than basic warrior spear
  assert.ok(meshCounts.boss > meshCounts.warrior, 'boss Maha-Trishul should be richer than warrior spear');
});
