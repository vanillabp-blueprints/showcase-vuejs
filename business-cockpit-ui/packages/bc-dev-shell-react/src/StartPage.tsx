import { addressOfDevShellPage, titleOfPage, whyNoModulesAreShown } from '@acme/bc-module-host';
import type { DevShellPage } from './devShellPages.js';

const FIRST_LANGUAGE = 'en';

export interface StartPageProps {
  workflowModuleId: string;
  isUserChosen: boolean;
  /** The ids of the workflow modules the chosen user sees. */
  moduleIds: string[];
  language: string;
  devShellPages: DevShellPage[];
  goTo: (path: string) => void;
  onChooseModule: (id: string) => void;
}

/**
 * The start page: the way to each part and each extension point, to the columns and to the pages of
 * the module, and the workflow modules the chosen user sees.
 */
export function StartPage({ workflowModuleId, isUserChosen, moduleIds, language, devShellPages, goTo, onChooseModule }: StartPageProps) {
  const whyNoModules = whyNoModulesAreShown(isUserChosen, moduleIds);
  const linkTo = (path: string, text: string) => (
    <a href={path} onClick={(event) => { event.preventDefault(); goTo(path); }}>{text}</a>
  );
  return (
    <div className="dev-shell-page dev-shell-start">
      <h2>Parts of the module</h2>
      <ul>
        <li>{linkTo('/tasks', 'User tasks')}</li>
        <li>{linkTo('/workflows', 'Cases')}</li>
      </ul>
      <h2>Extension points</h2>
      <ul>
        {/* The header of the module is drawn in the header of every page. */}
        <li>{linkTo('/tasks', 'Header')}</li>
        <li>{linkTo('/columns', 'Columns of the lists')}</li>
      </ul>
      {devShellPages.length > 0 ? <h2>Pages of the dev shell</h2> : null}
      <ul>
        {devShellPages.map((page) => <li key={page.id}>{linkTo(addressOfDevShellPage(page.id), titleOfPage(page, language, FIRST_LANGUAGE))}</li>)}
      </ul>
      <h2>Workflow modules</h2>
      {whyNoModules ? <p role="status">{whyNoModules}</p> : (
        <>
          <select aria-label="Workflow module" value={workflowModuleId} onChange={(event) => onChooseModule(event.target.value)}>
            {moduleIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
          <ul className="dev-shell-modules">{moduleIds.map((id) => <li key={id}>{id}</li>)}</ul>
        </>
      )}
    </div>
  );
}
