import { useState } from 'react';
import type { BcElementProps } from '@acme/bc-module-kit';
import { confirmDialogName } from '../../../bc-dev-shell-vue/test-app/module/names';

interface Props {
  userTask: { title: Record<string, string>; details?: { amount?: number }; claim: () => Promise<void> };
  language: string;
  currentUser?: { id: string; groups?: { id: string }[] };
  showNotification: BcElementProps['showNotification'];
  openDialog: BcElementProps['openDialog'];
  request: BcElementProps['request'];
}

export default function ReviewForm({ userTask, language, currentUser, showNotification, openDialog, request }: Props) {
  const [outcome, setOutcome] = useState('');
  const attempt = async (what: () => Promise<unknown>) => {
    try {
      setOutcome(`done ${await what()}`);
    } catch (error) {
      setOutcome((error as Error).message);
    }
  };
  return (
    <section>
      <h2 data-testid="form-heading">Review: {userTask.title.en}</h2>
      <p data-testid="form-amount">Amount {userTask.details?.amount}</p>
      <p data-testid="form-language">Language {language}</p>
      <p data-testid="form-user">User {currentUser?.id ?? 'nobody'}{currentUser?.groups?.length ? ` groups ${currentUser.groups.map((group) => group.id)}` : ''}</p>
      <button data-testid="notify" onClick={() => showNotification({ level: 'success', text: 'Saved' })}>Notify</button>
      <button data-testid="notify-sticky" onClick={() => showNotification({ level: 'warning', text: 'Look here', sticky: true })}>Notify sticky</button>
      <button data-testid="open-dialog" onClick={() => attempt(() => openDialog({ element: confirmDialogName, entry: 'ConfirmDialog' }, { question: 'Sign it?' }))}>Open dialog</button>
      <button data-testid="claim" onClick={() => attempt(() => userTask.claim())}>Claim</button>
      <button data-testid="unknown" onClick={() => attempt(() => request('cockpit.somethingElse'))}>Unknown</button>
      <p data-testid="outcome">{outcome}</p>
    </section>
  );
}
