import { describe, expect, it } from 'vitest';
import { createSeededRandom, seededShuffle } from '../src/functions/seeded-shuffle';

const items = Array.from({ length: 10 }, (_, index) => index);

describe('seededShuffle', () => {
  it('returns the same order for the same seed', () => {
    expect(seededShuffle(items, createSeededRandom('ex:p:0'))).toEqual(
      seededShuffle(items, createSeededRandom('ex:p:0'))
    );
  });

  it('keeps every item exactly once and leaves the input untouched', () => {
    const shuffled = seededShuffle(items, createSeededRandom('ex:p:0'));

    expect([...shuffled].sort((left, right) => left - right)).toEqual(items);
    expect(items).toEqual(Array.from({ length: 10 }, (_, index) => index));
  });

  it('produces different orders for different seeds', () => {
    const orders = new Set(
      ['ex:p:0', 'ex:p:1', 'ex:p:2', 'ex:q:0'].map((seed) => seededShuffle(items, createSeededRandom(seed)).join(','))
    );

    expect(orders.size).toBeGreaterThan(1);
  });
});
