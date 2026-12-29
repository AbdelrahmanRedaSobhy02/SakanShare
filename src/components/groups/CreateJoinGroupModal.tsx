import { useState } from 'react';
import { toast } from 'sonner';
import { KeyRound, Plus } from 'lucide-react';
import { Button, Input, Modal, Textarea } from '@/components/ui';
import { useCreateGroup, useJoinGroup } from '@/hooks/useGroups';
import { useActiveGroup } from '@/context/GroupContext';
import { cn } from '@/lib/cn';

interface CreateJoinGroupModalProps {
  open: boolean;
  onClose: () => void;
  defaultTab?: 'create' | 'join';
}

export function CreateJoinGroupModal({
  open,
  onClose,
  defaultTab = 'create',
}: CreateJoinGroupModalProps) {
  const [tab, setTab] = useState<'create' | 'join'>(defaultTab);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const createGroup = useCreateGroup();
  const joinGroup = useJoinGroup();
  const { setActiveGroupId } = useActiveGroup();

  const reset = () => {
    setName('');
    setDescription('');
    setInviteCode('');
    setFormError(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 80) {
      setFormError('اسم المجموعة يجب أن يكون بين حرفين و80 حرفاً.');
      return;
    }

    try {
      const group = await createGroup.mutateAsync({ name: trimmed, description });
      setActiveGroupId(group.id);
      toast.success(`تم إنشاء مجموعة "${group.name}" بنجاح`);
      handleClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذّر إنشاء المجموعة.');
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const code = inviteCode.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
      setFormError('رمز الدعوة يجب أن يتكون من 8 أحرف أو أرقام صحيحة.');
      return;
    }

    try {
      const group = await joinGroup.mutateAsync(code);
      setActiveGroupId(group.id);
      toast.success(`تم الانضمام إلى "${group.name}" بنجاح`);
      handleClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'رمز الدعوة غير صحيح.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={tab === 'create' ? 'إنشاء مجموعة سكن جديدة' : 'الانضمام عبر رمز الدعوة'}
      description="يمكنك إدارة أكثر من شقة أو سكن مشترك في نفس الحساب."
    >
      <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 mb-5">
        <button
          type="button"
          onClick={() => {
            setTab('create');
            setFormError(null);
          }}
          className={cn(
            'flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors',
            tab === 'create' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          )}
        >
          <Plus className="h-4 w-4" />
          مجموعة جديدة
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('join');
            setFormError(null);
          }}
          className={cn(
            'flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-medium transition-colors',
            tab === 'join' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          )}
        >
          <KeyRound className="h-4 w-4" />
          انضمام برمز
        </button>
      </div>

      {formError && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {formError}
        </div>
      )}

      {tab === 'create' ? (
        <form onSubmit={handleCreate} className="space-y-4">
          <Input
            label="اسم السكن أو المجموعة"
            placeholder="مثال: شقة مدينة نصر"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <Textarea
            label="وصف (اختياري)"
            placeholder="مثال: مصروفات شقة الدور الرابع - شارع عباس العقاد"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={handleClose}>
              إلغاء
            </Button>
            <Button type="submit" isLoading={createGroup.isPending}>
              إنشاء المجموعة
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleJoin} className="space-y-4">
          <Input
            label="رمز الدعوة"
            placeholder="مثال: K7MP4Q9X"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase().slice(0, 8))}
            className="text-center font-mono text-lg tracking-[0.2em] uppercase"
            dir="ltr"
            hint="احصل على الرمز المكون من 8 خانات من أحد أعضاء السكن."
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={handleClose}>
              إلغاء
            </Button>
            <Button type="submit" isLoading={joinGroup.isPending}>
              انضمام للمجموعة
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
