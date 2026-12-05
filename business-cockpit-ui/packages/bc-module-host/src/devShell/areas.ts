import { AREA_ALL, type BcPageParts } from '@acme/bc-module-kit';

const AREAS_OF_PAGE = ['body', 'information', 'actions'];

/** The areas of the page as the cockpit picks them: the ones it knows, otherwise `all`. */
export const areasOf = ({ element }: BcPageParts): { [area: string]: string } => {
  if (typeof element === 'string') return { [AREA_ALL]: element };
  const known = AREAS_OF_PAGE.filter((area) => Object.hasOwn(element, area));
  if (known.length > 0) return Object.fromEntries(known.map((area) => [area, element[area]]));
  return Object.hasOwn(element, AREA_ALL) ? { [AREA_ALL]: element[AREA_ALL] } : {};
};
