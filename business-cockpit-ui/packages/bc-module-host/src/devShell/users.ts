/** The id which the simulator takes for "sign out". */
export const NO_USER = '---';

/** The entries of the user drop-down: "No user" first, then the users of the simulator. */
export const userChoices = (userIds: string[]): { value: string; title: string }[] => [
  { value: NO_USER, title: 'No user' },
  ...userIds.map((id) => ({ value: id, title: id })),
];

/** What the start page says in place of the workflow modules. `undefined` when there are modules to show. */
export const whyNoModulesAreShown = (isUserChosen: boolean, moduleIds: string[]): string | undefined => {
  if (!isUserChosen) return 'Choose a user to see workflow modules.';
  return moduleIds.length === 0 ? 'The chosen user sees no workflow module.' : undefined;
};
