import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

/**
 * Displays a clear non-intrusive banner whenever the device loses connectivity,
 * reminding the user that financial writes and Supabase sync require an internet connection.
 */
export function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-red-900 flex items-start gap-2.5 text-sm"
    >
      <WifiOff className="h-4.5 w-4.5 text-red-600 shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold">أنت غير متصل بالإنترنت</p>
        <p className="text-xs text-red-700 mt-0.5">
          لحماية دقة الحسابات، تتوقف إضافة المصروفات وتأكيد الدفعات حتى يعود الاتصال.
        </p>
      </div>
    </div>
  );
}
