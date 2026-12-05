import type { UserTask } from './generated/official-gui-api';

// The organisation wants claiming hard: the user claims a task before working on it.
export const claimingIsHard = true;

export type WhyBarrier = 'suspended' | 'claim';

// Why a barrier lies over the page of the task; none for a task which has ended.
export const whyBarrierLiesOver = (task: UserTask | undefined, userId: string | undefined): WhyBarrier | undefined => {
  if (!task || task.endedAt) return undefined;
  if (task.suspendedAt) return 'suspended';
  if (claimingIsHard && task.assignee?.id !== userId) return 'claim';
  return undefined;
};
