import assert from 'node:assert/strict';
import test from 'node:test';
import { afterMatch, keeperSkill, rankOf } from '../../src/battle/rules/ladder.js';

test('winning climbs and the first ranks never lose points', () => {
  assert.ok(afterMatch(0, 1).points > 0);
  assert.equal(afterMatch(0, 6).points, 0);
  for (let place = 1; place < 6; place += 1) {
    assert.ok(afterMatch(500, place).change >= afterMatch(500, place + 1).change, `place ${place} beats ${place + 1}`);
  }
});

test('a rank that was reached is kept', () => {
  for (let points = 0; points <= 1200; points += 1) {
    assert.ok(rankOf(afterMatch(points, 6).points).rank >= rankOf(points).rank, `at ${points} points`);
  }
});

test('computer clans get better up the ladder, within limits', () => {
  let before = 0;
  for (let points = 0; points <= 2000; points += 50) {
    const skill = keeperSkill(points);
    assert.ok(skill >= before && skill <= 1);
    before = skill;
  }
});
