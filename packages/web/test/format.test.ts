import { describe, expect, test } from 'bun:test';
import { parseWad as wad } from '@akkuea/safer-core';
import {
  amount,
  decimalsFor,
  health,
  percent,
  plain,
  price,
  toShown,
  usd,
} from '../src/client/format.ts';

describe('numbers', () => {
  test('are cut, not rounded up, unless that is the safe side', () => {
    expect(usd(wad('1234567.899'))).toBe('$1,234,567.89');
    expect(percent(wad('0.03299'))).toBe('3.2%');
    expect(price(wad('0.11518'), 'up')).toBe('$0.1152');
    expect(price(wad('90123.4567'))).toBe('$90,123.45');
    expect(amount(wad('484.001'), 2, 'up')).toBe('484.01');
  });

  test('have no separators inside a field', () => {
    expect(plain(wad('12345.678'), 2)).toBe('12345.67');
  });

  test('show more of health next to 1, where it decides', () => {
    expect(health(wad('1.4567'))).toBe('1.45');
    expect(health(wad('1.0032'))).toBe('1.0032');
    expect(health(wad('0.99991'))).toBe('0.9999');
  });

  test('show more of an amount when a unit is worth more', () => {
    expect(['0.1', '50', '90000'].map((unit) => decimalsFor(wad(unit)))).toEqual([2, 4, 6]);
    expect(toShown(wad('1.23456'), 2, 'up')).toBe(wad('1.24'));
  });
});
