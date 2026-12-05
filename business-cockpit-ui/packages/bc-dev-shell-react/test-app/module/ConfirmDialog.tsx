export default function ConfirmDialog({ data, closeDialog }: { data: { question: string }; closeDialog: (result?: unknown) => Promise<void> }) {
  return (
    <section>
      <p data-testid="dialog-question">{data.question}</p>
      <button data-testid="dialog-yes" onClick={() => closeDialog('yes')}>Yes</button>
      <button data-testid="dialog-no" onClick={() => closeDialog('no')}>No</button>
    </section>
  );
}
