import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import type { Group, GroupMember, Profile } from '@/types/database';

export function useGroups() {
  const { user, isConfigured } = useAuth();
  return useQuery({
    queryKey: ['groups', user?.id],
    enabled: Boolean(user && isConfigured),
    queryFn: async (): Promise<Group[]> => {
      const { data, error } = await supabase
        .from('groups')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as Group[];
    },
  });
}

export function useGroupMembers(groupId: string | null) {
  const { user, isConfigured } = useAuth();
  return useQuery({
    queryKey: ['group-members', groupId],
    enabled: Boolean(user && groupId && isConfigured),
    queryFn: async (): Promise<GroupMember[]> => {
      const { data, error } = await supabase
        .from('group_members')
        .select(
          'group_id, user_id, role, is_active, joined_at, left_at, profile:profiles(id, full_name, avatar_url, phone, created_at, updated_at)'
        )
        .eq('group_id', groupId!)
        .order('joined_at', { ascending: true });
      if (error) throw error;

      return (data ?? []).map((row) => ({
        group_id: row.group_id as string,
        user_id: row.user_id as string,
        role: row.role as GroupMember['role'],
        is_active: row.is_active as boolean,
        joined_at: row.joined_at as string,
        left_at: (row.left_at as string | null) ?? null,
        profile: (Array.isArray(row.profile) ? row.profile[0] : row.profile) as Profile | undefined,
      }));
    },
  });
}

export function useCreateGroup() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (input: { name: string; description?: string }): Promise<Group> => {
      const { data, error } = await supabase.rpc('create_group', {
        p_name: input.name.trim(),
        p_description: input.description?.trim() || null,
      });
      if (error) throw error;
      return data as Group;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups', user?.id] });
    },
  });
}

export function useJoinGroup() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (inviteCode: string): Promise<Group> => {
      const { data, error } = await supabase.rpc('join_group_by_invite_code', {
        p_code: inviteCode.trim().toUpperCase(),
      });
      if (error) throw error;
      return data as Group;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups', user?.id] });
    },
  });
}

export function useRegenerateInviteCode() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (groupId: string): Promise<string> => {
      const { data, error } = await supabase.rpc('regenerate_invite_code', {
        p_group_id: groupId,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups', user?.id] });
    },
  });
}

export function useLeaveGroup() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (groupId: string): Promise<void> => {
      const { error } = await supabase.rpc('leave_group', {
        p_group_id: groupId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['groups', user?.id] });
    },
  });
}
