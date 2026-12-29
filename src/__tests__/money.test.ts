import { describe, expect, it } from 'vitest';
import {
  formatEGP,
  fromPiasters,
  parseEgpToPiasters,
  piastersToDecimalString,
  toPiasters,
} from '@/lib/money';

describe('money helpers (integer piasters)', () => {
  it('parses integer and decimal EGP amounts accurately', () => {
    expect(parseEgpToPiasters('600')).toBe(60000);
    expect(parseEgpToPiasters('199.99')).toBe(19999);
    expect(parseEgpToPiasters('10.5')).toBe(1050);
    expect(parseEgpToPiasters('1,250.25')).toBe(125025);
    expect(parseEgpToPiasters(0.1) + parseEgpToPiasters(0.2)).toBe(30); // No float drift!
  });

  it('rejects more than 2 decimals or invalid strings', () => {
    expect(() => parseEgpToPiasters('10.123')).toThrow();
    expect(() => parseEgpToPiasters('abc')).toThrow();
    expect(() => parseEgpToPiasters('')).toThrow();
  });

  it('converts piasters back to decimal string and EGP format', () => {
    expect(piastersToDecimalString(3334)).toBe('33.34');
    expect(piastersToDecimalString(5)).toBe('0.05');
    expect(piastersToDecimalString(-20000)).toBe('-200.00');
    expect(fromPiasters(60000)).toBe(600);
    expect(toPiasters('150.00')).toBe(15000);
    expect(formatEGP(60000, { fromPiasters: true })).toBe('600.00 ج.م');
    expect(formatEGP(20050, { fromPiasters: true, showSign: true })).toBe('+200.50 ج.م');
    expect(formatEGP(-5000, { fromPiasters: true })).toBe('-50.00 ج.م');
  });
});
