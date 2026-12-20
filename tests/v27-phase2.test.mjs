import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {resolveShieldHit, bossPhaseForHp, pendingBossPhases} from '../dist/gameplay.js';
import {buildBow, updateBow} from '../dist/archery.js';

test('V27 Phase 2: Guard forged shield blocks body steel shots, bypasses head/leg, and shatters on Kritika or Vajra', () => {
  const guard = { kind: 'guard', shieldHp: 3 };

  // Normal steel body shot is blocked and chips shield HP
  const b1 = resolveShieldHit(guard, 'body', 'steel', false, false);
  assert.equal(b1.blocked, true);
  assert.equal(b1.shattered, false);
  assert.equal(b1.remaining, 2);

  // Headshot and leg shot bypass the shield completely
  assert.equal(resolveShieldHit(guard, 'head', 'steel', false, false).blocked, false);
  assert.equal(resolveShieldHit(guard, 'leg', 'steel', false, false).blocked, false);

  // Indra Vajra or Kritika Perfect-Draw shatters shield immediately
  const vajra = resolveShieldHit(guard, 'body', 'vajra', false, false);
  assert.equal(vajra.blocked, false);
  assert.equal(vajra.shattered, true);
  assert.equal(vajra.remaining, 0);

  const kritika = resolveShieldHit(guard, 'body', 'steel', true, false);
  assert.equal(kritika.shattered, true);
  assert.equal(kritika.remaining, 0);

  // Last chip breaks shield
  const lastChip = resolveShieldHit({ kind: 'guard', shieldHp: 1 }, 'body', 'steel', false, false);
  assert.equal(lastChip.blocked, false);
  assert.equal(lastChip.shattered, true);
  assert.equal(lastChip.remaining, 0);

  // Non-guard enemies never block
  assert.equal(resolveShieldHit({ kind: 'scout', shieldHp: 0 }, 'body', 'steel').blocked, false);
});

test('V27 Phase 2: bossPhaseForHp transitions cleanly across 3 Obsidian King phases', () => {
  assert.equal(bossPhaseForHp(30, 30), 1);
  assert.equal(bossPhaseForHp(21, 30), 1);
  assert.equal(bossPhaseForHp(19, 30), 2);
  assert.equal(bossPhaseForHp(10, 30), 2);
  assert.equal(bossPhaseForHp(9, 30), 3);
  assert.equal(bossPhaseForHp(1, 30), 3);
  assert.equal(bossPhaseForHp(0, 0), 1);
});

test('V27 Phase 2: Mythic bow limb charge runes brighten proportionally with draw charge', () => {
  const bow = buildBow(new T.PerspectiveCamera());
  assert.ok(bow.runeMat);
  assert.equal(bow.runeBeads.length, 6);
  updateBow(bow, 0, true);
  const restGlow = bow.runeMat.emissiveIntensity;
  updateBow(bow, 1, true);
  const fullGlow = bow.runeMat.emissiveIntensity;
  assert.ok(fullGlow > restGlow * 5, `expected full-draw rune glow (${fullGlow}) >> rest (${restGlow})`);
});

test('boss phase progression includes crossed thresholds and never repeats or summons after death',()=>{
 const boss={kind:'boss',hp:8,maxHp:30,bossPhase:1};
 assert.deepEqual(pendingBossPhases(boss),[2,3]);
 boss.bossPhase=2;assert.deepEqual(pendingBossPhases(boss),[3]);
 boss.bossPhase=3;assert.deepEqual(pendingBossPhases(boss),[]);
 boss.hp=25;assert.deepEqual(pendingBossPhases(boss),[]);
 boss.hp=0;boss.bossPhase=1;assert.deepEqual(pendingBossPhases(boss),[]);
 assert.deepEqual(pendingBossPhases({kind:'guard',hp:1,maxHp:30}),[]);
});
