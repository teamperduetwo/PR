import { MathUtils } from 'three';

const HOUSE_HEIGHT = 8; // to the ridge, for boxes that don't bring their own `height`
const LENS_ROOM = 0.35;
const BIG_ROUND = 1.2; // thinner things, such as young trees, pass in front of the lens instead
const STEPS = 10;

/** Answers where the camera fits: over the ground, and not inside or behind houses and great trees. */
export class CameraSpace {
  constructor(world) {
    this.world = world;
    const { boxes = [], circles = [] } = world.solids ?? {};
    this.boxes = boxes.map((box) => ({
      x: box.x,
      z: box.z,
      cos: Math.cos(box.rotationY),
      sin: Math.sin(box.rotationY),
      halfX: box.halfX + LENS_ROOM,
      halfZ: box.halfZ + LENS_ROOM,
      top: world.heightAt(box.x, box.z) + (box.height ?? HOUSE_HEIGHT) + LENS_ROOM,
    }));
    this.movers = []; // { position, radius, height }: dragons that may walk behind the hero
    this.rounds = circles.filter(([, , radius]) => radius >= BIG_ROUND);
  }

  /** The smallest angle above the horizon at which a camera `distance` behind `from` clears the ground. */
  lowestPitch(from, heading, distance, clearance) {
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    let lowest = -Infinity;
    // The near half is the hero's own ground. Only what is close to the lens can cut into the picture.
    for (let i = STEPS / 2; i <= STEPS; i += 1) {
      const reach = (distance * i) / STEPS;
      const ground = this.world.heightAt(from.x - sin * reach, from.z - cos * reach);
      lowest = Math.max(lowest, Math.atan2(ground + clearance - from.y, reach));
    }
    return lowest;
  }

  /** How steeply the ground ahead rises, in radians. */
  slopeAhead({ x, z }, heading, reach) {
    const there = this.world.heightAt(x + Math.sin(heading) * reach, z + Math.cos(heading) * reach);
    return Math.atan2(there - this.world.heightAt(x, z), reach);
  }

  /** The angle above the horizon from which the camera sees `from` over the back of a dragon between them. */
  pitchOverMovers(from, heading, distance) {
    let highest = -Infinity;
    for (const { position, radius, height } of this.movers) {
      const dx = from.x - position.x;
      const dz = from.z - position.z;
      const behind = dx * Math.sin(heading) + dz * Math.cos(heading);
      const aside = Math.abs(dx * Math.cos(heading) - dz * Math.sin(heading));
      if (behind < radius * 0.5 || behind > distance + radius) continue;
      const pitch = Math.atan2(position.y + height - from.y, Math.max(1, behind - radius * 0.5));
      // Fades out to the side, so the camera sinks gently as the dragon steps clear.
      const inTheWay = 1 - MathUtils.smoothstep(aside, radius, radius * 2);
      highest = Math.max(highest, MathUtils.lerp(-0.2, pitch, inTheWay));
    }
    return highest;
  }

  /** How much of the straight line from `from` to `to` is free, from 0 to 1. */
  freeShare(from, to) {
    let share = 1;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const dz = to.z - from.z;
    for (const box of this.boxes) {
      const x = from.x - box.x;
      const z = from.z - box.z;
      const startX = x * box.cos - z * box.sin;
      const startZ = x * box.sin + z * box.cos;
      const alongX = dx * box.cos - dz * box.sin;
      const alongZ = dx * box.sin + dz * box.cos;
      let enter = -Infinity;
      let leave = Infinity;
      for (const [start, along, low, high] of [
        [startX, alongX, -box.halfX, box.halfX],
        [startZ, alongZ, -box.halfZ, box.halfZ],
        [from.y, dy, -Infinity, box.top],
      ]) {
        if (Math.abs(along) < 1e-6) {
          if (start < low || start > high) enter = Infinity;
          continue;
        }
        const a = (low - start) / along;
        const b = (high - start) / along;
        enter = Math.max(enter, Math.min(a, b));
        leave = Math.min(leave, Math.max(a, b));
      }
      if (enter > 0 && enter < leave) share = Math.min(share, enter);
    }
    const lengthSq = dx * dx + dz * dz;
    if (lengthSq < 1e-6) return share;
    for (const [cx, cz, radius] of this.rounds) {
      const x = from.x - cx;
      const z = from.z - cz;
      const b = x * dx + z * dz;
      const c = x * x + z * z - (radius + LENS_ROOM) ** 2;
      const root = b * b - lengthSq * c;
      if (c <= 0 || b >= 0 || root <= 0) continue;
      share = Math.min(share, (-b - Math.sqrt(root)) / lengthSq);
    }
    return share;
  }
}
