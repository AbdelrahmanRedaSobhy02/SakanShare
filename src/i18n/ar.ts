export type ExpenseCategory =
  | 'rent'
  | 'electricity'
  | 'water'
  | 'gas'
  | 'internet'
  | 'groceries'
  | 'cleaning'
  | 'maintenance'
  | 'other';

export type SplitType = 'equal' | 'custom';
export type PaymentMethod = 'cash' | 'instapay';
export type SettlementStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';
export type GroupRole = 'owner' | 'admin' | 'member';

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'rent',
  'electricity',
  'water',
  'gas',
  'internet',
  'groceries',
  'cleaning',
  'maintenance',
  'other',
];

export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'instapay'];

export const ar = {
  appName: 'سكن شير',
  appSubtitle: 'إدارة مصروفات السكن المشترك',
  currency: 'ج.م',
  currencyCode: 'EGP',
  nav: {
    dashboard: 'الرئيسية',
    expenses: 'المصروفات',
    balances: 'الأرصدة',
    settlements: 'التسويات',
    groups: 'المجموعات',
    profile: 'حسابي',
    addExpense: 'إضافة مصروف',
  },
  categories: {
    rent: 'الإيجار',
    electricity: 'الكهرباء',
    water: 'المياه',
    gas: 'الغاز',
    internet: 'الإنترنت',
    groceries: 'البقالة والطعام',
    cleaning: 'النظافة',
    maintenance: 'الصيانة',
    other: 'أخرى',
  } satisfies Record<ExpenseCategory, string>,
  paymentMethods: {
    cash: 'نقداً (كاش)',
    instapay: 'إنستاباي (InstaPay)',
  } satisfies Record<PaymentMethod, string>,
  settlementStatus: {
    pending: 'بانتظار التأكيد',
    confirmed: 'مؤكدة',
    rejected: 'مرفوضة',
    cancelled: 'ملغاة',
  } satisfies Record<SettlementStatus, string>,
  roles: {
    owner: 'المؤسس',
    admin: 'مشرف',
    member: 'عضو',
  } satisfies Record<GroupRole, string>,
  splitTypes: {
    equal: 'تقسيم متساوٍ',
    custom: 'مبالغ مخصصة',
  } satisfies Record<SplitType, string>,
  common: {
    save: 'حفظ',
    saving: 'جارٍ الحفظ...',
    cancel: 'إلغاء',
    close: 'إغلاق',
    edit: 'تعديل',
    delete: 'حذف',
    confirm: 'تأكيد',
    reject: 'رفض',
    retry: 'إعادة المحاولة',
    search: 'بحث...',
    all: 'الكل',
    loading: 'جارٍ التحميل...',
    copied: 'تم النسخ',
    copyCode: 'نسخ الرمز',
    today: 'اليوم',
    optional: 'اختياري',
    required: 'مطلوب',
    noData: 'لا توجد بيانات بعد',
    unexpectedError: 'حدث خطأ غير متوقع، حاول مرة أخرى.',
    configMissingTitle: 'إعدادات Supabase غير مكتملة',
    configMissingBody:
      'يرجى إنشاء ملف .env.local وإضافة VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY لربط التطبيق بقاعدة البيانات.',
  },
} as const;
