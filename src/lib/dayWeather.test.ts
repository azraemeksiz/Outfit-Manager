import { describe, expect, it } from 'vitest';
import { dayParts, greeting, nextHours, skyOf, todayRange } from './dayWeather';

const hours = (f: (h: number) => number) => Array.from({ length: 48 }, (_, h) => f(h));
const w = { apparent_temperature: hours((h) => h), precipitation_probability: hours((h) => (h === 15 ? 70 : 0)), weather_code: hours((h) => (h === 15 ? 61 : 0)) };

describe('home page weather', () => {
  it('in the morning: now, then this morning, afternoon and evening', () => {
    const d = dayParts(w, 7);
    expect(d.now?.temperature).toBe(7);
    expect(d.parts.map((p) => p.label)).toEqual(['Morning', 'Afternoon', 'Evening']);
    expect(d.parts[1]).toMatchObject({ temperature: 15, rainChance: 70, sky: 'rain' });
  });
  it('in the evening: what has passed comes from tomorrow, in time order', () => {
    const d = dayParts(w, 21);
    expect(d.parts.map((p) => p.label)).toEqual(['Tomorrow morning', 'Tomorrow afternoon', 'Tomorrow evening']);
    expect(d.parts[0].temperature).toBe(33);
  });
  it('at noon: afternoon and evening today, then tomorrow morning', () => {
    expect(dayParts(w, 12).parts.map((p) => p.label)).toEqual(['Afternoon', 'Evening', 'Tomorrow morning']);
  });
  it('weather codes', () => {
    expect([0, 2, 45, 61, 73, 95].map(skyOf)).toEqual(['clear', 'cloudy', 'fog', 'rain', 'snow', 'storm']);
  });
});

describe('greeting by the local hour', () => {
  it('morning, afternoon, evening, night', () => {
    expect([5, 11, 12, 17, 18, 21, 22, 0, 4].map(greeting)).toEqual([
      'Good morning', 'Good morning', 'Good afternoon', 'Good afternoon', 'Good evening', 'Good evening', 'Good night', 'Good night', 'Good night'
    ]);
  });
});

describe('hourly row and the day range', () => {
  it('twelve hours from now, past midnight', () => {
    const h = nextHours(w, 20);
    expect(h).toHaveLength(12);
    expect(h[0]).toMatchObject({ hour: 20, temperature: 20 });
    expect(h[4]).toMatchObject({ hour: 0, temperature: 24 });
  });
  it('stops where the forecast ends', () => {
    expect(nextHours(w, 44)).toHaveLength(4);
  });
  it('low and high of today only', () => {
    expect(todayRange(w)).toEqual({ low: 0, high: 23 });
  });
});
