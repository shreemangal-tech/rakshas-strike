import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../dist/vendor/three.module.js';
import {buildBow, updateBow, segmentHitsBolt, ballisticDirection, arrowSpeed} from '../dist/archery.js';
import {compileMonster, createMonster, tintMonster} from '../dist/monster3d.js';
import {SoundEngine} from '../dist/audio.js';

const raw = JSON.parse(fs.readFileSync(new URL('../dist/assets/rakshas3d.json', import.meta.url)));
const model = compileMonster(raw);

test('mid-air arrow intercepts incoming enemy energy bolt for parry', () => {
  const boltObj = new T.Mesh(new T.SphereGeometry(0.11, 8, 8), new T.MeshBasicMaterial());
  boltObj.position.set(0, 1.5, -3);
  const bolts = [{ obj: boltObj, amount: 10 }];
  const hit = segmentHitsBolt(new T.Vector3(0, 1.5, 0), new T.Vector3(0, 1.5, -6), bolts);
  assert.ok(hit);
  assert.equal(hit.index, 0);
  const miss = segmentHitsBolt(new T.Vector3(2, 1.5, 0), new T.Vector3(2, 1.5, -6), bolts);
  assert.equal(miss, null);
});

test('full draw ignites molten ember glow on broadhead tip and clears at rest', () => {
  const bow = buildBow(new T.PerspectiveCamera());
  updateBow(bow, 1, true);
  assert.ok(bow.arrow.userData.tipMat.emissiveIntensity > 1.5);
  updateBow(bow, 0, true);
  assert.equal(bow.arrow.userData.tipMat.emissiveIntensity, 0);
});

test('3D monster meshes cast and receive real-time shadows and pulse emissive while charging', () => {
  const actor = createMonster(new T.Scene(), 'boss', model);
  assert.ok(actor.hitMeshes.every(m => m.castShadow && m.receiveShadow));
  tintMonster(actor, 0, 1, 0.9);
  assert.ok(actor.materials[1].emissiveIntensity > 2.5);
});

test('SoundEngine initializes and handles disabled/headless play safely', () => {
  const engine = new SoundEngine();
  engine.setEnabled(false);
  assert.doesNotThrow(() => engine.play('parry', 1));
  assert.doesNotThrow(() => engine.stopAmbience());
});

test('ballisticDirection solves exact parabolic trajectory from arrow tip to crosshair target', () => {
  const start = new T.Vector3(0.18, 1.48, -0.58);
  const g = 1.25;
  for (const [dist, power] of [[8, 1.0], [14, 1.0], [10, 0.35]]) {
    const target = new T.Vector3(0, 1.65, -dist);
    const dir = ballisticDirection(start, target, power, g);
    const speed = arrowSpeed(power);
    const vx = dir.x * speed, vy = dir.y * speed, vz = dir.z * speed;
    const horizDist = Math.hypot(target.x - start.x, target.z - start.z);
    const horizSpeed = Math.hypot(vx, vz);
    const t = horizDist / horizSpeed;
    const landedX = start.x + vx * t;
    const landedY = start.y + vy * t - 0.5 * g * t * t;
    const landedZ = start.z + vz * t;
    const err = Math.hypot(landedX - target.x, landedY - target.y, landedZ - target.z);
    assert.ok(err < 0.05, `Expected landing error < 0.05m for dist=${dist}, power=${power}, got ${err}`);
  }
});

test('3D Rakshas uses 5 physically distinct PBR materials and propagates opacity cleanly', () => {
  const actor = createMonster(new T.Scene(), 'guard', model);
  assert.equal(actor.materials.length, 5);
  const [skin, glow, metal, cloth, bone] = actor.materials;
  assert.equal(skin.metalness, 0);
  assert.ok(skin.roughness >= 0.8);
  assert.ok(metal.metalness >= 0.8);
  assert.ok(cloth.roughness >= 0.9);
  assert.ok(bone.roughness >= 0.45 && bone.roughness <= 0.65);
  assert.ok(glow.emissiveIntensity >= 1.5);
  tintMonster(actor, 0, 0.4, 0);
  assert.ok(actor.materials.every(m => m.transparent && Math.abs(m.opacity - 0.4) < 1e-6));
});

import {ASTRAS, MAX_ASTRA_ENERGY, getAstra, canInvokeAstra, spendAstraEnergy, gainAstraEnergy} from '../dist/astras.js';
import {buildArrow, styleArrowAstra} from '../dist/archery.js';

