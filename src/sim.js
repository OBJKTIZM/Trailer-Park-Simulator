import * as THREE from 'three';
import { ageable } from './aging.js';
import { rolls } from './seed.js';
import { easeOut, rand, oneShadowDraw } from './util.js';

const SAFETY_LIMIT = 3000; // only a guard against runaway; sinking keeps numbers far below this
const PICKUP_SECONDS = 0.35;

const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spin = new THREE.Quaternion();
const _box = new THREE.Box3();
const _size = new THREE.Vector3();

// One piece of mail or trash. It moves through a queue of "legs" (short scripted
// flights) and then rests until it is picked up - or the sand takes it.
export class Item {
  constructor(source, made, born) {
    this.source = source;
    this.obj = made.obj;
    this.groundY = made.groundY;
    this.lie = made.lie;
    this.size = made.size; // boxes only: { w, h, d }
    this.thick = made.thick; // mail only: room taken in the mailbox stack
    this.wide = made.wide; // mail only: width across the mailbox
    this.parts = made.parts; // sub-objects a source wants to animate itself
    this.footprint = made.footprint; // big things: radius of ground they stand on
    this.hoverScale = made.hoverScale ?? 1.15;
    this.sinkDepth = made.sinkDepth ?? made.groundY * 2 + 0.03; // how far down before it is out of sight
    this.obj.userData.item = this;
    // Rough radius of ground it covers however it lands (measured before it is scaled).
    this.footR = 0.45 * Math.max(..._box.setFromObject(made.obj).getSize(_size).toArray());

    this.born = born;
    this.where = 'inside'; // 'inside' the container/pile, or loose on the 'ground'
    this.state = 'moving'; // 'moving' | 'resting' | 'picked' | 'gone'
    this.home = new THREE.Vector3(); // resting place inside the container
    this.homeQuat = new THREE.Quaternion();
    this.jitter = [Math.random(), Math.random(), Math.random()];
    this.legs = [];
    this.leg = null;
    this.scale = 1;
    this.hover = false;
    this.sinking = false;
    this.sunk = 0; // metres swallowed by the sand so far
    this.age = 0; // 0 fresh .. 1 fully weathered
    this.aging = null;
    this.lying = false; // at rest, as far as its weathering knows
  }

  // leg: { to, quat, dur, arc?, spin?, ease?, grow?, onDone? }
  pushLeg(leg) {
    this.legs.push(leg);
    if (this.state === 'resting') this.state = 'moving';
  }

  startPickup() {
    this.state = 'picked';
    this.legs.length = 0;
    this.leg = null;
    this.t = 0;
    this.y0 = this.obj.position.y;
    this.s0 = this.scale;
  }

  update(animDt, realDt) {
    const obj = this.obj;

    if (this.state === 'picked') {
      this.t += realDt;
      const e = Math.min(1, this.t / PICKUP_SECONDS);
      obj.position.y = this.y0 + 0.55 * easeOut(e);
      obj.rotation.y += realDt * 9;
      obj.scale.setScalar(Math.max(0.0001, this.s0 * (1 - e * e)));
      if (e >= 1) this.state = 'gone';
      return;
    }

    if (this.state === 'moving') {
      if (!this.leg) {
        this.leg = this.legs.shift();
        if (!this.leg) {
          this.state = 'resting';
        } else {
          this.leg.t = 0;
          this.leg.p0 = obj.position.clone();
          this.leg.q0 = obj.quaternion.clone();
          this.leg.axis = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
        }
      }
      const leg = this.leg;
      if (leg) {
        leg.t += animDt;
        const e = Math.min(1, leg.t / leg.dur);
        const k = leg.ease ? leg.ease(e) : e;
        obj.position.lerpVectors(leg.p0, leg.to, k);
        if (leg.arc) obj.position.y += leg.arc * 4 * e * (1 - e);
        obj.quaternion.slerpQuaternions(leg.q0, leg.quat, k);
        if (leg.spin) {
          // Whole turns that unwind to zero, so the item lands exactly on leg.quat.
          _spin.setFromAxisAngle(leg.axis, leg.spin * Math.PI * 2 * (1 - k));
          obj.quaternion.multiply(_spin);
        }
        if (leg.grow) this.scale = easeOut(Math.min(1, e * 2.5));
        if (e >= 1) {
          this.leg = null;
          if (!this.legs.length) this.state = 'resting';
          leg.onDone?.();
        }
      }
    }

    obj.scale.setScalar(Math.max(0.0001, this.scale * (this.hover ? this.hoverScale : 1)));
  }
}

