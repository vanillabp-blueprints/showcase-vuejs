import type { BcElementProps } from '@acme/bc-module-kit';

interface Props {
  data: { question: string };
  closeDialog: (result?: unknown) => Promise<void>;
  showNotification: BcElementProps['showNotification'];
}

export default function ConfirmDialog({ data, closeDialog, showNotification }: Props) {
  return (
    <section>
      <p data-testid="dialog-question">{data.question}</p>
      <input data-testid="dialog-remark" aria-label="Remark" />
      <button data-testid="dialog-notify" onClick={() => showNotification({ level: 'info', text: 'Checked' })}>Check</button>
      <button data-testid="dialog-yes" onClick={() => closeDialog('yes')}>Yes</button>
      <button data-testid="dialog-no" onClick={() => closeDialog('no')}>No</button>
    </section>
  );
}
