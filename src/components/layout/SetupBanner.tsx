import { AlertTriangle } from 'lucide-react';
import { ar } from '@/i18n/ar';

export function SetupBanner() {
  return (
    <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
      <div className="flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="space-y-1 text-sm">
          <p className="font-semibold">{ar.common.configMissingTitle}</p>
          <p className="text-amber-800 leading-relaxed">{ar.common.configMissingBody}</p>
          <p className="text-xs text-amber-700">
            شغّل ملفات SQL في <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">supabase/migrations/</code> بالترتيب أولاً ثم انسخ <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">.env.example</code> إلى <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">.env.local</code>.
          </p>
        </div>
      </div>
    </div>
  );
}
