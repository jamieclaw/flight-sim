// controls.js — keyboard input + flight physics.
// Coordinate system: forward = +Z (nose), right = +X, up = +Y.
import * as THREE from 'three';

export class FlightController {
  constructor() {
    this.keys = {};
    window.addEventListener('keydown', e => { this.keys[e.code] = true; });
    window.addEventListener('keyup',   e => { this.keys[e.code] = false; });

    // state
    this.throttle = 0.0;        // 0..1
    this.velocity = new THREE.Vector3(0, 0, 0); // world-space m/s-ish
    this.angularRates = { pitch: 0, roll: 0, yaw: 0 }; // body-frame rad/s

    // tunables (will be overridden per aircraft)
    this.specs = { maxThrottleSpeed: 500, stallSpeed: 120, maxAlt: 40000, mass: 1.0 };

    // initial spawn — on runway, nose pointed +Z, slightly raised
    this.position = new THREE.Vector3(0, 4, -250);
    this.quaternion = new THREE.Quaternion();

    this.crashed = false;
  }

  setSpecs(specs) { this.specs = { ...this.specs, ...specs }; }

  reset() {
    this.position.set(0, 4, -250);
    this.quaternion.identity();
    this.velocity.set(0, 0, 0);
    this.angularRates = { pitch: 0, roll: 0, yaw: 0 };
    this.throttle = 0;
    this.crashed = false;
  }

  update(dt) {
    const k = this.keys;
    const m = this.specs.mass || 1.0;

    // --- input → angular rate targets ---
    const pitchInput = (k.KeyS ? 1 : 0) - (k.KeyW ? 1 : 0);
    const rollInput  = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    const yawInput   = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0);

    // smoothly approach target rates (heavier mass = sluggish)
    const responsiveness = 1.6 / m;
    const targetPitch = pitchInput * 0.9;
    const targetRoll  = rollInput  * 1.4;
    const targetYaw   = yawInput   * 0.5;
    this.angularRates.pitch += (targetPitch - this.angularRates.pitch) * Math.min(1, responsiveness * dt);
    this.angularRates.roll  += (targetRoll  - this.angularRates.roll)  * Math.min(1, responsiveness * dt);
    this.angularRates.yaw   += (targetYaw   - this.angularRates.yaw)   * Math.min(1, responsiveness * dt);

    // --- throttle ---
    if (k.ArrowUp)   this.throttle = Math.min(1, this.throttle + dt * 0.4);
    if (k.ArrowDown) this.throttle = Math.max(0, this.throttle - dt * 0.4);

    // --- apply rotations in body frame ---
    const qDelta = new THREE.Quaternion();
    const euler = new THREE.Euler(
      this.angularRates.pitch * dt,
      this.angularRates.yaw   * dt,
      this.angularRates.roll  * dt,
      'YXZ'
    );
    qDelta.setFromEuler(euler);
    this.quaternion.multiply(qDelta);
    this.quaternion.normalize();

    // --- forces ---
    // forward direction in world space
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(this.quaternion);
    const up      = new THREE.Vector3(0, 1, 0).applyQuaternion(this.quaternion);

    const speed = this.velocity.length();

    // thrust (along forward)
    const maxThrust = (this.specs.maxThrottleSpeed / 5) / m; // tuned arbitrary
    const thrust = forward.clone().multiplyScalar(this.throttle * maxThrust);

    // drag (opposite velocity, ~v²)
    const drag = this.velocity.clone().multiplyScalar(-0.0009 * speed);

    // gravity
    const gravity = new THREE.Vector3(0, -9.8, 0);

    // lift (along body-up, proportional to forward speed²)
    const forwardSpeed = this.velocity.dot(forward);
    const liftMag = forwardSpeed * forwardSpeed * 0.0011;
    const lift = up.clone().multiplyScalar(liftMag);

    // sum
    const accel = new THREE.Vector3()
      .add(thrust).add(drag).add(gravity).add(lift);

    this.velocity.addScaledVector(accel, dt);
    this.position.addScaledVector(this.velocity, dt);

    // --- ground collision (very simple) ---
    if (this.position.y < 3) {
      this.position.y = 3;
      // bounce-dampen vertical
      if (this.velocity.y < 0) {
        // crash if hitting hard
        if (this.velocity.y < -25 || Math.abs(forwardSpeed) > 250) {
          this.crashed = true;
        }
        this.velocity.y *= -0.2;
      }
      // friction on ground
      this.velocity.x *= 0.985;
      this.velocity.z *= 0.985;
    }

    // soft world bounds — turn back gently
    const limit = 2800;
    if (Math.abs(this.position.x) > limit) this.position.x = Math.sign(this.position.x) * limit;
    if (Math.abs(this.position.z) > limit) this.position.z = Math.sign(this.position.z) * limit;

    return {
      speedKts: Math.round(speed * 1.94),
      altFt: Math.max(0, Math.round(this.position.y * 3.28)),
      headingDeg: this._headingDeg(forward),
      throttle: this.throttle,
      forward, up,
    };
  }

  _headingDeg(fwd) {
    // project to XZ plane, measure from +Z
    const a = Math.atan2(fwd.x, fwd.z) * 180 / Math.PI;
    return Math.round(((a % 360) + 360) % 360);
  }
}
