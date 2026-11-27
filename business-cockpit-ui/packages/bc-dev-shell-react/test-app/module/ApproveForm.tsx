export default function ApproveForm({ userTask }: { userTask: { title: Record<string, string> } }) {
  return (
    <section>
      <h2 data-testid="form-heading">Approve: {userTask.title.en}</h2>
    </section>
  );
}
