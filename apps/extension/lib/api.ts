import type { CreateGoalInput, SaveSourceInput } from '@goalgist/shared';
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

export type SourceStatus = 'queued' | 'processing' | 'ready' | 'failed';

export type Source = {
  id: string;
  type: 'page' | 'selection' | 'youtube' | 'pdf';
  url: string;
  title: string;
  note: string | null;
  status: SourceStatus;
  error: string | null;
  key_points: { point: string; timestampSec: number | null }[];
  created_at: string;
};

export const api = {
  listGoals: () => request<{ goals: Goal[] }>('/api/goals').then((r) => r.goals),
  createGoal: (input: CreateGoalInput) =>
    request<{ goal: Goal }>('/api/goals', { method: 'POST', body: JSON.stringify(input) }).then((r) => r.goal),
  saveSource: (input: SaveSourceInput) =>
    request<{ source: Source }>('/api/sources', { method: 'POST', body: JSON.stringify(input) }).then((r) => r.source),
  listSources: (goalId: string) =>
    request<{ sources: Source[] }>(`/api/goals/${goalId}/sources`).then((r) => r.sources),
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
