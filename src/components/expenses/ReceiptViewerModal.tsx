import { ExternalLink, FileImage, Loader2 } from 'lucide-react';
import { Button, Modal } from '@/components/ui';
import { useReceiptUrl } from '@/hooks/useReceiptUrl';

interface ReceiptViewerModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  receiptPath: string | null;
}

export function ReceiptViewerModal({
  open,
  onClose,
  title,
  receiptPath,
}: ReceiptViewerModalProps) {
  const { data: signedUrl, isLoading, error, refetch } = useReceiptUrl(open ? receiptPath : null);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`إيصال: ${title}`}
      description="رابط مؤقت ومؤمّن صالح لمدة 5 دقائق لأعضاء المجموعة فقط."
      size="lg"
    >
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 gap-3 text-slate-500">
          <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
          <p className="text-sm">جارٍ تحميل صورة الإيصال الآمنة...</p>
        </div>
      ) : error || !signedUrl ? (
        <div className="flex flex-col items-center justify-center py-12 gap-3 text-center">
          <FileImage className="h-10 w-10 text-slate-400" />
          <p className="text-sm text-red-600">تعذّر تحميل صورة الإيصال.</p>
          <Button variant="outline" size="sm" onClick={() => void refetch()}>
            إعادة المحاولة
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center max-h-[65vh]">
            <img
              src={signedUrl}
              alt={`إيصال ${title}`}
              className="max-h-[65vh] w-auto object-contain"
            />
          </div>
          <div className="flex justify-end gap-2">
            <a href={signedUrl} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm" leftIcon={<ExternalLink className="h-4 w-4" />}>
                فتح في نافذة جديدة
              </Button>
            </a>
            <Button size="sm" onClick={onClose}>
              إغلاق
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
