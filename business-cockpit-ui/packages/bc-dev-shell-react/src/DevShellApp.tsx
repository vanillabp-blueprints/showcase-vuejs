import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addressOf, areasOf, createMemorySettings, createPageBus, createShellActions, isEntryKind, languagesOfCockpit, NO_USER, pagesOfHeader, parseAddress, prefixWithHyphenOf, propertiesOfPart, userChoices, whyNameIsRefused, whyPagesAreRefused,
  type UserTaskFormFunction, type WorkflowPageFunction,
} from '@acme/bc-module-host';
import type { ColumnsOfUserTaskFunction, ColumnsOfWorkflowFunction, GuiApiData, HeaderFunction } from '@acme/bc-module-kit';
import { chooseUser, connectToSimulator, loadBlockOfUserTasks, loadBlockOfWorkflows, loadChosenUserId, loadCurrentUser, loadUsers, loadUserTask, loadUserTasksOfWorkflow, loadWorkflow, loadWorkflowModules, type BlockOf } from './devShellClients.js';
import { createPartElement, setStyleOfModule, type PartComponent } from './hostElements.js';
import { DevShellOverlays } from './DevShellOverlays.js';
import { EntryChooser, type ChooserEntry } from './EntryChooser.js';
import { currentDialog, setDialog, showToast } from './overlays.js';
import type { DevShellPage } from './devShellPages.js';
import { installShellStyle } from './shellStyle.js';
import { ColumnsPage } from './ColumnsPage.js';
import { StartPage } from './StartPage.js';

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
  /** The data entry of the module which returns the columns of a user task row, shown on the page of the columns. */
  userTaskListColumns?: ColumnsOfUserTaskFunction;
  /** The data entry of the module which returns the columns of a case row, shown on the page of the columns. */
  workflowListColumns?: ColumnsOfWorkflowFunction;
  /** Pages only the dev shell shows, each with an `id`, a title per language and a component. */
  devShellPages?: DevShellPage[];
  /** The language the dev shell starts in; the developer chooses another one in the header. */
  language?: string;
}

type EntryOfList = { id: string; title: { [language: string]: string } };

const settingOfLanguage = 'bc:language';
const settingOfModule = 'bc:workflowModule';

/**
 * The dev shell: the page of a user task and the page of a case with the components of one
 * workflow module in it, with the data of the GUI API of the simulator.
 */
export function DevShellApp(props: DevShellProps) {
  // A list the dev shell cannot work with stops it before anything is drawn.
  const refusal = whyPagesAreRefused(props.devShellPages ?? []);
  return refusal === undefined ? <DevShell {...props} /> : <p className="dev-shell-refusal" role="alert">{refusal}</p>;
}

