import type { User } from './generated/official-gui-api';

const firstLetterOf = (word: string): string => word.charAt(0).toUpperCase();

// The initials come from the long form of the name. Without one they come from the user id,
// which may be a single word, so one word gives its first two letters.
export const initialsOf = (user: Pick<User, 'id' | 'display'>): string => {
  const words = (user.display ?? user.id).split(/[\s._@-]+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return firstLetterOf(words[0]) + firstLetterOf(words[words.length - 1]);
};

export const shortFormOf = (user: Pick<User, 'id' | 'display' | 'displayShort'>): string =>
  user.displayShort ?? user.display ?? user.id;
