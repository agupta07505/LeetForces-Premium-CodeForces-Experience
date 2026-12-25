import type { DifficultyTier } from './types';

export interface DifficultyInfo {
  tier: DifficultyTier;
  rating: number | null;
  label: string;
  badgeClass: string;
  defaultTargetSec: number;
}

export function getDifficultyInfo(rating: number | null | undefined): DifficultyInfo {
  if (rating == null || !Number.isFinite(rating) || rating <= 0) {
    return {
      tier: 'Unrated',
      rating: null,
      label: 'Unrated',
      badgeClass: 'badge-unrated',
      defaultTargetSec: 45 * 60,
    };
  }
  if (rating <= 1100) {
    return {
      tier: 'Easy',
      rating,
      label: 'Easy',
      badgeClass: 'badge-easy',
      defaultTargetSec: 20 * 60,
    };
  }
  if (rating <= 1700) {
    return {
      tier: 'Medium',
      rating,
      label: 'Medium',
      badgeClass: 'badge-medium',
      defaultTargetSec: 40 * 60,
    };
  }
  return {
    tier: 'Hard',
    rating,
    label: 'Hard',
    badgeClass: 'badge-hard',
    defaultTargetSec: 60 * 60,
  };
}
