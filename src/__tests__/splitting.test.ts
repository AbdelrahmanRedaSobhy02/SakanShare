import { describe, expect, it } from 'vitest';
import { calculateEqualSplitPiasters, validateCustomSplitPiasters } from '@/lib/splitting';

describe('calculateEqualSplitPiasters', () => {
  it('Omar pays 600 EGP and selects Ahmed, Mohamed, Ali (payer excluded)', () => {
    const result = calculateEqualSplitPiasters(60000, ['ahmed', 'mohamed', 'ali'], 'omar');
    expect(result).toHaveLength(3);
    expect(result.every((r) => r.share_piasters === 20000)).toBe(true);
    expect(result.every((r) => r.share_decimal === '200.00')).toBe(true);
    expect(result.reduce((s, r) => s + r.share_piasters, 0)).toBe(60000);
  });

  it('Omar pays 600 EGP and includes himself with 3 roommates', () => {
    const result = calculateEqualSplitPiasters(
      60000,
      ['ahmed', 'mohamed', 'ali', 'omar'],
      'omar'
    );
    expect(result).toHaveLength(4);
    expect(result.every((r) => r.share_piasters === 15000)).toBe(true);
    expect(result.reduce((s, r) => s + r.share_piasters, 0)).toBe(60000);
  });

  it('assigns remainder piaster to payer FIRST when payer is included (100 / 3)', () => {
    const result = calculateEqualSplitPiasters(10000, ['ali', 'ahmed', 'omar'], 'omar');
    expect(result[0]).toMatchObject({ user_id: 'omar', share_piasters: 3334, share_decimal: '33.34' });
    expect(result[1]).toMatchObject({ user_id: 'ahmed', share_piasters: 3333, share_decimal: '33.33' });
    expect(result[2]).toMatchObject({ user_id: 'ali', share_piasters: 3333, share_decimal: '33.33' });
    expect(result.reduce((s, r) => s + r.share_piasters, 0)).toBe(10000);
  });

  it('distributes remainder piasters by sorted member ID when payer is NOT included (100 / 3)', () => {
    // 100.01 = 10001 piasters -> 3333 each, rem = 2 -> goes to 'a' and 'b', not 'c'
    const result = calculateEqualSplitPiasters(10001, ['c', 'a', 'b'], 'omar');
    expect(result[0]).toMatchObject({ user_id: 'a', share_piasters: 3334 });
    expect(result[1]).toMatchObject({ user_id: 'b', share_piasters: 3334 });
    expect(result[2]).toMatchObject({ user_id: 'c', share_piasters: 3333 });
    expect(result.reduce((s, r) => s + r.share_piasters, 0)).toBe(10001);
  });

  it('deduplicates repeated participant IDs safely', () => {
    const result = calculateEqualSplitPiasters(20000, ['ahmed', 'ahmed', 'ali'], 'omar');
    expect(result).toHaveLength(2);
    expect(result[0].share_piasters).toBe(10000);
    expect(result[1].share_piasters).toBe(10000);
  });

  it('handles payer-only personal expense (1 participant)', () => {
    const result = calculateEqualSplitPiasters(12550, ['omar'], 'omar');
    expect(result).toEqual([
      { user_id: 'omar', share_piasters: 12550, share_amount: 125.5, share_decimal: '125.50' },
    ]);
  });

  it('throws on zero amount, empty participants, or too few piasters', () => {
    expect(() => calculateEqualSplitPiasters(0, ['ahmed'], 'omar')).toThrow();
    expect(() => calculateEqualSplitPiasters(500, [], 'omar')).toThrow();
    expect(() => calculateEqualSplitPiasters(2, ['a', 'b', 'c'], 'omar')).toThrow();
  });
});

describe('validateCustomSplitPiasters', () => {
  it('accepts custom shares matching total exactly', () => {
    const res = validateCustomSplitPiasters(60000, [
      { user_id: 'ahmed', share_piasters: 25000 },
      { user_id: 'mohamed', share_piasters: 15000 },
      { user_id: 'ali', share_piasters: 20000 },
    ]);
    expect(res.valid).toBe(true);
    expect(res.remainingPiasters).toBe(0);
    expect(res.allocatedPiasters).toBe(60000);
  });

  it('rejects under-allocated and over-allocated custom splits', () => {
    const under = validateCustomSplitPiasters(60000, [
      { user_id: 'ahmed', share_piasters: 20000 },
      { user_id: 'ali', share_piasters: 30000 },
    ]);
    expect(under.valid).toBe(false);
    expect(under.remainingPiasters).toBe(10000);

    const over = validateCustomSplitPiasters(60000, [
      { user_id: 'ahmed', share_piasters: 35000 },
      { user_id: 'ali', share_piasters: 30000 },
    ]);
    expect(over.valid).toBe(false);
    expect(over.remainingPiasters).toBe(-5000);
  });

  it('rejects zero/negative shares and duplicate members', () => {
    expect(
      validateCustomSplitPiasters(10000, [
        { user_id: 'ahmed', share_piasters: 10000 },
        { user_id: 'ali', share_piasters: 0 },
      ]).valid
    ).toBe(false);

    expect(
      validateCustomSplitPiasters(10000, [
        { user_id: 'ahmed', share_piasters: 5000 },
        { user_id: 'ahmed', share_piasters: 5000 },
      ]).valid
    ).toBe(false);
  });
});
