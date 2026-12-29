# سكن شير — SakanShare

تطبيق ويب متكامل، حديث، ومتجاوب لإدارة مصروفات السكن المشترك (عربي أولاً مع دعم كامل لـ RTL وعملة الجنيه المصري `EGP / ج.م`).

## التقنيات المستخدمة
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts, TanStack Query, React Router, Zod
- **Backend:** Supabase (PostgreSQL, Auth, Row Level Security, Private Storage)
- **Testing:** Vitest (اختبارات منطق الحسابات والتقسيم والأرصدة)

## تشغيل المشروع محلياً

1. تثبيت الحزم:
   ```bash
   npm install
   ```
2. إعداد قاعدة البيانات في Supabase:
   نفّذ ملفات الهجرة بالترتيب داخل **SQL Editor** في مشروع Supabase الخاص بك:
   - `supabase/migrations/0001_init_schema.sql`
   - `supabase/migrations/0002_functions_triggers.sql`
   - `supabase/migrations/0003_rls_policies.sql`
   - `supabase/migrations/0004_storage_policies.sql`
   ثم نفّذ `supabase/verify_rls.sql` للتحقق من تفعيل RLS والـ Storage والـ RPCs.
3. إعداد متغيرات البيئة:
   انسخ `.env.example` إلى `.env.local` وأضف بيانات مشروعك:
   ```env
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
   ```
   > **مهم:** لا تضع أبداً مفتاح `service_role` أو `sb_secret_` في الواجهة الأمامية.
4. تشغيل خادم التطوير:
   ```bash
   npm run dev
   ```

## الأوامر المتاحة
- `npm run test` — تشغيل اختبارات Vitest للعمليات المالية والتقسيم والأرصدة.
- `npm run typecheck` — التحقق من أنواع TypeScript.
- `npm run build` — بناء نسخة الإنتاج.

## المزايا الأمنية والمحاسبية
- جميع الحسابات المالية تجري بوحدة **القرش الصحيح** (`1 ج.م = 100 قرش`) لتفادي أخطاء الفاصلة العائمة.
- توزيع القروش المتبقية في التقسيم المتساوي يتم بشكل حتمي: الدافع أولاً إن كان مشاركاً، وإلا حسب الترتيب الثابت لمعرّف العضو.
- نصيب الدافع نفسه لا يُحسب أبداً كدين عليه.
- الإيصالات تُحفظ في **Bucket خاص (`receipts`)** وتُعرض فقط بروابط موقّتة (`Signed URLs`) لمدة 5 دقائق لأعضاء المجموعة.
- التسويات والدفعات لا تخفّض الأرصدة إلا بعد **تأكيد المستلم** (محمي بـ RLS و Trigger آلة حالات في PostgreSQL).
- عزل كامل بين المجموعات عبر Row Level Security و Foreign Keys مركّبة.
