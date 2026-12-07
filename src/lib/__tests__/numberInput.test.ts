import { describe, expect, it } from 'vitest';
import { clampNumber, formatNumberInput, parseNumberInput, stepNumber } from '../numberInput';

describe('Zahlenfeld', () => {
  it('liest Komma und Punkt', () => {
    expect(parseNumberInput('1,5')).toBe(1.5);
    expect(parseNumberInput('1.5')).toBe(1.5);
    expect(parseNumberInput(' 42 ')).toBe(42);
    expect(parseNumberInput('-300')).toBe(-300);
    expect(parseNumberInput('2,')).toBe(2);
  });

  it('behandelt Zwischenstände als unvollständig statt als 0', () => {
    for (const s of ['', '-', ',', '.', '-,']) expect(parseNumberInput(s)).toBeUndefined();
    expect(parseNumberInput('1,2,3')).toBeUndefined();
    expect(parseNumberInput('abc')).toBeUndefined();
  });

  it('zeigt Dezimalkomma ohne Tausenderpunkt', () => {
    expect(formatNumberInput(2.6)).toBe('2,6');
    expect(formatNumberInput(1999)).toBe('1999');
    expect(formatNumberInput(undefined)).toBe('');
  });

  it('begrenzt erst beim Verlassen und rundet Schritte sauber', () => {
    expect(clampNumber(5, 30)).toBe(30);
    expect(clampNumber(70, 3, 60)).toBe(60);
    expect(stepNumber(0.1, 0.1, 1)).toBe(0.2);
    expect(stepNumber(0.2, 0.1, 1)).toBe(0.3);
    expect(stepNumber(100, 0.1, -1)).toBe(99.9);
  });
});
