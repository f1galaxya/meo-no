import type { EnvironmentType } from '../../../shared/types.ts';
import {
  createAbyssalSeaWorld,
  createFrozenSanctumWorld,
  createThunderPoolWorld,
} from './elementalWorlds.ts';
import {
  ENVIRONMENT_WORLD_CONFIG,
  type EnvironmentWorld,
  type EnvironmentWorldLighting,
} from './envWorldCommon.ts';
import {
  createBaguaLabyrinthWorld,
  createSilentValleyWorld,
  createStargazingWorld,
} from './mysticWorlds.ts';
import {
  createBloodCliffWorld,
  createHeavenPressureWorld,
  createUnderworldAbyssWorld,
} from './cataclysmWorlds.ts';

export { ENVIRONMENT_WORLD_CONFIG, type EnvironmentWorld, type EnvironmentWorldLighting };

export function createEnvironmentWorld(envType: EnvironmentType): EnvironmentWorld {
  switch (envType) {
    case 'envTripleDraw':
      return createThunderPoolWorld();
    case 'envBottomDraw':
      return createAbyssalSeaWorld();
    case 'envOpenTop':
      return createStargazingWorld();
    case 'envSilentValley':
      return createSilentValleyWorld();
    case 'envFrozenSanctum':
      return createFrozenSanctumWorld();
    case 'envHandLimit':
      return createHeavenPressureWorld();
    case 'envShuffleOnDraw':
      return createBaguaLabyrinthWorld();
    case 'envDiscardTax':
      return createBloodCliffWorld();
    case 'envEndlessDungeon':
      return createUnderworldAbyssWorld();
  }
}
