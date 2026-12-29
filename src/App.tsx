import { useState, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { GroupProvider, useActiveGroup } from '@/context/GroupContext';
import { useGroupMembers } from '@/hooks/useGroups';
import { useSettlements } from '@/hooks/useSettlements';
import { AppShell } from '@/components/layout/AppShell';
import { ExpenseFormModal } from '@/components/expenses/ExpenseFormModal';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ExpensesPage } from '@/pages/ExpensesPage';
import { BalancesPage } from '@/pages/BalancesPage';
import { SettlementsPage } from '@/pages/SettlementsPage';
import { GroupsPage } from '@/pages/groups/GroupsPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { PageSkeleton } from '@/components/ui';

function ProtectedShell({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { activeGroup } = useActiveGroup();
  const { data: members = [] } = useGroupMembers(activeGroup?.id ?? null);
  const { data: settlements = [] } = useSettlements(activeGroup?.id ?? null);
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen p-6 max-w-5xl mx-auto">
        <PageSkeleton />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const pendingForMe = settlements.filter(
    (s) => s.status === 'pending' && s.to_user_id === user.id
  ).length;

  return (
    <AppShell
      pendingCount={pendingForMe}
      onQuickAddExpense={activeGroup ? () => setQuickExpenseOpen(true) : undefined}
    >
      {children}
      {activeGroup && (
        <ExpenseFormModal
          open={quickExpenseOpen}
          onClose={() => setQuickExpenseOpen(false)}
          groupId={activeGroup.id}
          members={members}
        />
      )}
    </AppShell>
  );
}

function AppRoutes() {
  const { user, loading } = useAuth();
  const [quickExpenseOpen, setQuickExpenseOpen] = useState(false);

  return (
    <Routes>
      <Route
        path="/login"
        element={!loading && user ? <Navigate to="/" replace /> : <LoginPage />}
      />
      <Route
        path="/register"
        element={!loading && user ? <Navigate to="/" replace /> : <RegisterPage />}
      />
      <Route
        path="/"
        element={
          <ProtectedShell>
            <DashboardPage onAddExpense={() => setQuickExpenseOpen(true)} />
            <GlobalExpenseTrigger
              open={quickExpenseOpen}
              onClose={() => setQuickExpenseOpen(false)}
            />
          </ProtectedShell>
        }
      />
      <Route
        path="/expenses"
        element={
          <ProtectedShell>
            <ExpensesPage />
          </ProtectedShell>
        }
      />
      <Route
        path="/balances"
        element={
          <ProtectedShell>
            <BalancesPage />
          </ProtectedShell>
        }
      />
      <Route
        path="/settlements"
        element={
          <ProtectedShell>
            <SettlementsPage />
          </ProtectedShell>
        }
      />
      <Route
        path="/groups"
        element={
          <ProtectedShell>
            <GroupsPage />
          </ProtectedShell>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedShell>
            <ProfilePage />
          </ProtectedShell>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function GlobalExpenseTrigger({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { activeGroup } = useActiveGroup();
  const { data: members = [] } = useGroupMembers(activeGroup?.id ?? null);
  if (!activeGroup) return null;
  return (
    <ExpenseFormModal
      open={open}
      onClose={onClose}
      groupId={activeGroup.id}
      members={members}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <GroupProvider>
        <AppRoutes />
      </GroupProvider>
    </AuthProvider>
  );
}
