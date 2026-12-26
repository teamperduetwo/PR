import { length } from './exact.js';

/**
 * What each dragon's power does. A power gets the fight, the dragon and its target, and returns
 * false if now is not the moment.
 */
const toward = (from, to) => {
  const away = length(to.x - from.x, to.z - from.z) || 1;
  return { x: (to.x - from.x) / away, z: (to.z - from.z) / away, away };
};

/** Ends just short of the target. */
function leap(fight, self, target, visit) {
  const way = toward(self, target);
  const distance = Math.max(0, way.away - 1.6);
  fight.dash(self, self.x + way.x * distance, self.z + way.z * distance, visit);
  return way;
}

const hit = (fight, self, target, amount, link) =>
  fight.hurt(target, amount * fight.advantage(self, target), self, 'power', link);

const powers = {
  kilnhide(fight, self) {
    const link = fight.ignite(self.x, self.z, 3.6, self);
    for (const enemy of fight.enemiesNear(self, self.x, self.z, 4)) hit(fight, self, enemy, 95, link);
  },
  slagtail(fight, self, target) {
    let link = -1;
    const from = { x: self.x, z: self.z };
    leap(fight, self, target);
    const way = toward(from, self);
    for (let d = 0; d < way.away; d += 1.5) link = fight.ignite(from.x + way.x * d, from.z + way.z * d, 1.1, self);
    hit(fight, self, target, 130, link);
  },
  charrow(fight, self, target) {
    const link = fight.ignite(target.x, target.z, 2.6, self);
    for (const enemy of fight.enemiesNear(self, target.x, target.z, 2.8)) hit(fight, self, enemy, 95, link);
  },
  bellowmaw(fight, self, target) {
    const way = toward(self, target);
    fight.fanFires(self.x + way.x * 4, self.z + way.z * 4, 7, way.x, way.z, self);
    for (let d = 2.5; d <= 8; d += 1.8) fight.ignite(self.x + way.x * d, self.z + way.z * d, 0.8 + d * 0.17, self);
    for (const enemy of fight.enemiesNear(self, self.x + way.x * 5, self.z + way.z * 5, 4)) hit(fight, self, enemy, 70);
  },

  rimeback(fight, self) {
    const link = fight.freeze(self.x, self.z, 5, 9, self);
    for (const enemy of fight.enemiesNear(self, self.x, self.z, 5)) {
      fight.chill(enemy, 3, self, link);
      hit(fight, self, enemy, 60, link);
    }
  },
  hoarfang(fight, self, target) {
    const cold = target.chill > 0;
    leap(fight, self, target);
    hit(fight, self, target, cold ? 230 : 115);
    fight.chill(target, 2, self);
  },
  shardwing(fight, self, target) {
    const link = fight.freeze(target.x, target.z, 3.2, 7, self);
    for (const enemy of fight.enemiesNear(self, target.x, target.z, 3.5)) {
      fight.chill(enemy, 2.5, self, link);
      hit(fight, self, enemy, 95, link);
    }
  },
  palejaw(fight, self, target) {
    const way = toward(self, target);
    let link = -1;
    for (let d = 0; d <= way.away + 2; d += 2) link = Math.max(link, fight.freeze(self.x + way.x * d, self.z + way.z * d, 2.2, 14, self));
    for (const enemy of fight.enemiesNear(self, target.x, target.z, 4)) {
      fight.chill(enemy, 3, self, link);
      hit(fight, self, enemy, 60, link);
    }
    for (const friend of fight.alliesNear(self, self.x, self.z, 9)) friend.fast = Math.max(friend.fast, 2.5);
  },

  thrumback(fight, self) {
    const near = fight.enemiesNear(self, self.x, self.z, 6);
    if (!near.length || self.stored < 120) return false;
    const force = Math.min(170, 60 + self.stored * 0.22);
    self.stored = 0;
    fight.bolt(self, near[0], force, 2);
  },
  coppervane(fight, self, target) {
    fight.bolt(self, target, 150, 2);
  },
  forkwing(fight, self, target) {
    leap(fight, self, target);
    target.stun = Math.max(target.stun, 0.9);
    fight.bolt(self, target, 145 * fight.advantage(self, target), 0);
  },
  galecrest(fight, self, target) {
    const way = toward(self, target);
    fight.fanFires(target.x, target.z, 6, way.x, way.z, self);
    for (const enemy of fight.enemiesNear(self, target.x, target.z, 4.5)) {
      fight.push(enemy, way.x, way.z, 5);
      hit(fight, self, enemy, 65);
    }
    fight.bendWind(way.x, way.z);
    fight.emit('gust', { x: target.x, z: target.z, dx: way.x, dz: way.z });
  },

  cairnback(fight, self, target) {
    const way = toward(self, target);
    fight.plough(self.x + way.x * 3.6, self.z + way.z * 3.6, way.x, way.z, 6, self.clan, 14);
    for (const enemy of fight.enemiesNear(self, self.x + way.x * 3.6, self.z + way.z * 3.6, 3.2)) hit(fight, self, enemy, 85);
    fight.shield(self, 130);
  },
  quernjaw(fight, self) {
    for (const enemy of fight.enemiesNear(self, self.x, self.z, 6)) {
      enemy.taunt = self;
      enemy.tauntTime = 3;
      enemy.target = self;
      hit(fight, self, enemy, 45);
    }
    self.tauntGuard = 3;
    fight.shield(self, 90);
  },
  screehorn(fight, self, target) {
    const way = leap(fight, self, target);
    fight.crackIce(target.x, target.z, 4, self);
    for (const enemy of fight.enemiesNear(self, target.x, target.z, 2.6)) {
      hit(fight, self, enemy, 125);
      fight.push(enemy, way.x, way.z, 3);
    }
  },
  lodeward(fight, self) {
    for (const friend of fight.alliesNear(self, self.x, self.z, 9)) fight.shield(friend, 125);
  },

  fenwallow(fight, self) {
    const link = fight.soak(self.x, self.z, 3.8, 10, self, { flood: true });
    for (const enemy of fight.enemiesNear(self, self.x, self.z, 5)) hit(fight, self, enemy, 65, link);
    fight.heal(self, self.full * 0.07, self);
  },
  millrace(fight, self, target) {
    const from = { x: self.x, z: self.z };
    const way = leap(fight, self, target);
    let link = -1;
    for (let d = 0; d < way.away; d += 2) link = fight.soak(from.x + way.x * d, from.z + way.z * d, 1.6, 7, self, { flood: true });
    hit(fight, self, target, 135, link);
    fight.push(target, way.x, way.z, 2);
  },
  reedlance(fight, self, target) {
    const way = toward(self, target);
    const link = fight.soak(target.x, target.z, 2, 6, self);
    hit(fight, self, target, 150, link);
    fight.push(target, way.x, way.z, 4);
  },
  mistmere(fight, self) {
    const friends = fight.alliesNear(self, self.x, self.z, 11);
    const hurt = friends.reduce((worst, d) => (d.hp / d.full < worst.hp / worst.full ? d : worst), self);
    if (hurt.hp / hurt.full > 0.85) return false;
    fight.soak(hurt.x, hurt.z, 4.5, 7, self);
    for (const friend of friends) {
      if (length(friend.x - hurt.x, friend.z - hurt.z) < 5) {
        fight.heal(friend, 110, self);
        friend.wet = 0; // its own rain doesn't trouble it
      }
    }
  },

  sheafback(fight, self) {
    fight.grow(self.x, self.z, 4.5, self);
    fight.heal(self, self.full * 0.1, self);
    for (const enemy of fight.enemiesNear(self, self.x, self.z, 3.5)) hit(fight, self, enemy, 55);
  },
  firstdragon(fight, self, target) {
    const way = toward(self, target);
    const along = (way.x * fight.wind.x + way.z * fight.wind.z) * fight.gust;
    leap(fight, self, target);
    hit(fight, self, target, along > 0.4 ? 195 : 130);
  },
  briarhorn(fight, self, target) {
    target.root = Math.max(target.root, 2.5);
    hit(fight, self, target, 125);
    fight.emit('snare', { dragon: target.index });
  },
  fallowmane(fight, self) {
    const friends = fight.alliesNear(self, self.x, self.z, 11);
    const hurt = friends.reduce((worst, d) => (d.hp / d.full < worst.hp / worst.full ? d : worst), self);
    if (hurt.hp / hurt.full > 0.85) return false;
    fight.heal(hurt, 170, self);
    fight.grow(hurt.x, hurt.z, 2.6, self);
  },
};

export function usePower(fight, self, target) {
  return powers[self.kind.id](fight, self, target) !== false;
}
