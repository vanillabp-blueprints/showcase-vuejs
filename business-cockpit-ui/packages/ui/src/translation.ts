export type Language = 'en' | 'de' | 'fr' | 'es';

export type Texts = {
  myTasks: string;
  allTasks: string;
  cases: string;
  notifications: string;
  language: string;
  logout: string;
  openMenu: string;
  backToList: string;
  inputMayBeLost: string;
  stay: string;
  leave: string;
  listIsElsewhere: string;
  lists: string;
  columnBusinessId: string;
  columnCaseKind: string;
  columnTitle: string;
  columnDue: string;
  columnAssignee: string;
  columnCandidateUsers: string;
  columnNotes: string;
  columnFollowUp: string;
  columnEnded: string;
  taskListLabel: string;
  listNotLoaded: string;
  cannotBeOpenedHere: string;
  listIsCapped: string;
  loading: string;
  taskNotLoaded: string;
  taskHasNoForm: string;
  giveBack: string;
  filterOpen: string;
  filterAllOpen: string;
  filterClosed: string;
  primaryFilters: string;
  legend: string;
  legendNew: string;
  legendChanged: string;
  legendRemoved: string;
  legendCompleted: string;
  legendCancelled: string;
  legendSuspended: string;
  toolClaim: string;
  toolPropose: string;
  toolMarkAsRead: string;
  toolMarkAsUnread: string;
  toolNote: string;
  toolbar: string;
  searchPerson: string;
  noPersonFound: string;
  removeCandidate: string;
  noteLabel: string;
  toolFollowUp: string;
  followUpDateLabel: string;
  setFollowUp: string;
  deleteFollowUp: string;
  save: string;
  cancel: string;
  claimTask: string;
  selectRow: string;
  actionFailed: string;
  askClaimOfColleague: string;
  askClaimWithoutUnassignable: string;
  askProposeWithoutUnassignable: string;
  yes: string;
  no: string;
  columnNeedsType: string;
  taskHasEnded: string;
  taskWasSuspended: string;
  anotherUserHoldsTask: string;
  search: string;
  clearSearch: string;
  filterColumn: string;
  resetSearches: string;
  partLoadFailed: string;
  partNotDefined: string;
  partCannotBeCreated: string;
  partWrongName: string;
  partRetry: string;
  partReload: string;
  partUpdated: string;
};

export type TextKey = keyof Texts;

// The default language comes first, because it is the first fallback.
export const defaultLanguage: Language = 'en';

type LanguageFiles = Record<Language, Partial<Texts>>;

// The chosen language, then the default language, then the first language there is.
export const translationOf = (files: LanguageFiles, chosen: Language, key: TextKey): string => {
  const candidates = [files[chosen], files[defaultLanguage], ...Object.values(files)];
  const found = candidates.find((file) => file?.[key] !== undefined);
  return found?.[key] ?? key;
};
