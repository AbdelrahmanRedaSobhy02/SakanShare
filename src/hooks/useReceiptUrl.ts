import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

/**
 * Generates a short-lived signed URL (5 minutes) for a private receipt image.
 * Never exposes public bucket URLs for financial receipts.
 */
export function useReceiptUrl(receiptPath: string | null) {
  return useQuery({
    queryKey: ['receipt-signed-url', receiptPath],
    enabled: Boolean(receiptPath),
    staleTime: 4 * 60 * 1000, // Refresh before 5-min expiration
    gcTime: 4 * 60 * 1000,
    queryFn: async (): Promise<string> => {
      const { data, error } = await supabase.storage
        .from('receipts')
        .createSignedUrl(receiptPath!, 300);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}
