// hud.js — DOM HUD updates.
export class HUD {
  constructor() {
    this.speed   = document.getElementById('speed-val');
    this.alt     = document.getElementById('alt-val');
    this.heading = document.getElementById('heading-val');
    this.thrFill = document.getElementById('throttle-fill');
    this.thrVal  = document.getElementById('throttle-val');
    this.horizon = document.getElementById('horizon');
    this.aircraft = document.getElementById('aircraft-name');
  }

  update(telemetry, planeQuat) {
    this.speed.textContent   = telemetry.speedKts;
    this.alt.textContent     = telemetry.altFt;
    this.heading.textContent = String(telemetry.headingDeg).padStart(3, '0');
    const pct = Math.round(telemetry.throttle * 100);
    this.thrFill.style.width = pct + '%';
    this.thrVal.textContent  = pct + '%';

    // attitude indicator: extract roll & pitch from quaternion
    if (planeQuat) {
      const e = new ___THREE_Euler();
      e.setFromQuaternion(planeQuat, 'ZYX');
      const rollDeg = e.z * 180 / Math.PI;
      const pitchDeg = e.x * 180 / Math.PI;
      this.horizon.style.transform =
        `rotate(${-rollDeg}deg) translateY(${pitchDeg * 1.5}px)`;
    }
  }

  setAircraftName(name) { this.aircraft.textContent = name; }
}

// We need THREE.Euler in HUD update — main.js will inject it to avoid an import cycle.
let ___THREE_Euler = null;
export function injectEuler(EulerClass) { ___THREE_Euler = EulerClass; }
