import * as THREE from 'three';
import type { CameraMode } from './types';

/**
 * Owns both Chase Cam (spring-damped third-person with speed FOV boost) and
 * Helmet Cam (rider eye height, lean roll, subtle road/engine vibration).
 */
export class BikeCameraController {
  private mode: CameraMode;
  private currentPos = new THREE.Vector3(0, 4, 10);
  private currentLookAt = new THREE.Vector3(0, 1, -10);
  private currentFov = 62;
  private initialized = false;
  private shakeIntensity = 0;

  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpLook = new THREE.Vector3();
  private readonly tmpWorldUp = new THREE.Vector3(0, 1, 0);

  constructor(initialMode: CameraMode = 'chase') {
    this.mode = initialMode;
  }

  public getMode(): CameraMode {
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  public toggleMode(): CameraMode {
    this.mode = this.mode === 'chase' ? 'helmet' : 'chase';
    return this.mode;
  }

  public addShake(amount: number): void {
    this.shakeIntensity = Math.min(1, this.shakeIntensity + amount);
  }

  public reset(): void {
    this.initialized = false;
    this.shakeIntensity = 0;
  }

  public update(
    camera: THREE.PerspectiveCamera,
    params: {
      dt: number;
      elapsedSec: number;
      bikePos: THREE.Vector3;
      roadForward: THREE.Vector3;
      roadRight: THREE.Vector3;
      speedRatio: number; // 0..1
      leanRad: number;
      steer: number;
    },
  ): void {
    const { dt, elapsedSec, bikePos, roadForward, roadRight, speedRatio, leanRad } =
      params;

    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.4);
    const shakeX =
      this.shakeIntensity > 0
        ? Math.sin(elapsedSec * 52) * 0.24 * this.shakeIntensity
        : 0;
    const shakeY =
      this.shakeIntensity > 0
        ? Math.cos(elapsedSec * 61) * 0.18 * this.shakeIntensity
        : 0;

    if (this.mode === 'helmet') {
      // Rider eye height pulled slightly back so handlebars, mirrors, and digital dash are clearly visible
      const vibeY =
        (Math.sin(elapsedSec * 36) * 0.008 + Math.sin(elapsedSec * 19) * 0.005) *
        (0.25 + speedRatio * 0.9);
      const vibeX = Math.cos(elapsedSec * 29) * 0.006 * speedRatio;

      this.tmpPos
        .copy(bikePos)
        .addScaledVector(this.tmpWorldUp, 1.46 + vibeY + shakeY)
        .addScaledVector(roadForward, -0.06)
        .addScaledVector(roadRight, -leanRad * 0.24 + vibeX + shakeX);

      this.tmpLook
        .copy(bikePos)
        .addScaledVector(this.tmpWorldUp, 0.98)
        .addScaledVector(roadForward, 24)
        .addScaledVector(roadRight, -leanRad * 2.0);

      camera.position.copy(this.tmpPos);
      camera.lookAt(this.tmpLook);
      camera.rotation.z += leanRad * 0.48;

      const targetFov = 74 + speedRatio * 12;
      this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 6);
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
      this.initialized = true;
      return;
    }

    // Spring-damped Chase Cam
    const followDist = 6.2 + speedRatio * 1.4;
    const followHeight = 2.75 + speedRatio * 0.22;

    this.tmpPos
      .copy(bikePos)
      .addScaledVector(roadForward, -followDist)
      .addScaledVector(this.tmpWorldUp, followHeight + shakeY)
      .addScaledVector(roadRight, -leanRad * 0.55 + shakeX);

    this.tmpLook
      .copy(bikePos)
      .addScaledVector(roadForward, 14)
      .addScaledVector(this.tmpWorldUp, 1.25)
      .addScaledVector(roadRight, -leanRad * 0.9);

    if (!this.initialized) {
      this.currentPos.copy(this.tmpPos);
      this.currentLookAt.copy(this.tmpLook);
      this.initialized = true;
    } else {
      const spring = 1 - Math.exp(-9.5 * dt);
      const lookSpring = 1 - Math.exp(-12 * dt);
      this.currentPos.lerp(this.tmpPos, spring);
      this.currentLookAt.lerp(this.tmpLook, lookSpring);
    }

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLookAt);
    camera.rotation.z += leanRad * 0.14;

    const targetFov = 60 + speedRatio * 18;
    this.currentFov += (targetFov - this.currentFov) * Math.min(1, dt * 5);
    camera.fov = this.currentFov;
    camera.updateProjectionMatrix();
  }
}