test('Divya Astras define 5 mythic arrows with Tapasya energy spending and safe fallback', () => {
  assert.equal(ASTRAS.length, 5);
  assert.deepEqual(ASTRAS.map(a => a.id), ['steel', 'agni', 'vayu', 'vajra', 'brahma']);
  assert.equal(canInvokeAstra(100, 'brahma'), true);
  assert.equal(canInvokeAstra(15, 'agni'), false);

  const castAgni = spendAstraEnergy(100, 'agni');
  assert.equal(castAgni.astra.id, 'agni');
  assert.equal(castAgni.energy, 80);
  assert.equal(castAgni.fellBack, false);

  const lowEnergy = spendAstraEnergy(10, 'brahma');
  assert.equal(lowEnergy.astra.id, 'steel');
  assert.equal(lowEnergy.energy, 10);
  assert.equal(lowEnergy.fellBack, true);

  assert.equal(gainAstraEnergy(90, 25), MAX_ASTRA_ENERGY);
});

test('styleArrowAstra illuminates broadhead and sacred mantra aura for elemental Astras', () => {
  const arrow = buildArrow(new T.Scene());
  styleArrowAstra(arrow, getAstra('agni'), 1, 1.2);
  assert.equal(arrow.userData.aura.group.visible, true);
  assert.ok(arrow.userData.tipMat.emissiveIntensity > 3.0);
  assert.equal(arrow.userData.tipMat.emissive.getHex(), getAstra('agni').color);

  styleArrowAstra(arrow, getAstra('vayu'), 1, 2.0);
  assert.equal(arrow.userData.aura.group.visible, true);
  assert.equal(arrow.userData.tipMat.emissive.getHex(), getAstra('vayu').color);

  styleArrowAstra(arrow, getAstra('steel'), 0, 2.5);
  assert.equal(arrow.userData.aura.group.visible, false);
});

test('Vayu Astra high-velocity ballistic trajectory remains accurate', () => {
  const start = new T.Vector3(0.18, 1.48, -0.58);
  const target = new T.Vector3(0, 1.65, -14);
  const vayu = getAstra('vayu');
  const dir = ballisticDirection(start, target, 1.0, 1.25, vayu.speedMult);
  const speed = arrowSpeed(1.0) * vayu.speedMult;
  const t = Math.hypot(target.x - start.x, target.z - start.z) / Math.hypot(dir.x * speed, dir.z * speed);
  const landedY = start.y + dir.y * speed * t - 0.5 * 1.25 * t * t;
  assert.ok(Math.abs(landedY - target.y) < 0.05);
});

test('V11 element-specific 3D arrow VFX activate flames, cyclone rings, lightning tendrils, and solar chakra', () => {
  const arrow = buildArrow(new T.Scene());
  const aura = arrow.userData.aura;

  styleArrowAstra(arrow, getAstra('agni'), 1, 1.0);
  assert.equal(aura.flameGroup.visible, true);
  assert.equal(aura.windGroup.visible, false);
  assert.equal(aura.boltGroup.visible, false);
  assert.equal(aura.chakraGroup.visible, false);

  styleArrowAstra(arrow, getAstra('vayu'), 1, 1.2);
  assert.equal(aura.windGroup.visible, true);
  assert.equal(aura.flameGroup.visible, false);

  styleArrowAstra(arrow, getAstra('vajra'), 1, 1.4);
  assert.equal(aura.boltGroup.visible, true);
  assert.equal(aura.windGroup.visible, false);

  styleArrowAstra(arrow, getAstra('brahma'), 1, 1.6);
  assert.equal(aura.chakraGroup.visible, true);
  assert.equal(aura.flameGroup.visible, true);
});

test('V11 tintMonster applies molten burning ember glow and electric stun surge to Rakshas materials', () => {
  const actor = createMonster(new T.Scene(), 'drone', model);
  tintMonster(actor, 0, 1, 0, { burn: 1, stun: 0 });
  assert.ok(actor.materials[0].emissive.r > 0.7);
  assert.ok(actor.materials[0].emissive.r > actor.materials[0].emissive.b * 4);

  tintMonster(actor, 0, 1, 0, { burn: 0, stun: 1 });
  assert.ok(actor.materials[0].emissive.b > 0.8);
});

