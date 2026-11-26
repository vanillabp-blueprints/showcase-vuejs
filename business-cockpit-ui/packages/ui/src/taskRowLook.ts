import type { UserTask } from './generated/official-gui-api';

export type TaskState = 'active' | 'completed' | 'cancelled' | 'suspended';

// The end decides before the suspension: a task cancelled while suspended is cancelled.
export const stateOf = (task: UserTask): TaskState => {
  if (task.endedAt) return task.endReason === 'CANCELLED' ? 'cancelled' : 'completed';
  return task.suspendedAt ? 'suspended' : 'active';
};

export const isUnread = (task: UserTask): boolean => !task.read;
