import type { CreateGoalInput } from '@goalgist/shared';
import { API_URL } from './config';
import { supabase } from './supabase';

export type Goal = {
  id: string;
  name: string;
  description: string | null;
  level: string;
  hours_per_week: number;
  finish_line: string;
  stage: string;
  created_at: string;
};

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Not signed in');

  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
  return body as T;
}

export const api = {
  listGoals: () => request<{ goals: Goal[] }>('/api/goals').then((r) => r.goals),
  createGoal: (input: CreateGoalInput) =>
    request<{ goal: Goal }>('/api/goals', { method: 'POST', body: JSON.stringify(input) }).then((r) => r.goal),
};

const LAST_GOAL_KEY = 'goalgist:lastGoalId';

export async function getLastGoalId(): Promise<string | null> {
  const result = await browser.storage.local.get(LAST_GOAL_KEY);
  const value = result[LAST_GOAL_KEY];
  return typeof value === 'string' ? value : null;
}

export async function setLastGoalId(id: string): Promise<void> {
  await browser.storage.local.set({ [LAST_GOAL_KEY]: id });
}
