import type { BcElementProps } from '@acme/bc-module-kit';

interface Props {
  userTask: { title: Record<string, string>; details?: { amount?: number } };
  language: string;
  showNotification: BcElementProps['showNotification'];
}

export default function ReviewForm({ userTask, language, showNotification }: Props) {
  return (
    <section>
      <h2 data-testid="form-heading">Review: {userTask.title.en}</h2>
      <p data-testid="form-amount">Amount {userTask.details?.amount}</p>
      <p data-testid="form-language">Language {language}</p>
      <button data-testid="notify" onClick={() => showNotification({ level: 'success', text: 'Saved' })}>Notify</button>
      <button data-testid="notify-sticky" onClick={() => showNotification({ level: 'warning', text: 'Look here', sticky: true })}>Notify sticky</button>
    </section>
  );
}
