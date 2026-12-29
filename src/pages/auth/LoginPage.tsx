import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { ar } from '@/i18n/ar';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Input } from '@/components/ui';
import { SetupBanner } from '@/components/layout/SetupBanner';

export function LoginPage() {
  const { signIn, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isConfigured) {
      setError('يرجى إعداد بيانات Supabase أولاً في ملف .env.local.');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email.trim(), password);
      toast.success('مرحباً بعودتك!');
      navigate('/');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(
        msg.toLowerCase().includes('invalid login')
          ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'
          : msg || 'تعذّر تسجيل الدخول، حاول مرة أخرى.'
      );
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
          <h2 className="text-lg font-semibold text-slate-900 mb-1">تسجيل الدخول</h2>
          <p className="text-sm text-slate-500 mb-5">ادخل إلى حسابك لمتابعة مصروفات السكن.</p>

          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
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
              placeholder="••••••••"
              startIcon={<Lock className="h-4 w-4" />}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
            <Button type="submit" size="lg" className="w-full" isLoading={submitting}>
              دخول
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-600">
            ليس لديك حساب؟{' '}
            <Link to="/register" className="font-semibold text-brand-700 hover:underline">
              إنشاء حساب جديد
            </Link>
          </p>
        </Card>
      </div>
    </div>
  );
}
