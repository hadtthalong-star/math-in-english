/** Values kept in memory for a while; the oldest go first when there are too many. */
export class Kept<V> {
  private map = new Map<string, { value: V; until: number }>();
  constructor(private life: number, private max: number, private clock: () => number = Date.now) {}
  get(key: string): V | undefined {
    const x = this.map.get(key);
    if (x && x.until > this.clock()) return x.value;
    this.map.delete(key);
  }
  set(key: string, value: V) {
    this.map.delete(key);
    this.map.set(key, { value, until: this.clock() + this.life });
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value!);
  }
}
