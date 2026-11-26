// The column the list is sorted by and the direction; no sort leaves the default order of the server.
export type Sort = { path: string; ascending: boolean } | undefined;

// A click sorts by the column, a second turns the direction, a third goes back to the default order.
export const sortAfterClick = (sort: Sort, path: string): Sort => {
  if (sort?.path !== path) return { path, ascending: true };
  return sort.ascending ? { path, ascending: false } : undefined;
};

export const sortParametersOf = (sort: Sort) => (sort ? { sort: sort.path, sortAscending: sort.ascending } : {});
