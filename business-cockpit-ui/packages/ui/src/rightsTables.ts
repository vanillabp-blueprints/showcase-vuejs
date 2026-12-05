import type { GroupHierarchyOfUser } from './generated/cockpit-gui-api';

export type RightKind = 'role' | 'right';

export type RightRow = { name: string; kind: RightKind; givenBy: string };

// A table without a module is the one of the groups no module has an entry for.
export type RightsTable = { workflowModuleId?: string; rows: RightRow[] };

export const givenByTheOrganisation = 'organisation';

const byKindThenNameThenGiver = (one: RightRow, other: RightRow): number =>
  Number(one.kind === 'right') - Number(other.kind === 'right')
  || one.name.localeCompare(other.name)
  || one.givenBy.localeCompare(other.givenBy);

// Each row shows one step only; a target that comes from two groups has a row for each group.
export const rightsTablesOf = (answer: GroupHierarchyOfUser): RightsTable[] => {
  const organisation = new Set(answer.givenByOrganisation);
  const groupsWithAnEntry = new Set(answer.modules.flatMap(({ entries }) => entries.map(({ group }) => group)));
  const kindOf = (name: string): RightKind => (groupsWithAnEntry.has(name) ? 'role' : 'right');

  const withoutEntry = answer.givenByOrganisation.filter((group) => !groupsWithAnEntry.has(group));
  const firstTable: RightsTable = {
    rows: withoutEntry.map((name): RightRow => ({ name, kind: 'role', givenBy: givenByTheOrganisation })).sort(byKindThenNameThenGiver),
  };

  const tableOf = ({ workflowModuleId, entries }: GroupHierarchyOfUser['modules'][number]): RightsTable => {
    const ofTheOrganisation = entries
      .filter(({ group }) => organisation.has(group))
      .map(({ group }): RightRow => ({ name: group, kind: 'role', givenBy: givenByTheOrganisation }));
    const ofTargets = entries.flatMap(({ group, targets }) => targets
      .filter((target) => !organisation.has(target))
      .map((target): RightRow => ({ name: target, kind: kindOf(target), givenBy: group })));
    return { workflowModuleId, rows: [...ofTheOrganisation, ...ofTargets].sort(byKindThenNameThenGiver) };
  };

  return [firstTable, ...answer.modules.map(tableOf)].filter(({ rows }) => rows.length > 0);
};
