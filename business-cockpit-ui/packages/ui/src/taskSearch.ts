import type { SearchQuery } from './generated/official-gui-api';

// What the user has typed into the full-text search and into the filters of the columns.
export type Searches = { fullText: string; columnFilters: Record<string, string> };

export const noSearches = (): Searches => ({ fullText: '', columnFilters: {} });

// The input goes to the server as typed: it takes plain text and escapes it itself.
// One filter per path; the full-text search has no path.
export const searchQueriesOf = (searches: Searches): SearchQuery[] => {
  const fullText = searches.fullText ? [{ query: searches.fullText, caseInsensitive: true }] : [];
  const columns = Object.entries(searches.columnFilters).map(([path, query]) => ({ path, query, caseInsensitive: true }));
  return [...fullText, ...columns];
};

export const withColumnFilter = (searches: Searches, path: string, term: string): Searches => {
  const { [path]: removed, ...others } = searches.columnFilters;
  return { ...searches, columnFilters: term ? { ...others, [path]: term } : others };
};

export const hasSearches = (searches: Searches): boolean => searchQueriesOf(searches).length > 0;
