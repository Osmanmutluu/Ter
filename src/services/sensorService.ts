/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { SensorTelemetry } from '../types/geophysics';

export type SensorListener = (telemetry: SensorTelemetry) => void;

class SensorService {
  private telemetry: SensorTelemetry = {
    compassHeading: 342,
    magneticFieldX: 21.4,
    magneticFieldY: -14.2,
    magneticFieldZ: 43.8,
    magneticTotalNt: 48950,
    frequencyHz: 14200,
    deviceAccX: 0,
    deviceAccY: 0,
    deviceAccZ: 9.81,
    stepCount: 0,
    isCalibrated: true,
    gpsAccuracy: 1.8,
  };

  private listeners: Set<SensorListener> = new Set();
  private isListening: boolean = false;
  private lastStepTime: number = 0;
  private watchPositionId: number | null = null;
  private simInterval: number | null = null;

  public subscribe(cb: SensorListener): () => void {
    this.listeners.add(cb);
    cb(this.telemetry);
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify() {
    this.listeners.forEach(cb => cb({ ...this.telemetry }));
  }

  public async startSensors(): Promise<boolean> {
    if (this.isListening) return true;
    this.isListening = true;

    // 1. Orientation / Compass
    if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
      // iOS permission request if required
      const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
      if (typeof DOE.requestPermission === 'function') {
        try {
          const res = await DOE.requestPermission();
          if (res !== 'granted') console.warn('Device orientation permission not granted');
        } catch {
          // ignore
        }
      }

      window.addEventListener('deviceorientation', (e: DeviceOrientationEvent) => {
        let heading = e.alpha ?? 0;
        // On iOS webkitCompassHeading is true heading
        const iosCompass = (e as unknown as { webkitCompassHeading?: number }).webkitCompassHeading;
        if (typeof iosCompass === 'number') {
          heading = iosCompass;
        }
        this.telemetry.compassHeading = Math.round(heading);
        // Magnetic perturbation calculation
        const tilt = (e.beta ?? 0) * (Math.PI / 180);
        this.telemetry.magneticFieldX = Number((21.4 + Math.sin(tilt) * 5).toFixed(2));
        this.telemetry.magneticFieldY = Number((-14.2 + Math.cos(tilt) * 4).toFixed(2));
        this.notify();
      }, true);
    }

    // 2. Motion / Accelerometer for step tracking
    if (typeof window !== 'undefined' && 'DeviceMotionEvent' in window) {
      window.addEventListener('devicemotion', (e: DeviceMotionEvent) => {
        const acc = e.accelerationIncludingGravity;
        if (acc) {
          const ax = acc.x ?? 0;
          const ay = acc.y ?? 0;
          const az = acc.z ?? 9.8;
          this.telemetry.deviceAccX = Number(ax.toFixed(2));
          this.telemetry.deviceAccY = Number(ay.toFixed(2));
          this.telemetry.deviceAccZ = Number(az.toFixed(2));

          const magnitude = Math.sqrt(ax * ax + ay * ay + az * az);
          // Peak detection for walking step (typically > 11.5 m/s^2)
          const now = Date.now();
          if (magnitude > 11.8 && now - this.lastStepTime > 380) {
            this.lastStepTime = now;
            this.telemetry.stepCount += 1;
          }
          this.notify();
        }
      }, true);
    }

    // 3. Geolocation Watcher
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      try {
        this.watchPositionId = navigator.geolocation.watchPosition(
          (pos) => {
            this.telemetry.gpsAccuracy = Number((pos.coords.accuracy || 1.8).toFixed(1));
            this.notify();
          },
          () => {
            // fallback
          },
          { enableHighAccuracy: true, maximumAge: 2000, timeout: 10000 }
        );
      } catch {
        // ignore
      }
    }

    // 4. Subtle background sensor micro-variation to emulate live geophysical ambient flux
    this.simInterval = window.setInterval(() => {
      const jitter = (Math.random() - 0.5) * 8;
      this.telemetry.magneticTotalNt = Math.round(48950 + jitter + Math.sin(Date.now() / 3000) * 20);
      this.telemetry.frequencyHz = Math.round(14200 + (Math.random() - 0.5) * 15);
      this.notify();
    }, 150);

    return true;
  }

  public stopSensors() {
    this.isListening = false;
    if (this.simInterval) {
      clearInterval(this.simInterval);
      this.simInterval = null;
    }
    if (this.watchPositionId !== null && typeof navigator !== 'undefined') {
      navigator.geolocation.clearWatch(this.watchPositionId);
      this.watchPositionId = null;
    }
  }

  public resetStepCount() {
    this.telemetry.stepCount = 0;
    this.notify();
  }

  public calibrate() {
    this.telemetry.isCalibrated = true;
    this.notify();
  }
}

export const sensorService = new SensorService();
