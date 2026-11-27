/** The id which the simulator takes for "sign out". */
export const NO_USER = '---';

/** The entries of the user drop-down: "No user" first, then the users of the simulator. */
export const userChoices = (userIds: string[]): { value: string; title: string }[] => [
  { value: NO_USER, title: 'No user' },
  ...userIds.map((id) => ({ value: id, title: id })),
];
