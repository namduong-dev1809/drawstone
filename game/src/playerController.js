// The climber: a box body walked around the tower by yaw and pitch, with gravity, jumping,
// one-block step-up onto the spiral treads, and collision against the voxels. It also watches the
// drop: how far the fall from the highest point went, and the longest fall of the run so far.
// A jump pressed just before landing (or just after stepping off a ledge) still fires: the input
// waits `jumpBuffer` seconds and the ground state lingers `coyoteTime` seconds.
import { SPRING } from './voxelWorld.js';

const EPSILON = 0.0001;
const GROUND_PROBE = 0.02;

export const PLAYER = {
  halfWidth: 0.3,
  height: 1.78,
  eyeHeight: 1.6,
  walkSpeed: 5.2,
  sprintSpeed: 8.2,
  groundAccel: 34,
  airAccel: 9,
  jumpSpeed: 9,
  gravity: 26,
  terminalSpeed: 40,
  stepHeight: 1.05,
  bounceSpeed: 2.5,
  coyoteTime: 0.1,
  jumpBuffer: 0.1,
  reach: 6,
  lookSpeed: 0.0022,
  pitchLimit: 1.48,
};

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export class PlayerController {
  constructor(world, spawn) {
    this.world = world;
    this.spawn = { ...spawn };
    this.position = { ...spawn };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.yaw = 0;
    this.pitch = -0.12;
    this.grounded = false;
    this.fallPeak = spawn.y;
    this.fallDistance = 0;
    this.bestFall = 0;
    this.lastFall = 0;
    this.landed = 0;
    this.stepped = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.springCooldown = 0;
    this.springBounced = false;
    this.springFall = false;
  }

  reset(spawn = this.spawn) {
    this.spawn = { ...spawn };
    this.position = { ...spawn };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.grounded = false;
    this.fallPeak = spawn.y;
    this.fallDistance = 0;
    this.bestFall = 0;
    this.lastFall = 0;
    this.landed = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.springCooldown = 0;
    this.springBounced = false;
    this.springFall = false;
  }

  /** True when a solid block sits within a hair of the soles. */
  onGround() {
    return this.collides(this.position.x, this.position.y - GROUND_PROBE, this.position.z);
  }

  look(dx, dy) {
    this.yaw -= dx * PLAYER.lookSpeed;
    this.pitch = clamp(this.pitch - dy * PLAYER.lookSpeed, -PLAYER.pitchLimit, PLAYER.pitchLimit);
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;
  }

  /** True when the body's box at this position would overlap a solid block. */
  collides(x, y, z) {
    const { halfWidth, height } = PLAYER;
    const minX = Math.floor(x - halfWidth + EPSILON);
    const maxX = Math.floor(x + halfWidth - EPSILON);
    const minY = Math.floor(y + EPSILON);
    const maxY = Math.floor(y + height - EPSILON);
    const minZ = Math.floor(z - halfWidth + EPSILON);
    const maxZ = Math.floor(z + halfWidth - EPSILON);
    for (let bx = minX; bx <= maxX; bx += 1) {
      for (let by = minY; by <= maxY; by += 1) {
        for (let bz = minZ; bz <= maxZ; bz += 1) {
          if (this.world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  /** Walk along one horizontal axis, stepping up a single block if that is all that blocks the way. */
  moveSideways(axis, amount) {
    if (amount === 0) return;
    const p = this.position;
    const beforeX = p.x;
    const beforeZ = p.z;
    if (axis === 'x') p.x += amount;
    else p.z += amount;

    if (!this.collides(p.x, p.y, p.z)) return;

    // A one-block ledge is a step, not a wall, but only while the climber has a footing.
    if (!this.stepped && this.grounded) {
      const rise = PLAYER.stepHeight;
      if (!this.collides(p.x, p.y + rise, p.z) && !this.collides(beforeX, p.y + rise, beforeZ)) {
        p.y += rise;
        this.stepped = true;
        return;
      }
    }

    p.x = beforeX;
    p.z = beforeZ;
    if (axis === 'x') this.velocity.x = 0;
    else this.velocity.z = 0;
  }

  update(dt, input) {
    this.landed = 0;
    this.springBounced = false;
    this.springCooldown = Math.max(0, this.springCooldown - dt);

    const forward = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
    const strafe = (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0);
    const sprinting = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.walkSpeed;

    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let wishX = -sin * forward + cos * strafe;
    let wishZ = -cos * forward - sin * strafe;
    const wishLength = Math.hypot(wishX, wishZ);
    if (wishLength > 1) {
      wishX /= wishLength;
      wishZ /= wishLength;
    }

    const accel = (this.grounded ? PLAYER.groundAccel : PLAYER.airAccel) * dt;
    const targetX = wishX * speed;
    const targetZ = wishZ * speed;
    this.velocity.x += clamp(targetX - this.velocity.x, -accel, accel);
    this.velocity.z += clamp(targetZ - this.velocity.z, -accel, accel);

    // Remember a jump press for a moment, and keep the ground option alive for a moment after
    // leaving it, so neither edge of a landing loses the input.
    if (input.takePress('Space')) this.jumpBuffer = PLAYER.jumpBuffer;
    this.coyote = this.grounded ? PLAYER.coyoteTime : Math.max(0, this.coyote - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);

    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.velocity.y = PLAYER.jumpSpeed;
      this.grounded = false;
      this.coyote = 0;
      this.jumpBuffer = 0;
      this.fallPeak = this.position.y;
    }

    this.velocity.y = Math.max(this.velocity.y - PLAYER.gravity * dt, -PLAYER.terminalSpeed);

    const wasGrounded = this.grounded;
    this.stepped = false;

    // Small steps, so a fast fall cannot pass through a one-block floor.
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    const slice = dt / steps;
    for (let i = 0; i < steps; i += 1) {
      this.moveSideways('x', this.velocity.x * slice);
      this.moveSideways('z', this.velocity.z * slice);

      const nextY = this.position.y + this.velocity.y * slice;
      if (this.collides(this.position.x, nextY, this.position.z)) {
        // Falling onto a floor: rest exactly on the block that caught the body, so the next
        // sub-step does not hover in the air and read as airborne.
        if (this.velocity.y < 0) this.position.y = Math.floor(nextY + EPSILON) + 1;
        this.velocity.y = 0;
      } else {
        this.position.y = nextY;
      }
    }

    // Stand on the floor only when the soles touch it and the body is not still rising.
    this.grounded = this.velocity.y <= 0 && this.onGround();

    if (this.grounded) {
      if (!wasGrounded) {
        // A landing after a spring bounce is the pad's doing, not a fall: no heart for it.
        const fall = this.springFall ? 0 : Math.max(0, this.fallPeak - this.position.y);
        this.springFall = false;
        this.lastFall = fall;
        this.landed = fall > 0.6 ? fall : 0;
        if (fall > this.bestFall) this.bestFall = fall;
      }
      this.fallPeak = this.position.y;
      this.fallDistance = 0;
    } else {
      if (this.position.y > this.fallPeak) this.fallPeak = this.position.y;
      this.fallDistance = Math.max(0, this.fallPeak - this.position.y);
      if (this.fallDistance > this.bestFall) this.bestFall = this.fallDistance;
    }

    // A spring block under the soles throws the climber back up, much higher than a jump.
    if (this.grounded && this.springCooldown <= 0) {
      const under = this.world.get(
        Math.floor(this.position.x),
        Math.floor(this.position.y - GROUND_PROBE),
        Math.floor(this.position.z),
      );
      if (under === SPRING) {
        this.velocity.y = PLAYER.jumpSpeed * PLAYER.bounceSpeed;
        this.grounded = false;
        this.springCooldown = 0.25;
        this.springBounced = true;
        this.springFall = true;
        this.fallPeak = this.position.y;
      }
    }
  }
}
