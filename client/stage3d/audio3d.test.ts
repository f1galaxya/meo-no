import { describe, expect, it, vi } from 'vitest';
import { StageAudioEngine } from './audio3d.ts';

describe('StageAudioEngine procedural playCue', () => {
  it('dispatches all cues to procedural WebAudio methods safely in Node without throwing', () => {
    const engine = new StageAudioEngine();
    expect(() => engine.playCue('diceRoll')).not.toThrow();

    const diceSpy = vi.spyOn(engine, 'playDiceRoll');
    const ritualSpy = vi.spyOn(engine, 'playRitualChime');
    const boomSpy = vi.spyOn(engine, 'playBoom');
    const nopeSpy = vi.spyOn(engine, 'playNope');

    engine.playCue('diceRoll');
    engine.playCue('ritualChime');
    engine.playCue('boom');
    engine.playCue('nope', 2);
    engine.playCue('none');

    expect(diceSpy).toHaveBeenCalledTimes(1);
    expect(ritualSpy).toHaveBeenCalledTimes(1);
    expect(boomSpy).toHaveBeenCalledTimes(1);
    expect(nopeSpy).toHaveBeenCalledWith(2);
    engine.dispose();
  });
});
