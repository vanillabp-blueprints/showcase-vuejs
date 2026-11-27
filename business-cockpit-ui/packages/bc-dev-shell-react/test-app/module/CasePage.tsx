import { useEffect, useState } from 'react';

type Title = { title: Record<string, string> };

export default function CasePage({ workflow }: { workflow: Title & { getUserTasks: (activeOnly: boolean, limited: boolean) => Promise<Title[]> } }) {
  const [userTasks, setUserTasks] = useState<Title[]>([]);
  useEffect(() => void workflow.getUserTasks(false, false).then(setUserTasks), [workflow]);
  return (
    <section>
      <h2 data-testid="form-heading">Case: {workflow.title.en}</h2>
      <ul>
        {userTasks.map((userTask) => <li key={userTask.title.en} data-testid="case-task">{userTask.title.en}</li>)}
      </ul>
    </section>
  );
}
