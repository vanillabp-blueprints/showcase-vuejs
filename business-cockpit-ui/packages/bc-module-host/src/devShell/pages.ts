import type { Translatable } from '@acme/bc-module-kit';

/** A page only the dev shell shows, for example one which drives a process; `Component` is the component type of the framework. */
export interface DevShellPage<Component = unknown> {
  /** A short name of lower case letters, digits and `-`, unique in the list. */
  id: string;
  title: Translatable;
  /** Drawn by the dev shell itself, with the properties `currentUser` and `language`. */
  component: Component;
}

const shortName = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** What is wrong with the list, naming each id; `undefined` when it is fine. */
export function whyPagesAreRefused(pages: DevShellPage[]): string | undefined {
  const seen = new Set<string>();
  const problems: string[] = [];
  for (const { id } of pages) {
    if (!shortName.test(id)) problems.push(`The id "${id}" of a dev shell page is not a short name: use lower case letters, digits and "-".`);
    if (seen.has(id)) problems.push(`The id "${id}" is used twice in devShellPages: it is the route /dev-shell-pages/${id}, so each page needs its own.`);
    seen.add(id);
  }
  return problems.length > 0 ? problems.join(' ') : undefined;
}

/** The title in the language chosen, else in the first language of the cockpit, else the id. */
export const titleOfPage = (page: DevShellPage, language: string, firstLanguage: string): string =>
  page.title[language] ?? page.title[firstLanguage] ?? page.id;