test('V11 SoundEngine Mahabharat thundercloud draw loop and thunderclap handle headless play safely', () => {
  const engine = new SoundEngine();
  assert.doesNotThrow(() => engine.startAstraDraw('agni'));
  assert.doesNotThrow(() => engine.updateAstraDraw(0.95));
  assert.doesNotThrow(() => engine.play('thunder_crack', 1));
  assert.doesNotThrow(() => engine.play('burn_crackle', 1));
  assert.doesNotThrow(() => engine.stopAstraDraw());
});

import {DEVA_BOONS, defaultModifiers, applyBoon, pickBoons, detectElementalCombo} from '../dist/boons.js';

test('V12 Deva Boons pick 3 unique blessings and apply gameplay modifiers accurately', () => {
  assert.ok(DEVA_BOONS.length >= 7);
  const cards = pickBoons(3);
  assert.equal(cards.length, 3);
  assert.equal(new Set(cards.map(c => c.id)).size, 3);

  const mods = defaultModifiers();
  const mockRun = { ammo: 8, health: 70 };
  applyBoon(mods, 'agni_wrath', mockRun);
  assert.equal(mods.aoeMult, 1.4);
  assert.equal(mods.burnBonusSec, 1.5);

  applyBoon(mods, 'gandiva_quiver', mockRun);
  assert.equal(mods.bonusAmmo, 4);
  assert.equal(mockRun.ammo, 12);

  applyBoon(mods, 'amrita_vitality', mockRun);
  assert.equal(mods.maxHealth, 120);
  assert.equal(mockRun.health, 105);

  applyBoon(mods, 'dhyana_mastery', mockRun);
  assert.ok(mods.dhyanaDrainMult < 0.7);
  assert.equal(mods.bonusCritDamage, 1);
});

test('V12 detectElementalCombo triggers Firestorm, Overload, and Tempest synergies', () => {
  const firestorm = detectElementalCombo('vayu', { burning: true, stunned: false, gale: false });
  assert.equal(firestorm?.id, 'firestorm');
  assert.equal(firestorm?.score, 120);

  const overload1 = detectElementalCombo('vajra', { burning: true, stunned: false, gale: false });
  assert.equal(overload1?.id, 'overload');

  const overload2 = detectElementalCombo('agni', { burning: false, stunned: true, gale: false });
  assert.equal(overload2?.id, 'overload');

  const tempest = detectElementalCombo('vajra', { burning: false, stunned: false, gale: true });
  assert.equal(tempest?.id, 'tempest');

  assert.equal(detectElementalCombo('steel', { burning: true, stunned: true, gale: true }), null);
});

test('V12 SoundEngine 3D HRTF spatial audio and combo/dhyana sounds run safely headless', () => {
  const engine = new SoundEngine();
  assert.doesNotThrow(() => engine.updateListener({ x: 0, y: 1.5, z: 0 }, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 }));
  assert.doesNotThrow(() => engine.playSpatial('growl', { x: -3, y: 1.2, z: -5 }, 1));
  assert.doesNotThrow(() => engine.playSpatial('combo_blast', { x: 2, y: 1.5, z: -6 }, 1));
  assert.doesNotThrow(() => engine.play('dhyana_on', 1));
  assert.doesNotThrow(() => engine.play('boon_pick', 1));
});

import {createVolumetricFireMaterial, createStormSkyMaterial} from '../dist/shaders.js';
import {SelectiveBloomPipeline} from '../dist/bloom.js';

test('V13 createVolumetricFireMaterial builds GLSL FBM fire shader with blackbody uniforms', () => {
  const mat = createVolumetricFireMaterial({ intensity: 1.7, opacity: 0.9 });
  assert.equal(mat.isShaderMaterial, true);
  assert.equal(mat.transparent, true);
  assert.equal(mat.depthWrite, false);
  assert.equal(mat.blending, T.AdditiveBlending);
  assert.equal(mat.uniforms.uIntensity.value, 1.7);
  assert.equal(mat.uniforms.uOpacity.value, 0.9);
  assert.ok(mat.fragmentShader.includes('fbm('));
  mat.dispose();
});

test('V13 createStormSkyMaterial builds Mahabharat storm-cloud sky dome shader with lightning flash', () => {
  const mat = createStormSkyMaterial();
  assert.equal(mat.isShaderMaterial, true);
  assert.equal(mat.side, T.BackSide);
  assert.equal(mat.depthWrite, false);
  assert.equal(mat.uniforms.uStorm.value, 0);
  assert.equal(mat.uniforms.uFlash.value, 0);
  assert.ok(mat.fragmentShader.includes('boltMask'));
  mat.dispose();
});

