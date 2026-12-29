import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useGroups } from '@/hooks/useGroups';
import type { Group } from '@/types/database';

const STORAGE_KEY = 'sakanshare_active_group_id';

interface GroupContextValue {
  groups: Group[];
  activeGroup: Group | null;
  activeGroupId: string | null;
  isLoading: boolean;
  error: Error | null;
  setActiveGroupId: (groupId: string) => void;
  refetchGroups: () => void;
}

const GroupContext = createContext<GroupContextValue | null>(null);

export function GroupProvider({ children }: { children: ReactNode }) {
  const { data: groups = [], isLoading, error, refetch } = useGroups();
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  });

  const setActiveGroupId = useCallback((groupId: string) => {
    setSelectedId(groupId);
    try {
      localStorage.setItem(STORAGE_KEY, groupId);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  useEffect(() => {
    if (groups.length === 0) return;
    if (!selectedId || !groups.some((g) => g.id === selectedId)) {
      setActiveGroupId(groups[0].id);
    }
  }, [groups, selectedId, setActiveGroupId]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedId) ?? groups[0] ?? null,
    [groups, selectedId]
  );

  const value = useMemo<GroupContextValue>(
    () => ({
      groups,
      activeGroup,
      activeGroupId: activeGroup?.id ?? null,
      isLoading,
      error: (error as Error | null) ?? null,
      setActiveGroupId,
      refetchGroups: () => {
        void refetch();
      },
    }),
    [groups, activeGroup, isLoading, error, setActiveGroupId, refetch]
  );

  return <GroupContext.Provider value={value}>{children}</GroupContext.Provider>;
}

export function useActiveGroup(): GroupContextValue {
  const ctx = useContext(GroupContext);
  if (!ctx) throw new Error('useActiveGroup must be used inside GroupProvider');
  return ctx;
}
