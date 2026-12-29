import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, Lock, Mail, User } from 'lucide-react';
import { toast } from 'sonner';
import { ar } from '@/i18n/ar';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Input } from '@/components/ui';
import { SetupBanner } from '@/components/layout/SetupBanner';

export function RegisterPage() {
  const { signUp, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [awaitingEmail, setAwaitingEmail] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isConfigured) {
      setError('يرجى إعداد بيانات Supabase أولاً في ملف .env.local.');
      return;
    }
    if (fullName.trim().length < 2) {
      setError('الاسم الكامل يجب أن يكون حرفين على الأقل.');
      return;
    }
    if (password.length < 6) {
      setError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.');
      return;
    }
    if (password !== confirmPassword) {
      setError('كلمتا المرور غير متطابقتين.');
      return;
    }

    setSubmitting(true);
    try {
      const { needsEmailConfirm } = await signUp(email.trim(), password, fullName.trim());
      if (needsEmailConfirm) {
        setAwaitingEmail(true);
      } else {
        toast.success('تم إنشاء حسابك بنجاح!');
        navigate('/');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر إنشاء الحساب.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-brand-50/70 via-surface-canvas to-surface-canvas">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-700 text-white shadow-elevated">
            <Building2 className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{ar.appName}</h1>
          <p className="text-sm text-slate-600">{ar.appSubtitle}</p>
        </div>

        {!isConfigured && <SetupBanner />}

        <Card className="p-6">
          {awaitingEmail ? (
            <div className="text-center space-y-3 py-4">
              <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
              <h2 className="text-lg font-semibold text-slate-900">تحقق من بريدك الإلكتروني</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                أرسلنا رابط تأكيد إلى <span className="font-medium ltr-num">{email}</span>. بعد تفعيل
                حسابك يمكنك تسجيل الدخول مباشرة.
              </p>
              <Link to="/login" className="inline-block pt-2">
                <Button variant="outline">العودة لتسجيل الدخول</Button>
              </Link>
            </div>
          ) : (
            <>
              <h2 className="text-lg font-semibold text-slate-900 mb-1">إنشاء حساب جديد</h2>
              <p className="text-sm text-slate-500 mb-5">ابدأ بتنظيم مصروفات شقتك في دقائق.</p>

              {error && (
                <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="الاسم الكامل"
                  placeholder="مثال: عمر أحمد"
                  startIcon={<User className="h-4 w-4" />}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
                <Input
                  label="البريد الإلكتروني"
                  type="email"
                  dir="ltr"
                  placeholder="omar@example.com"
                  startIcon={<Mail className="h-4 w-4" />}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
                <Input
                  label="كلمة المرور"
                  type="password"
                  dir="ltr"
                  placeholder="6 أحرف على الأقل"
                  startIcon={<Lock className="h-4 w-4" />}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                />
                <Input
                  label="تأكيد كلمة المرور"
                  type="password"
                  dir="ltr"
                  placeholder="أعد كتابة كلمة المرور"
                  startIcon={<Lock className="h-4 w-4" />}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                />
                <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
                  إنشاء الحساب
                </Button>
              </form>

              <p className="mt-5 text-center text-sm text-slate-600">
                لديك حساب بالفعل؟{' '}
                <Link to="/login" className="font-semibold text-brand-700 hover:underline">
                  تسجيل الدخول
                </Link>
              </p>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
