import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addressOf, areasOf, createPageBus, createShellActions, isEntryKind, languagesOfCockpit, NO_USER, pagesOfHeader, parseAddress, prefixWithHyphenOf, propertiesOfPart, userChoices, whyNameIsRefused,
  type UserTaskFormFunction, type WorkflowPageFunction,
} from '@acme/bc-module-host';
import type { GuiApiData, HeaderFunction } from '@acme/bc-module-kit';
import { chooseUser, connectToSimulator, loadBlockOfUserTasks, loadBlockOfWorkflows, loadChosenUserId, loadCurrentUser, loadUsers, loadUserTask, loadUserTasksOfWorkflow, loadWorkflow, type BlockOf } from './devShellClients.js';
import { createPartElement, setStyleOfModule, type PartComponent } from './hostElements.js';
import { DevShellOverlays } from './DevShellOverlays.js';
import { EntryChooser, type ChooserEntry } from './EntryChooser.js';
import { currentDialog, setDialog, showToast } from './overlays.js';
import { installShellStyle } from './shellStyle.js';

export interface DevShellProps {
  /** The address of the dev shell simulator, without a path; empty: the origin of the page. */
  simulatorAddress?: string;
  workflowModuleId: string;
  /** The data entry of the module which names the web components of a user task. */
  userTaskForm?: UserTaskFormFunction;
  /** The data entry of the module which names the web components of a case. */
  workflowPage?: WorkflowPageFunction;
  /** The data entry of the module which names the web components for the header, asked with the user chosen. */
  header?: HeaderFunction;
  /** The components of the module by web component name, imported from their source files. */
  components: Record<string, PartComponent>;
  /** The style text of the module's components, which each part writes into its shadow root. */
  style?: string;
  /** The language the dev shell starts in; the developer chooses another one in the header. */
  language?: string;
}

type EntryOfList = { id: string; title: { [language: string]: string } };

/**
 * The dev shell: the page of a user task and the page of a case with the components of one
 * workflow module in it, with the data of the GUI API of the simulator.
 */
