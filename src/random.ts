/**
 * Seeded `$random.*` values for one flow run.
 *
 * Same seed → same sequence **within this runtime** (order of draws matters).
 * The format does not require identical values across runtimes (e.g. Dart vs
 * JavaScript) for the same seed.
 */

const WORDS = [
  'amber',
  'cedar',
  'coral',
  'delta',
  'ember',
  'flint',
  'harbor',
  'ivory',
  'maple',
  'north',
  'olive',
  'pearl',
  'quartz',
  'ridge',
  'sable',
  'tide',
] as const;

const FIRST_NAMES = [
  'Ada',
  'Bruno',
  'Clara',
  'Diego',
  'Elena',
  'Farah',
  'Hugo',
  'Ines',
  'Jonas',
  'Leila',
  'Mateo',
  'Nora',
] as const;

const LAST_NAMES = [
  'Alvarez',
  'Berg',
  'Costa',
  'Duarte',
  'Ellis',
  'Fischer',
  'Moreau',
  'Nakamura',
  'Okafor',
  'Petrov',
  'Singh',
  'Walsh',
] as const;

/** Token names `$random.<name>` accepts. */
export const RANDOM_NAMES = [
  'uuid',
  'email',
  'int',
  'digits',
  'word',
  'name',
] as const;

export type RandomName = (typeof RANDOM_NAMES)[number];

/** Mulberry32 — small deterministic PRNG. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class FlowRandom {
  readonly seed: number;
  private readonly nextFloat: () => number;
  private readonly _draws: string[] = [];

  constructor(seed: number) {
    this.seed = seed >>> 0;
    this.nextFloat = mulberry32(this.seed);
  }

  /** Names drawn so far, in order. */
  get draws(): readonly string[] {
    return this._draws;
  }

  /** Seed for a run that did not name one (31-bit positive int). */
  static freshSeed(): number {
    return Math.floor(Math.random() * 0x7fffffff);
  }

  private nextInt(maxExclusive: number): number {
    return Math.floor(this.nextFloat() * maxExclusive);
  }

  private digits(length: number): string {
    let out = '';
    for (let i = 0; i < length; i++) {
      out += String(this.nextInt(10));
    }
    return out;
  }

  private uuid(): string {
    const bytes = Array.from({ length: 16 }, () => this.nextInt(256));
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  private email(): string {
    const word = WORDS[this.nextInt(WORDS.length)]!;
    return `${word}${this.digits(4)}@example.com`;
  }

  /**
   * Draw the value for `$random.[name]`, or `undefined` when unknown.
   */
  next(name: string): string | number | undefined {
    let value: string | number | undefined;
    switch (name) {
      case 'uuid':
        value = this.uuid();
        break;
      case 'email':
        value = this.email();
        break;
      case 'int':
        value = this.nextInt(1_000_000);
        break;
      case 'digits':
        value = this.digits(6);
        break;
      case 'word':
        value = WORDS[this.nextInt(WORDS.length)]!;
        break;
      case 'name':
        value = `${FIRST_NAMES[this.nextInt(FIRST_NAMES.length)]} ${LAST_NAMES[this.nextInt(LAST_NAMES.length)]}`;
        break;
      default:
        value = undefined;
    }
    if (value !== undefined) this._draws.push(name);
    return value;
  }

  /** Redraw recorded names so a resumed run continues the same sequence. */
  replay(names: Iterable<string>): void {
    for (const name of names) {
      this.next(name);
    }
  }
}

/** Create a seeded random generator for one run. */
export function createRandom(seed: number): FlowRandom {
  return new FlowRandom(seed);
}

/** Fresh 31-bit seed. */
export function freshSeed(): number {
  return FlowRandom.freshSeed();
}
