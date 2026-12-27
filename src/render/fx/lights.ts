import { PointLight, type Scene } from 'three';

interface Slot {
  light: PointLight;
  power: number;
  age: number;
  life: number;
}

/**
 * A fixed set of moving lights. Explosions and shots borrow one for a moment.
 * The number never changes, because that would make every shader compile again.
 */
export class LightPool {
  private readonly slots: Slot[] = [];

  constructor(scene: Scene, count: number) {
    for (let i = 0; i < count; i++) {
      const light = new PointLight(0xffffff, 0, 30, 1.7);
      scene.add(light);
      this.slots.push({ light, power: 0, age: 1, life: 1 });
    }
  }

  flash(
    x: number,
    y: number,
    z: number,
    color: readonly [number, number, number],
    power: number,
    life: number,
    reach = 26,
  ): void {
    let weakest: Slot | null = null;
    for (const s of this.slots) if (!weakest || s.light.intensity < weakest.light.intensity) weakest = s;
    if (!weakest || weakest.light.intensity > power) return;
    weakest.light.position.set(x, y, z);
    weakest.light.color.setRGB(color[0], color[1], color[2]);
    weakest.light.distance = reach;
    weakest.light.intensity = power;
    weakest.power = power;
    weakest.age = 0;
    weakest.life = life;
  }

  /** A lamp that stays on while this is called in every frame. */
  hold(x: number, y: number, z: number, color: readonly [number, number, number], power: number, reach: number): void {
    const s = this.slots[0];
    if (!s) return;
    s.light.position.set(x, y, z);
    s.light.color.setRGB(color[0], color[1], color[2]);
    s.light.distance = reach;
    s.power = power;
    s.age = 0;
    s.life = 0.5;
  }

  update(dt: number): void {
    for (const s of this.slots) {
      s.age += dt;
      const k = Math.max(0, 1 - s.age / s.life);
      s.light.intensity = s.power * k * k;
    }
  }

  clear(): void {
    for (const s of this.slots) s.light.intensity = s.power = 0;
  }

  dispose(): void {
    for (const s of this.slots) s.light.removeFromParent();
  }
}
