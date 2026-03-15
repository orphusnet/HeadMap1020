/**
 * Merge two offset layers (algorithmic + AI) into a single ElectrodeOffsetMap.
 *
 * When both layers provide offsets for the same electrode, the values are summed.
 * Returns null when both inputs are null/empty (backward compatible — no offsets applied).
 */

import type { ElectrodeOffsetMap } from '../data/electrodes3d';

/** Maximum absolute offset per axis after merging */
const MAX_MERGED_OFFSET = 0.15;

/**
 * Merge algorithmic (per-frame) and AI (one-shot) electrode offsets.
 *
 * @param algorithmic - Real-time offsets from landmark analysis (or null)
 * @param ai - One-shot offsets from Claude Vision calibration (or null)
 * @returns Combined offset map, or null if both inputs are null/empty
 */
export function mergeOffsets(
  algorithmic: ElectrodeOffsetMap | null | undefined,
  ai: ElectrodeOffsetMap | null | undefined,
): ElectrodeOffsetMap | null {
  if (!algorithmic && !ai) return null;

  // If only one layer exists, return it directly
  if (!algorithmic) return ai ?? null;
  if (!ai) return algorithmic;

  // Merge: sum offsets for electrodes that appear in both layers
  const merged: ElectrodeOffsetMap = {};

  // Collect all electrode IDs from both layers
  const allIds = new Set([...Object.keys(algorithmic), ...Object.keys(ai)]);

  for (const id of allIds) {
    const a = algorithmic[id] ?? [0, 0, 0];
    const b = ai[id] ?? [0, 0, 0];

    const combined: [number, number, number] = [
      clamp(a[0] + b[0], -MAX_MERGED_OFFSET, MAX_MERGED_OFFSET),
      clamp(a[1] + b[1], -MAX_MERGED_OFFSET, MAX_MERGED_OFFSET),
      clamp(a[2] + b[2], -MAX_MERGED_OFFSET, MAX_MERGED_OFFSET),
    ];

    // Only include non-trivial offsets
    const magnitude = Math.sqrt(combined[0] ** 2 + combined[1] ** 2 + combined[2] ** 2);
    if (magnitude > 0.001) {
      merged[id] = combined;
    }
  }

  return Object.keys(merged).length > 0 ? merged : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