// A source describes one stream of stuff and where it ends up:
//   { name, interval, make(),
//     capacity | isFull(item)     when the container stops taking more
//     slot(i, item, pos, quat)    world-space resting place for the i-th item inside
//     arrive(item, i)             queue the flight into that place
//     spill(item, n)?             queue the flight to the ground once full; without
//                                 it, nothing more arrives while full
//     compact: 'shift' | 'swap'   how the rest close up when one is removed
//     canSink()?                  when given, nothing starts to sink until it says so
//     softCap, sinkPool, sinkSeconds
//                                 past softCap items in sinkPool ('ground' or 'inside'),
//                                 the oldest are slowly swallowed by the sand
//     aging, ageSeconds, ageRate(item)?
//                                 how its items weather (see aging.js), how long that
//                                 takes, and anything that slows it down
//     onRemove(item)?, onReset()? bookkeeping hooks }
// sim.onSwallowed(item) is called when the sand finishes taking something.
export class Sim {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.sources = [];
    this.items = [];
    this.picked = 0;
    this.time = 0;
  }

  addSource(config) {
    const source = {
      compact: 'shift',
      capacity: Infinity,
      sinkPool: 'ground',
      sinkSeconds: 30,
      ...config,
      inside: [],
      ground: [],
      made: 0, // how many it has made so far
      timer: config.interval * (config.firstAfter ?? 0.4),
    };
    this.sources.push(source);
    return source;
  }

  update(simDt, animDt, realDt) {
    this.time += simDt;
    for (const s of this.sources) {
      s.timer -= simDt;
      while (s.timer <= 0) {
        this.spawn(s);
        s.timer += s.interval * rolls(`${s.name} timing`, () => rand(0.4, 1.6));
      }
      this.sink(s, simDt);
    }

    let anyGone = false;
    for (const item of this.items) {
      item.update(animDt, realDt);
      if (item.aging && simDt > 0) {
        const s = item.source;
        item.age = Math.min(1, item.age + (simDt * (s.ageRate ? s.ageRate(item) : 1)) / s.ageSeconds);
        item.aging.age.value = item.age;
      }
      if (item.aging?.rest) {
        // The weathering layer goes by how a thing lies, once it has come to lie.
        if (item.state === 'resting' && !item.lying) item.aging.rest();
        item.lying = item.state === 'resting';
        item.aging.update(animDt);
      }
      if (item.state === 'gone') {
        this.group.remove(item.obj);
        item.aging?.dispose();
        anyGone = true;
      }
    }
    if (anyGone) this.items = this.items.filter((item) => item.state !== 'gone');
  }

  spawn(s) {
    if (this.items.length >= SAFETY_LIMIT) return;
    if (!s.spill && !s.isFull && s.inside.length >= s.capacity) return;
    const { item, name } = this.make(s, s.make);
    const full = s.isFull ? s.isFull(item) : s.inside.length >= s.capacity;
    if (full && !s.spill) return;
    this.wear(item, name);

    item.scale = 0;
    item.obj.scale.setScalar(0.0001);
    rolls('shadow copies', () => oneShadowDraw(item.obj)); // three names what it makes with random numbers
    this.group.add(item.obj);
    this.items.push(item);

    rolls(`${name} placed`, () => {
      if (!full) {
        const i = s.inside.length;
        s.inside.push(item);
        s.slot(i, item, item.home, item.homeQuat);
        s.arrive(item, i);
      } else {
        item.where = 'ground';
        s.ground.push(item);
        s.spill(item, s.ground.length);
      }
    }, true);
  }

  // Each thing is made, worn and placed on random numbers of its own (see seed.js), so
  // in a repeatable yard a change to one of those does not change the others.
  make(s, make) {
    const name = `${s.name} ${s.made++}`;
    const made = rolls(`${name} made`, make, true);
    const item = rolls(name, () => new Item(s, made, this.time), true);
    item.ageWarp = made.ageWarp;
    return { item, name };
  }

  wear(item, name) {
    const s = item.source;
    if (s.aging) item.aging = rolls(`${name} worn`, () => ageable(item.obj, s.aging, item.ageWarp), true);
  }

  // Put a new item from `s` straight on the ground, skipping its container.
  // `place(item)` must position it and queue its flight. `shown` skips the usual
  // growing-in, for things that are revealed some other way.
  // `make` overrides what the source would normally produce.
  drop(s, place, shown = false, make = s.make) {
    if (this.items.length >= SAFETY_LIMIT) return null;
    const { item, name } = this.make(s, make);
    this.wear(item, name);
    item.where = 'ground';
    item.scale = shown ? 1 : 0;
    item.obj.scale.setScalar(shown ? 1 : 0.0001);
    rolls('shadow copies', () => oneShadowDraw(item.obj)); // three names what it makes with random numbers
    this.group.add(item.obj);
    this.items.push(item);
    s.ground.push(item);
    rolls(`${name} placed`, () => place(item), true);
    return item;
  }

  // Take an item out of its source's lists and let the rest close up.
  detach(item) {
    const s = item.source;
    const list = item.where === 'inside' ? s.inside : s.ground;
    const i = list.indexOf(item);
    if (i >= 0) {
      if (item.where === 'inside' && s.compact === 'swap') {
        // The topmost item drops into the hole.
        const last = list.pop();
        if (last !== item) list[i] = last;
      } else {
        list.splice(i, 1);
      }
    }
    s.onRemove?.(item);
    if (item.where === 'inside') this.relayout(s);
  }

  // The player removes an item. Whatever was resting on it settles into the gap.
  pick(item) {
    if (item.state === 'picked' || item.state === 'gone') return false;
    this.detach(item);
    item.startPickup();
    this.picked++;
    return true;
  }

  relayout(s) {
    s.inside.forEach((item, i) => {
      s.slot(i, item, _pos, _quat);
      if (item.home.distanceToSquared(_pos) < 1e-10) return;
      // Legs already heading home hold a reference to these, so they retarget for free.
      item.home.copy(_pos);
      item.homeQuat.copy(_quat);
      if (item.state === 'resting') {
        item.pushLeg({ to: item.home, quat: item.homeQuat, dur: 0.3, ease: easeOut });
      }
    });
  }

  // Past its soft cap, a source's oldest resting items sink out of sight, slowly
  // enough that it is hard to catch them at it.
  sink(s, dt) {
    if (!s.softCap || dt <= 0) return;
    const inside = s.sinkPool === 'inside';
    const pool = inside ? s.inside : s.ground;

    // Items marked `exempt` look after their own turnover and are not counted here.
    let sinking = 0;
    let counted = 0;
    for (const item of pool) {
      if (item.sinking) sinking++;
      if (!item.exempt) counted++;
    }
    const allowed = !s.canSink || s.canSink();
    for (let excess = counted - s.softCap - sinking; allowed && excess > 0; excess--) {
      let oldest = null;
      for (const item of pool) {
        if (!item.sinking && !item.exempt && item.state === 'resting' && (!oldest || item.born < oldest.born)) oldest = item;
      }
      if (!oldest) break;
      oldest.sinking = true;
      oldest.y0 = oldest.obj.position.y;
      sinking++;
    }
    if (!sinking) return;

    const swallowed = [];
    for (const item of pool) {
      if (!item.sinking) continue;
      item.sunk += (dt * item.sinkDepth) / s.sinkSeconds;
      if (item.sunk >= item.sinkDepth) swallowed.push(item);
      else if (!inside && item.state === 'resting') item.obj.position.y = item.y0 - item.sunk;
    }

    if (inside) {
      // Piles ride down with whatever is sinking beneath them: no tweens, just follow.
      s.inside.forEach((item, i) => {
        s.slot(i, item, item.home, item.homeQuat);
        if (item.state === 'resting') item.obj.position.copy(item.home);
      });
    }
    for (const item of swallowed) {
      this.onSwallowed?.(item);
      this.detach(item);
      item.state = 'gone';
    }
  }

  reset() {
    for (const item of this.items) {
      this.group.remove(item.obj);
      item.aging?.dispose();
    }
    this.items = [];
    this.picked = 0;
    this.time = 0;
    for (const s of this.sources) {
      s.inside = [];
      s.ground = [];
      s.timer = s.interval * (s.firstAfter ?? 0.4);
      s.onReset?.();
    }
  }
}
