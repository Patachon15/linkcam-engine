// LinkCam engine — replaces InstaDarts' appConfig.ts (which holds config pushed by the InstaDarts
// server and depends on React). The engine has no server, so the two values the vision pipeline
// reads are the InstaDarts defaults, unchanged.
//
// Derived from InstaDarts (https://github.com/Instadarts/instadarts), AGPL-3.0-only.
// Modified by DartLink, 2026: server config store removed.

import { CONFIG_DEFAULTS } from '../../shared/config';

export function cameraFrameRate(): number {
  return CONFIG_DEFAULTS.scorer.cameraFrameRate;
}

export function stillSize(): number {
  return CONFIG_DEFAULTS.media.still.size;
}
