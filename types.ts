/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

export interface Product {
  id: number;
  name: string;
  imageUrl: string;
}

export interface ObjectRemovalState {
  isRemoving: boolean;
  removalPosition: { xPercent: number; yPercent: number } | null;
  removalDescription: string | null;
  removalDebugUrl: string | null;
}
