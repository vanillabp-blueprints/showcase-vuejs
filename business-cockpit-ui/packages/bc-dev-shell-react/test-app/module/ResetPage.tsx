export default function ResetPage({ currentUser, language }: { currentUser?: { id?: string }; language: string }) {
  return (
    <section>
      <h2>Reset the data</h2>
      <p data-testid="reset-user">User {currentUser?.id ?? 'nobody'}</p>
      <p data-testid="reset-language">Language {language}</p>
    </section>
  );
}
