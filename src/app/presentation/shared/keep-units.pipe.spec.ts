import { KeepUnitsPipe } from './keep-units.pipe';

describe('KeepUnitsPipe', () => {
  const bind = (text: string): string => new KeepUnitsPipe().transform(text);

  it('binds each number to its unit and leaves the other spaces', () => {
    expect(bind('10 h 51 min')).toBe('10\u00a0h 51\u00a0min');
    expect(bind('2 h – 10 h')).toBe('2\u00a0h – 10\u00a0h');
    expect(bind('about 70 % of 14')).toBe('about 70\u00a0% of 14');
  });

  it('leaves a text without numbers as it is', () => {
    expect(bind('no range')).toBe('no range');
  });
});
