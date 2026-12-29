import { useEffect, useRef, useState } from 'react';
import { Camera, LogOut, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/lib/supabase';
import { Avatar, Button, Card, Input } from '@/components/ui';

const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_SIZE = 2 * 1024 * 1024; // 2 MB

export function ProfilePage() {
  const { user, profile, refreshProfile, signOut } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setFullName(profile?.full_name ?? '');
    setPhone(profile?.phone ?? '');
  }, [profile]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      toast.error('الاسم الكامل يجب أن يكون بين حرفين و80 حرفاً.');
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: trimmedName,
          phone: phone.trim() || null,
        })
        .eq('id', user.id);
      if (error) throw error;
      await refreshProfile();
      toast.success('تم تحديث الملف الشخصي بنجاح');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر حفظ التعديلات');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      toast.error('يُسمح فقط بصور JPEG أو PNG أو WebP.');
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      toast.error('حجم الصورة يجب ألا يتجاوز 2 ميجابايت.');
      return;
    }

    setUploadingAvatar(true);
    try {
      const ext = file.type.split('/')[1] === 'jpeg' ? 'jpg' : file.type.split('/')[1];
      const path = `${user.id}/avatar-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true, contentType: file.type });
      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage.from('avatars').getPublicUrl(path);
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ avatar_url: urlData.publicUrl })
        .eq('id', user.id);
      if (updateError) throw updateError;

      await refreshProfile();
      toast.success('تم تحديث الصورة الشخصية بنجاح');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر رفع الصورة');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const displayName = profile?.full_name ?? user?.email?.split('@')[0] ?? 'المستخدم';

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">الملف الشخصي</h1>
        <p className="text-sm text-slate-500">إدارة بياناتك الشخصية وصورة الحساب.</p>
      </div>

      <Card className="space-y-6">
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative">
            <Avatar name={displayName} src={profile?.avatar_url} size="xl" />
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              aria-label="تغيير الصورة الشخصية"
              className="absolute bottom-0 end-0 flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 text-white shadow-md hover:bg-brand-800 transition-colors disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleAvatarChange}
            />
          </div>
          <div className="text-center sm:text-start">
            <h2 className="text-lg font-semibold text-slate-900">{displayName}</h2>
            <p className="text-sm text-slate-500 ltr-num">{user?.email}</p>
            <p className="text-xs text-slate-400 mt-1">
              {uploadingAvatar ? 'جارٍ رفع الصورة...' : 'JPEG / PNG / WebP حتى 2 ميجابايت'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4 pt-2 border-t border-slate-100">
          <Input
            label="الاسم الكامل"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <Input
            label="البريد الإلكتروني"
            value={user?.email ?? ''}
            dir="ltr"
            disabled
            hint="لا يمكن تغيير البريد الإلكتروني من هنا."
          />
          <Input
            label="رقم الهاتف / InstaPay (اختياري)"
            placeholder="010xxxxxxxx"
            dir="ltr"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Button
              variant="ghost"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
              leftIcon={<LogOut className="h-4 w-4" />}
              onClick={() => void signOut()}
            >
              تسجيل الخروج
            </Button>
            <Button type="submit" isLoading={saving} leftIcon={<Save className="h-4 w-4" />}>
              حفظ التعديلات
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