test('V13 SelectiveBloomPipeline constructs, resizes, renders fallback, and disposes cleanly', () => {
  let directRenders = 0;
  const mockRenderer = { render() { directRenders++; } };
  const bloom = new SelectiveBloomPipeline(mockRenderer, 1280, 720, { strength: 0.65, threshold: 0.75 });
  assert.equal(bloom.strength, 0.65);
  assert.equal(bloom.threshold, 0.75);
  assert.equal(bloom.blurW, 640);
  assert.equal(bloom.blurH, 360);

  bloom.resize(800, 600);
  assert.equal(bloom.blurW, 400);
  assert.equal(bloom.blurH, 300);

  bloom.enabled = false;
  bloom.render({}, {});
  assert.equal(directRenders, 1);

  assert.doesNotThrow(() => bloom.dispose());
});

test('V13 buildArrow uses GLSL volumetric fire shader and styleArrowAstra advances uTime', () => {
  const arrow = buildArrow(new T.Group());
  const aura = arrow.userData.aura;
  assert.equal(aura.flameMat.isShaderMaterial, true);
  styleArrowAstra(arrow, getAstra('agni'), 1, 2.5);
  assert.equal(aura.flameMat.uniforms.uTime.value, 2.5);
  assert.ok(aura.flameMat.uniforms.uOpacity.value > 0.9);
});

test('V14 SelectiveBloomPipeline detects WebGL2 MSAA vs WebGL1 fallback and restores state', () => {
  const gl1Mock = { capabilities: { isWebGL2: false }, extensions: { has: () => false }, toneMapping: 4, toneMappingExposure: 1.25, autoClear: true, getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render() {} };
  const b1 = new SelectiveBloomPipeline(gl1Mock, 800, 600);
  assert.equal(b1.isHDR, false);
  assert.equal(b1.samples, 0);
  assert.equal(b1.sceneRT.texture.type, T.UnsignedByteType);
  assert.equal(b1.compositeMat.uniforms.uExposure.value, 1.25);
  b1.render({}, {});
  assert.equal(gl1Mock.toneMapping, 4);
  b1.dispose();

  const gl2Mock = { capabilities: { isWebGL2: true }, toneMapping: 4, toneMappingExposure: 1.18, autoClear: true, getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render() {} };
  const b2 = new SelectiveBloomPipeline(gl2Mock, 1280, 720);
  assert.equal(b2.isHDR, true);
  assert.equal(b2.samples, 4);
  assert.equal(b2.sceneRT.texture.type, T.HalfFloatType);
  assert.equal(b2.sceneRT.samples, 4);
  b2.dispose();
});

test('V14 buildArrow flame plumes fan cleanly at 60-degree intervals with tips pointing backward along +Z', () => {
  const arrow = buildArrow(new T.Group());
  const plumes = arrow.userData.aura.flamePlumes;
  assert.equal(plumes.length, 3);
  const normals = [];
  for (const p of plumes) {
    assert.equal(p.rotation.order, 'ZXY');
    p.updateMatrixWorld(true);
    const tip = new T.Vector3(0, 1, 0).applyQuaternion(p.quaternion);
    assert.ok(tip.z > 0.99, `Expected flame tip along +Z, got ${tip.toArray()}`);
    normals.push(new T.Vector3(0, 0, 1).applyQuaternion(p.quaternion));
  }
  const dot01 = Math.abs(normals[0].dot(normals[1]));
  const dot12 = Math.abs(normals[1].dot(normals[2]));
  assert.ok(Math.abs(dot01 - 0.5) < 0.02, `Expected 60 deg between planes 0 and 1, got dot=${dot01}`);
  assert.ok(Math.abs(dot12 - 0.5) < 0.02, `Expected 60 deg between planes 1 and 2, got dot=${dot12}`);
});

test('V15 SelectiveBloomPipeline supports fast 1/3-res blurDivisor and custom MSAA sample count', () => {
  const gl2Mock = { capabilities: { isWebGL2: true }, toneMapping: 4, toneMappingExposure: 1.18 };
  const bloom = new SelectiveBloomPipeline(gl2Mock, 1200, 900, { blurDivisor: 3, samples: 2 });
  assert.equal(bloom.blurW, 400);
  assert.equal(bloom.blurH, 300);
  assert.equal(bloom.samples, 2);
  bloom.resize(900, 600);
  assert.equal(bloom.blurW, 300);
  assert.equal(bloom.blurH, 200);
  bloom.dispose();
});
