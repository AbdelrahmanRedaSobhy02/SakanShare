import { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { ar } from '@/i18n/ar';
import { useAuth } from '@/context/AuthContext';
import { useActiveGroup } from '@/context/GroupContext';
import { useGroupMembers, useLeaveGroup, useRegenerateInviteCode } from '@/hooks/useGroups';
import { Avatar, Badge, Button, Card, CardHeader, CardTitle, EmptyState, Skeleton } from '@/components/ui';
import { CreateJoinGroupModal } from '@/components/groups/CreateJoinGroupModal';
import { cn } from '@/lib/cn';

export function GroupsPage() {
  const { user } = useAuth();
  const { groups, activeGroup, setActiveGroupId, isLoading } = useActiveGroup();
  const { data: members = [], isLoading: membersLoading } = useGroupMembers(activeGroup?.id ?? null);
  const regenerate = useRegenerateInviteCode();
  const leaveGroup = useLeaveGroup();

  const [modalOpen, setModalOpen] = useState(false);
  const [modalTab, setModalTab] = useState<'create' | 'join'>('create');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const myMembership = members.find((m) => m.user_id === user?.id);
  const isAdmin = myMembership?.role === 'owner' || myMembership?.role === 'admin';
  const activeMembers = members.filter((m) => m.is_active);
  const formerMembers = members.filter((m) => !m.is_active);

  const handleCopy = async (code: string, groupId: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedId(groupId);
      toast.success('تم نسخ رمز الدعوة');
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      toast.error('تعذّر نسخ الرمز');
    }
  };

  const handleRegenerate = async () => {
    if (!activeGroup) return;
    try {
      await regenerate.mutateAsync(activeGroup.id);
      toast.success('تم إنشاء رمز دعوة جديد وإبطال الرمز القديم');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر تجديد الرمز');
    }
  };

  const handleLeave = async () => {
    if (!activeGroup) return;
    if (!window.confirm(`هل أنت متأكد من مغادرة "${activeGroup.name}"؟ يجب أن تكون جميع أرصدتك صفر.`)) {
      return;
    }
    try {
      await leaveGroup.mutateAsync(activeGroup.id);
      toast.success('تمت مغادرة المجموعة بنجاح');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر مغادرة المجموعة');
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-44" />
        <Skeleton className="h-60" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">مجموعات السكن</h1>
          <p className="text-sm text-slate-500">أدر شققك المشتركة، رموز الدعوة، والأعضاء.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            leftIcon={<KeyRound className="h-4 w-4" />}
            onClick={() => {
              setModalTab('join');
              setModalOpen(true);
            }}
          >
            انضمام برمز
          </Button>
          <Button
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setModalTab('create');
              setModalOpen(true);
            }}
          >
            مجموعة جديدة
          </Button>
        </div>
      </div>

      {groups.length === 0 ? (
        <EmptyState
          icon={<Users className="h-6 w-6" />}
          title="لا توجد مجموعات سكن بعد"
          description="أنشئ مجموعة جديدة لشقتك أو انضم إلى مجموعة موجودة باستخدام رمز الدعوة."
          action={
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  setModalTab('create');
                  setModalOpen(true);
                }}
              >
                إنشاء مجموعة
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setModalTab('join');
                  setModalOpen(true);
                }}
              >
                انضمام برمز
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Group list */}
          <div className="space-y-3">
            {groups.map((group) => {
              const selected = group.id === activeGroup?.id;
              return (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => setActiveGroupId(group.id)}
                  className={cn(
                    'w-full text-start card-base p-4 transition-all',
                    selected
                      ? 'border-brand-600 ring-2 ring-brand-500/15 bg-brand-50/30'
                      : 'hover:border-slate-300'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 truncate">{group.name}</h3>
                      {group.description && (
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                          {group.description}
                        </p>
                      )}
                    </div>
                    {selected && <Badge variant="brand">نشطة</Badge>}
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                    <span>العملة: {ar.currency}</span>
                    <span className="font-mono font-semibold text-slate-700 ltr-num">
                      {group.invite_code}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active group details + invite + members */}
          {activeGroup && (
            <div className="lg:col-span-2 space-y-5">
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle className="text-lg">{activeGroup.name}</CardTitle>
                    {activeGroup.description && (
                      <p className="text-sm text-slate-500 mt-0.5">{activeGroup.description}</p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    leftIcon={<LogOut className="h-4 w-4" />}
                    onClick={handleLeave}
                    isLoading={leaveGroup.isPending}
                  >
                    مغادرة
                  </Button>
                </CardHeader>

                <div className="rounded-xl border border-brand-200 bg-brand-50/60 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-brand-800">رمز الدعوة الخاص بالمجموعة</p>
                    <p className="mt-1 font-mono text-xl sm:text-2xl font-bold tracking-[0.12em] sm:tracking-[0.2em] text-brand-900 ltr-num">
                      {activeGroup.invite_code}
                    </p>
                    <p className="text-xs text-brand-700 mt-1">
                      شارك هذا الرمز مع زملائك في السكن للانضمام مباشرة.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={
                        copiedId === activeGroup.id ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )
                      }
                      onClick={() => handleCopy(activeGroup.invite_code, activeGroup.id)}
                    >
                      {copiedId === activeGroup.id ? ar.common.copied : ar.common.copyCode}
                    </Button>
                    {isAdmin && (
                      <Button
                        variant="ghost"
                        size="sm"
                        leftIcon={<RefreshCw className="h-4 w-4" />}
                        onClick={handleRegenerate}
                        isLoading={regenerate.isPending}
                      >
                        تجديد الرمز
                      </Button>
                    )}
                  </div>
                </div>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>أعضاء المجموعة ({activeMembers.length})</CardTitle>
                </CardHeader>

                {membersLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-14" />
                    <Skeleton className="h-14" />
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activeMembers.map((member) => {
                      const name = member.profile?.full_name ?? 'عضو';
                      const isMe = member.user_id === user?.id;
                      return (
                        <div
                          key={member.user_id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar name={name} src={member.profile?.avatar_url} size="md" />
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900 truncate">
                                {name}{' '}
                                {isMe && (
                                  <span className="text-xs font-normal text-slate-500">(أنت)</span>
                                )}
                              </p>
                              {member.profile?.phone && (
                                <p className="text-xs text-slate-500 ltr-num">
                                  {member.profile.phone}
                                </p>
                              )}
                            </div>
                          </div>
                          <Badge
                            variant={
                              member.role === 'owner'
                                ? 'brand'
                                : member.role === 'admin'
                                  ? 'info'
                                  : 'neutral'
                            }
                          >
                            {(member.role === 'owner' || member.role === 'admin') && (
                              <Shield className="h-3 w-3" />
                            )}
                            {ar.roles[member.role]}
                          </Badge>
                        </div>
                      );
                    })}

                    {formerMembers.length > 0 && (
                      <div className="pt-4">
                        <p className="text-xs font-medium text-slate-500 mb-2">
                          أعضاء سابقون ({formerMembers.length}) — محفوظون لضمان دقة السجل المالي
                        </p>
                        {formerMembers.map((member) => (
                          <div
                            key={member.user_id}
                            className="py-2 flex items-center justify-between opacity-65"
                          >
                            <div className="flex items-center gap-2.5">
                              <Avatar
                                name={member.profile?.full_name ?? 'عضو سابق'}
                                src={member.profile?.avatar_url}
                                size="sm"
                              />
                              <span className="text-sm text-slate-700">
                                {member.profile?.full_name ?? 'عضو سابق'}
                              </span>
                            </div>
                            <Badge variant="neutral">غادر</Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            </div>
          )}
        </div>
      )}

      <CreateJoinGroupModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        defaultTab={modalTab}
      />
    </div>
  );
}