function DevShell({ simulatorAddress = '', workflowModuleId, userTaskForm, workflowPage, header, components, style = '', userTaskListColumns, workflowListColumns, devShellPages = [], language: startLanguage = 'en' }: DevShellProps) {
  const [address, setAddress] = useState(() => parseAddress(location.pathname));
  const [language, setLanguage] = useState(startLanguage);
  const [entries, setEntries] = useState<EntryOfList[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [note, setNote] = useState('');
  const [users, setUsers] = useState<string[]>([]);
  const [chosenUserId, setChosenUserId] = useState(NO_USER);
  const [currentUser, setCurrentUser] = useState<GuiApiData>();
  const [userKnown, setUserKnown] = useState(false);
  const [isSetUp, setIsSetUp] = useState(false);
  const [moduleIds, setModuleIds] = useState<string[]>([]);
  const [chosenModuleId, setChosenModuleId] = useState(workflowModuleId);
  const settings = useMemo(() => createMemorySettings(), []);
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
    setIsSetUp(true);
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

  // The blocks are loaded in a row, so what the last one said is kept at once, not at the next render.
  const hasMoreRef = useRef(false);
  const loadMore = useCallback(async () => {
    const block: BlockOf<EntryOfList> = await (kind === 'tasks' ? loadBlockOfUserTasks(nextPage.current) : loadBlockOfWorkflows(nextPage.current));
    nextPage.current += 1;
    setEntries((before) => [...before, ...block.entries]);
    hasMoreRef.current = block.hasMore;
    setHasMore(block.hasMore);
  }, [kind]);

  // A search looks at every entry, so the blocks not yet loaded are loaded first; one typed before the first block came is taken up when it has.
  const searchedRef = useRef('');
  const loadRestForSearch = useCallback(async () => {
    while (searchedRef.current && nextPage.current > 0 && hasMoreRef.current) await loadMore();
  }, [loadMore]);
  const searchFor = async (searched: string) => {
    searchedRef.current = searched;
    await loadRestForSearch();
  };

  useEffect(() => {
    if (!isEntryKind(kind)) return;
    setEntries([]);
    nextPage.current = 0;
    void loadMore().then(loadRestForSearch);
  }, [kind, loadMore, loadRestForSearch]);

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
    settings.set(settingOfLanguage, language);
    [...drawn.current, ...drawnInHeader.current].forEach((element) => Object.assign(element, { language }));
  }, [language, settings]);
  useEffect(() => {
    [...drawn.current, ...drawnInHeader.current].forEach((element) => Object.assign(element, { currentUser }));
  }, [currentUser]);

  const refreshModules = useCallback(async () => {
    setModuleIds((await loadWorkflowModules()).map(({ id }) => id).sort());
  }, []);
  useEffect(() => {
    void (async () => {
      const [savedLanguage, savedModule] = await Promise.all([settings.get(settingOfLanguage), settings.get(settingOfModule)]);
      if (typeof savedLanguage === 'string') setLanguage(savedLanguage);
      if (typeof savedModule === 'string') setChosenModuleId(savedModule);
    })();
  }, [settings]);
  const chooseModule = (id: string) => {
    setChosenModuleId(id);
    settings.set(settingOfModule, id);
  };

  const refreshUser = useCallback(async () => {
    setUsers((await loadUsers()).map(({ id }) => id));
    setChosenUserId((await loadChosenUserId()) ?? NO_USER);
    setCurrentUser(await loadCurrentUser());
    setUserKnown(true);
  }, []);
  useEffect(() => void refreshUser(), [refreshUser]);
  // The modules the user sees change with the user.
  useEffect(() => void refreshModules(), [refreshModules, currentUser]);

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
  const areaBox = (area: string) => <div data-area={area} className={`area ${area}`} />;

  // The pages only the dev shell shows are drawn by the dev shell itself, in no shadow root.
  const pageOfDevShell = () => {
    // The pages ask the GUI API as they are drawn, so they wait for the clients to be set up.
    if (!isSetUp) return null;
    if (kind === 'start') {
      return <StartPage workflowModuleId={chosenModuleId} isUserChosen={currentUser !== undefined} moduleIds={moduleIds} language={language} devShellPages={devShellPages} goTo={goTo} onChooseModule={chooseModule} />;
    }
    if (kind === 'columns') {
      return <div className="dev-shell-page"><ColumnsPage workflowModuleId={chosenModuleId} language={language} userTaskListColumns={userTaskListColumns} workflowListColumns={workflowListColumns} /></div>;
    }
    const devShellPage = devShellPages.find((candidate) => candidate.id === id);
    return devShellPage === undefined
      ? <p role="status">There is no dev shell page "{id}".</p>
      : <div className="dev-shell-page"><devShellPage.component currentUser={currentUser} language={language} /></div>;
  };

  return (
    <div className="dev-shell-app">
      <div className="dev-shell-wrap">
      <header className="dev-shell-bar">
        <span className="dev-shell-title">Dev shell of {workflowModuleId}</span>
        <nav className="dev-shell-header-controls">
          {pagesOfHeader.map((shown) => (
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
          pageOfDevShell()
        )}
      </main>
      <DevShellOverlays />
      </div>
    </div>
  );
}
