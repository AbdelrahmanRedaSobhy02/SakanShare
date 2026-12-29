import { fromPiasters, piastersToDecimalString } from './money';
import type { ParticipantShareInput } from '@/types/database';

export interface SplitResult {
  user_id: string;
  share_piasters: number;
  share_amount: number;
  share_decimal: string;
}

/**
 * Calculate an exact equal split using integer piasters.
 *
 * Deterministic remainder policy (approved):
 *  - Base share = floor(totalPiasters / count)
 *  - Remainder  = totalPiasters % count (0 <= rem < count)
 *  - If `payerId` is among participants, the payer receives the first +1 piaster.
 *  - Any remaining piasters are distributed by ascending sorted member ID.
 *  - Guaranteed invariant: sum(share_piasters) === totalPiasters.
 */
export function calculateEqualSplitPiasters(
  totalPiasters: number,
  participantIds: string[],
  payerId: string
): SplitResult[] {
  if (!Number.isSafeInteger(totalPiasters) || totalPiasters <= 0) {
    throw new Error('مبلغ المصروف يجب أن يكون أكبر من صفر.');
  }

  const uniqueIds = Array.from(new Set(participantIds.map((id) => id.trim()).filter(Boolean)));
  if (uniqueIds.length === 0) {
    throw new Error('اختر عضواً واحداً على الأقل لمشاركة المصروف.');
  }
  if (uniqueIds.length > totalPiasters) {
    throw new Error('لا يمكن تقسيم هذا المبلغ الصغير بالتساوي على هذا العدد من الأعضاء.');
  }

  // Sort deterministically: payer first if included, then ASCII ascending user_id.
  const orderedIds = [...uniqueIds].sort((a, b) => {
    if (a === payerId && b !== payerId) return -1;
    if (b === payerId && a !== payerId) return 1;
    return a < b ? -1 : a > b ? 1 : 0;
  });

  const count = orderedIds.length;
  const base = Math.floor(totalPiasters / count);
  const remainder = totalPiasters % count;

  return orderedIds.map((userId, index) => {
    const sharePiasters = base + (index < remainder ? 1 : 0);
    return {
      user_id: userId,
      share_piasters: sharePiasters,
      share_amount: fromPiasters(sharePiasters),
      share_decimal: piastersToDecimalString(sharePiasters),
    };
  });
}

export interface CustomSplitValidation {
  valid: boolean;
  allocatedPiasters: number;
  remainingPiasters: number;
  error?: string;
  results: SplitResult[];
}

/**
 * Validate custom shares in integer piasters.
 * Every selected participant must have share_piasters > 0, no duplicates,
 * and sum(share_piasters) must strictly equal totalPiasters.
 */
export function validateCustomSplitPiasters(
  totalPiasters: number,
  shares: Array<{ user_id: string; share_piasters: number }>
): CustomSplitValidation {
  if (!Number.isSafeInteger(totalPiasters) || totalPiasters <= 0) {
    return {
      valid: false,
      allocatedPiasters: 0,
      remainingPiasters: 0,
      error: 'مبلغ المصروف يجب أن يكون أكبر من صفر.',
      results: [],
    };
  }

  if (shares.length === 0) {
    return {
      valid: false,
      allocatedPiasters: 0,
      remainingPiasters: totalPiasters,
      error: 'اختر عضواً واحداً على الأقل لمشاركة المصروف.',
      results: [],
    };
  }

  const seen = new Set<string>();
  let allocated = 0;
  const results: SplitResult[] = [];

  for (const item of shares) {
    if (seen.has(item.user_id)) {
      return {
        valid: false,
        allocatedPiasters: allocated,
        remainingPiasters: totalPiasters - allocated,
        error: 'تم تكرار أحد الأعضاء في التقسيم.',
        results: [],
      };
    }
    seen.add(item.user_id);

    if (!Number.isSafeInteger(item.share_piasters) || item.share_piasters <= 0) {
      return {
        valid: false,
        allocatedPiasters: allocated,
        remainingPiasters: totalPiasters - allocated,
        error: 'يجب أن يكون نصيب كل عضو محدد أكبر من صفر.',
        results: [],
      };
    }

    allocated += item.share_piasters;
    results.push({
      user_id: item.user_id,
      share_piasters: item.share_piasters,
      share_amount: fromPiasters(item.share_piasters),
      share_decimal: piastersToDecimalString(item.share_piasters),
    });
  }

  const remaining = totalPiasters - allocated;
  if (remaining !== 0) {
    return {
      valid: false,
      allocatedPiasters: allocated,
      remainingPiasters: remaining,
      error:
        remaining > 0
          ? `يتبقى مبلغ غير موزع قدره ${piastersToDecimalString(remaining)} ج.م.`
          : `مجموع الأنصبة يزيد بمقدار ${piastersToDecimalString(Math.abs(remaining))} ج.م عن إجمالي المصروف.`,
      results,
    };
  }

  return {
    valid: true,
    allocatedPiasters: allocated,
    remainingPiasters: 0,
    results,
  };
}

/** Convert SplitResult[] to the exact payload expected by Supabase RPCs. */
export function toParticipantPayload(results: SplitResult[]): ParticipantShareInput[] {
  return results.map((r) => ({
    user_id: r.user_id,
    share_amount: Number(r.share_decimal),
  }));
}