export function DevShellApp({ simulatorAddress = '', workflowModuleId, userTaskForm, workflowPage, header, components, style = '', language: startLanguage = 'en' }: DevShellProps) {
  const [address, setAddress] = useState(() => parseAddress(location.pathname));
  const [language, setLanguage] = useState(startLanguage);
  const [entries, setEntries] = useState<EntryOfList[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [note, setNote] = useState('');
  const [users, setUsers] = useState<string[]>([]);
  const [chosenUserId, setChosenUserId] = useState(NO_USER);
  const [currentUser, setCurrentUser] = useState<GuiApiData>();
  const [userKnown, setUserKnown] = useState(false);
  const nextPage = useRef(0);
  const page = useRef<HTMLDivElement>(null);
  const pageBus = useMemo(() => createPageBus(), []);
  const drawn = useRef<HTMLElement[]>([]);
  const headerPlace = useRef<HTMLDivElement>(null);
  const drawnInHeader = useRef<HTMLElement[]>([]);
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const languageRef = useRef(language);
  languageRef.current = language;

  // The first effect of the page: the clients and the styles are set up before anything is asked or drawn.
  useEffect(() => {
    connectToSimulator(simulatorAddress);
    installShellStyle();
    setStyleOfModule(style);
  }, [simulatorAddress, style]);

  const { kind } = address;
  const goTo = useCallback((path: string) => {
    history.pushState({}, '', path);
    setAddress(parseAddress(path));
  }, []);
  useEffect(() => {
    const followBrowser = () => setAddress(parseAddress(location.pathname));
    addEventListener('popstate', followBrowser);
    return () => removeEventListener('popstate', followBrowser);
  }, []);

  const actions = useMemo(
    () => createShellActions({
      workflowModuleId,
      components,
      language: () => languageRef.current,
      currentUser: () => currentUserRef.current,
      pageActions: pageBus.actions,
      goTo,
      overlays: { showToast, dialog: currentDialog, setDialog },
      createPart: createPartElement,
      loadUserTask,
      loadUserTasksOfWorkflow,
    }),
    [workflowModuleId, components, pageBus, goTo],
  );

  const loadMore = useCallback(async () => {
    const block: BlockOf<EntryOfList> = await (kind === 'tasks' ? loadBlockOfUserTasks(nextPage.current) : loadBlockOfWorkflows(nextPage.current));
    nextPage.current += 1;
    setEntries((before) => [...before, ...block.entries]);
    setHasMore(block.hasMore);
  }, [kind]);

  // A search looks at every entry, so the blocks not yet loaded are loaded first.
  const searchFor = async (searched: string) => {
    while (searched && nextPage.current > 0 && hasMoreRef.current) await loadMore();
  };
  const hasMoreRef = useRef(false);
  hasMoreRef.current = hasMore;

  useEffect(() => {
    if (!isEntryKind(kind)) return;
    setEntries([]);
    nextPage.current = 0;
    void loadMore();
  }, [kind, loadMore]);

  const clearAreas = () => {
    pageBus.clear();
    drawn.current.splice(0).forEach((element) => element.remove());
    setNote('');
  };

  const { id } = address;
  useEffect(() => {
    let current = true;
    clearAreas();
    if (id === undefined || !page.current || !isEntryKind(kind)) return;
    const isTask = kind === 'tasks';
    (async () => {
      const data = isTask ? await loadUserTask(id) : await loadWorkflow(id);
      if (!current) return;
      const parts = isTask ? userTaskForm?.(data) : workflowPage?.(data);
      if (parts === undefined) {
        setNote(`The module ${workflowModuleId} has no ${isTask ? 'form' : 'page'} for this ${isTask ? 'user task' : 'case'}.`);
        return;
      }
      const areas = areasOf(parts);
      // The cockpit draws nothing of a page with a name of another module, and says so with this note.
      const prefix = prefixWithHyphenOf(workflowModuleId);
      const refused = Object.values(areas).find((name) => whyNameIsRefused(name, prefix, []) !== undefined);
      if (refused !== undefined) {
        setNote(`The module ${workflowModuleId} named the web component ${refused}, which the cockpit does not accept. A name of this module has to start with ${prefix}.`);
        return;
      }
      for (const [area, name] of Object.entries(areas)) {
        const component = components[name];
        if (component === undefined) {
          setNote(`No component was handed over for the web component "${name}".`);
          continue;
        }
        const context = { [isTask ? 'userTask' : 'workflow']: data, area, language: languageRef.current, currentUser: currentUserRef.current, workflowModule: { id: workflowModuleId } };
        const host = createPartElement(name, component, { ...propertiesOfPart(isTask ? 'userTaskArea' : 'workflowArea', context), workflowModule: context.workflowModule }, actions);
        pageBus.join(area, host);
        page.current?.querySelector(`[data-area="${area}"]`)?.append(host);
        drawn.current.push(host);
      }
    })();
    return () => { current = false; };
    // The part is drawn again for another entry only; a change of language reaches the parts already drawn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id]);

  // A part which stays on the page while the developer chooses another language or another user gets it.
  useEffect(() => {
    [...drawn.current, ...drawnInHeader.current].forEach((element) => Object.assign(element, { language }));
  }, [language]);
  useEffect(() => {
    [...drawn.current, ...drawnInHeader.current].forEach((element) => Object.assign(element, { currentUser }));
  }, [currentUser]);

  const refreshUser = useCallback(async () => {
    setUsers((await loadUsers()).map(({ id }) => id));
    setChosenUserId((await loadChosenUserId()) ?? NO_USER);
    setCurrentUser(await loadCurrentUser());
    setUserKnown(true);
  }, []);
  useEffect(() => void refreshUser(), [refreshUser]);

  const switchUser = async (userId: string) => {
    await chooseUser(userId);
    const user = await loadCurrentUser();
    setCurrentUser(user);
    setChosenUserId(user?.id ?? NO_USER);
  };

  // The parts of the module's header: asked again for every user, as the cockpit asks again for every login.
  useEffect(() => {
    if (!userKnown) return;
    let current = true;
    (async () => {
      const asked = (await header?.(currentUser)) ?? [];
      if (!current) return;
      drawnInHeader.current.splice(0).forEach((element) => element.remove());
      const context = { language: languageRef.current, currentUser, workflowModule: { id: workflowModuleId } };
      for (const parts of asked) {
        for (const name of Object.values(areasOf(parts))) {
          const component = components[name];
          if (component === undefined) {
            setNote(`No component was handed over for the web component "${name}".`);
            continue;
          }
          const host = createPartElement(name, component, propertiesOfPart('other', context), actions);
          headerPlace.current?.append(host);
          drawnInHeader.current.push(host);
        }
      }
    })();
    return () => { current = false; };
  }, [userKnown, currentUser, header, components, workflowModuleId, actions]);

  const entriesOfChooser: ChooserEntry[] = entries.map((entry) => ({ id: entry.id, title: entry.title[language] ?? entry.title.en ?? entry.id }));
  const linkTo = (path: string, text: string) => (
    <a href={path} onClick={(event) => { event.preventDefault(); goTo(path); }}>{text}</a>
  );
  const areaBox = (area: string) => <div data-area={area} className={`area ${area}`} />;

  return (
    <>
      <header className="dev-shell-bar">
        <span className="dev-shell-title">Dev shell of {workflowModuleId}</span>
        <nav className="dev-shell-header-controls">
          {pagesOfHeader.filter((shown) => shown.kind !== 'columns').map((shown) => (
            <a key={shown.kind} href={shown.path} aria-current={kind === shown.kind ? 'page' : undefined} onClick={(event) => { event.preventDefault(); goTo(shown.path); }}>
              {shown.label}
            </a>
          ))}
          {isEntryKind(kind) ? (
            <EntryChooser
              label={kind === 'tasks' ? 'User task' : 'Case'}
              entries={entriesOfChooser}
              chosenId={id}
              hasMore={hasMore}
              onChoose={(chosen) => goTo(addressOf(kind, chosen))}
              onMore={loadMore}
              onSearch={searchFor}
            />
          ) : null}
        </nav>
        <div ref={headerPlace} className="dev-shell-header-parts" />
        <div className="dev-shell-spacer" />
        <select className="dev-shell-user" aria-label="User" value={chosenUserId} onChange={(event) => void switchUser(event.target.value)}>
          {userChoices(users).map(({ value, title }) => <option key={value} value={value}>{title}</option>)}
        </select>
        <select className="dev-shell-language" aria-label="Language" value={language} onChange={(event) => setLanguage(event.target.value)}>
          {languagesOfCockpit.map(({ value, title }) => <option key={value} value={value}>{title}</option>)}
        </select>
      </header>
      <main>
        {isEntryKind(kind) ? (
          <div ref={page} className={kind === 'tasks' ? 'task-page' : 'case-page'} data-testid={kind === 'tasks' ? 'task-page' : 'case-page'}>
            {note ? <p className="dev-shell-note" role="status">{note}</p> : null}
            {areaBox('all')}
            {areaBox('body')}
            <div className="column">{areaBox('information')}{areaBox('actions')}</div>
          </div>
        ) : (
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
            </ul>
          </div>
        )}
      </main>
      <DevShellOverlays />
    </>
  );
}
