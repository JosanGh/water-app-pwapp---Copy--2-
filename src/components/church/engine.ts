
import type { ChurchState } from "./types";

export function createDefaultChurchState(): ChurchState {
  return {
    summary: {
      totalMembers: 0,
      activeMembers: 0,
      inactiveMembers: 0,
      totalBranches: 0,
      totalMinistries: 0,
      soulsWon: 0,
      pendingFollowUps: 0,
      attendanceSessions: 0,
      activities: 0,
    },
    initialized: true,
  };
}

export function normalizeChurchState(
  state?: Partial<ChurchState> | null,
): ChurchState {
  const defaults = createDefaultChurchState();

  if (!state) return defaults;

  return {
    ...defaults,
    ...state,
    summary: {
      ...defaults.summary,
      ...(state.summary || {}),
    },
  };
}