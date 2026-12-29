import { z } from 'zod';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from '@/i18n/ar';
import { parseEgpToPiasters } from './money';

const positiveMoneyString = z
  .string()
  .trim()
  .min(1, 'المبلغ مطلوب.')
  .refine(
    (val) => {
      try {
        return parseEgpToPiasters(val) > 0;
      } catch {
        return false;
      }
    },
    { message: 'أدخل مبلغاً أكبر من صفر وبحد أقصى رقمين عشريين.' }
  )
  .refine(
    (val) => {
      try {
        return parseEgpToPiasters(val) <= 10_000_000 * 100;
      } catch {
        return false;
      }
    },
    { message: 'المبلغ يتجاوز الحد المسموح به.' }
  );

export const expenseFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, 'عنوان المصروف يجب أن يكون حرفين على الأقل.')
    .max(120, 'عنوان المصروف طويل جداً (الحد الأقصى 120 حرفاً).'),
  amount: positiveMoneyString,
  category: z.enum(EXPENSE_CATEGORIES as [string, ...string[]], {
    errorMap: () => ({ message: 'اختر تصنيف المصروف.' }),
  }),
  expense_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'اختر تاريخاً صحيحاً.'),
  description: z
    .string()
    .max(600, 'الوصف طويل جداً (الحد الأقصى 600 حرف).')
    .optional(),
  split_type: z.enum(['equal', 'custom']),
});

export type ExpenseFormValues = z.infer<typeof expenseFormSchema>;

export const settlementFormSchema = z.object({
  to_user_id: z.string().uuid('اختر العضو المستلم للدفعة.'),
  amount: positiveMoneyString,
  payment_method: z.enum(PAYMENT_METHODS as [string, ...string[]], {
    errorMap: () => ({ message: 'اختر طريقة الدفع.' }),
  }),
  payment_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'اختر تاريخاً صحيحاً.'),
  note: z
    .string()
    .max(400, 'الملاحظة طويلة جداً (الحد الأقصى 400 حرف).')
    .optional(),
});

export type SettlementFormValues = z.infer<typeof settlementFormSchema>;
