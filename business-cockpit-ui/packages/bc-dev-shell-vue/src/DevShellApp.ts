import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type Component, type PropType } from 'vue';
import { VApp, VAppBar, VAutocomplete, VBtn, VMain, VSelect } from 'vuetify/components';
import { createPageBus, prefixWithHyphenOf, propertiesOfPart, whyNameIsRefused } from '@acme/bc-module-host';
import type { BcPageParts, ColumnsOfUserTaskFunction, ColumnsOfWorkflowFunction, GuiApiData, HeaderFunction, UserTaskFormFunction, WorkflowPageFunction } from '@acme/bc-module-kit';
import { AREA_ALL } from '@acme/bc-module-kit';
import { chooseUser, connectToSimulator, loadBlockOfUserTasks, loadChosenUserId, loadCurrentUser, loadUsers, loadBlockOfWorkflows, loadUserTask, loadWorkflow, loadWorkflowModules, type BlockOf } from './devShellClients.js';
import { createPartElement, useStyleOfModule } from './hostElements.js';
import { languagesOfCockpit } from './languages.js';
import { DevShellOverlays } from './DevShellOverlays.js';
import { createShellActions } from './shellActions.js';
import { installShellStyle } from './shellStyle.js';
import { addressOf, isEntryKind, pagesOfHeader, parseAddress, type EntryKind, type PageKind } from './shellAddress.js';
import { ColumnsPage } from './ColumnsPage.js';
import { StartPage } from './StartPage.js';
import { whyPagesAreRefused, type DevShellPage } from './devShellPages.js';
import { createMemorySettings } from './memorySettings.js';

type EntryOfList = { id: string; title: { [language: string]: string } };

// The id which the simulator takes for "sign out".
const NO_USER = '---';

const settingOfLanguage = 'bc:language';
const settingOfModule = 'bc:workflowModule';

const AREAS_OF_PAGE = ['body', 'information', 'actions'];

// The areas of the page as the cockpit picks them: the ones it knows, otherwise `all`.
const areasOf = (parts: BcPageParts): { [area: string]: string } => {
  if (typeof parts.element === 'string') return { [AREA_ALL]: parts.element };
  const known = AREAS_OF_PAGE.filter((area) => Object.hasOwn(parts.element as object, area));
  if (known.length > 0) return Object.fromEntries(known.map((area) => [area, (parts.element as Record<string, string>)[area]]));
  return Object.hasOwn(parts.element as object, AREA_ALL) ? { [AREA_ALL]: (parts.element as Record<string, string>)[AREA_ALL] } : {};
};

/**
 * The dev shell: the page of a user task and the page of a case with the components of one
 * workflow module in it, with the data of the GUI API of the simulator.
 */
export const DevShellApp = defineComponent({
  name: 'DevShellApp',
  props: {
    /** The address of the dev shell simulator, without a path; empty: the origin of the page. */
    simulatorAddress: { type: String, default: '' },
    workflowModuleId: { type: String, required: true },
    /** The data entry of the module which names the web components of a user task. */
    userTaskForm: { type: Function as PropType<UserTaskFormFunction>, default: undefined },
    /** The data entry of the module which names the web components of a case. */
    workflowPage: { type: Function as PropType<WorkflowPageFunction>, default: undefined },
    /** The components of the module by web component name, imported from their source files. */
    components: { type: Object as PropType<Record<string, Component>>, required: true },
    /** The data entry of the module which names the web components for the header, asked with the user chosen. */
    header: { type: Function as PropType<HeaderFunction>, default: undefined },
    /** The style text of the module's components, which each part writes into its shadow root. */
    style: { type: String, default: '' },
    /** The data entry of the module which returns the columns of a user task row, shown on the page of the columns. */
    userTaskListColumns: { type: Function as PropType<ColumnsOfUserTaskFunction>, default: undefined },
    /** The data entry of the module which returns the columns of a case row, shown on the page of the columns. */
    workflowListColumns: { type: Function as PropType<ColumnsOfWorkflowFunction>, default: undefined },
    /** Pages only the dev shell shows, each with an `id`, a title per language and a component. */
    devShellPages: { type: Array as PropType<DevShellPage[]>, default: () => [] },
    /** The language the dev shell starts in; the developer chooses another one in the header. */
    language: { type: String, default: 'en' },
  },
  setup(props) {
    // A list the dev shell cannot work with stops it before anything is drawn.
    const refusal = whyPagesAreRefused(props.devShellPages);
    if (refusal !== undefined) return () => h('p', { class: 'dev-shell-refusal', role: 'alert' }, refusal);

    connectToSimulator(props.simulatorAddress);
    installShellStyle();
    useStyleOfModule(props.style);
    const settings = createMemorySettings();
    const language = ref(props.language);
    const moduleIds = ref<string[]>([]);
    const chosenModuleId = ref(props.workflowModuleId);
    const address = ref(parseAddress(location.pathname));
    const entries = ref<EntryOfList[]>([]);
    const hasMore = ref(false);
    const nextPage = ref(0);
    const note = ref('');
    const page = ref<HTMLElement>();
    const drawn: HTMLElement[] = [];
    const headerPlace = ref<HTMLElement>();
    const drawnInHeader: HTMLElement[] = [];
    const users = ref<string[]>([]);
    const chosenUserId = ref(NO_USER);
    const currentUser = ref<GuiApiData>();
    const pageBus = createPageBus();
    const kind = (): PageKind => address.value.kind;

    const goTo = (path: string) => {
      history.pushState({}, '', path);
      address.value = parseAddress(path);
    };
    const actions = createShellActions({
      workflowModuleId: props.workflowModuleId,
      components: props.components,
      language: () => language.value,
      currentUser: () => currentUser.value,
      pageActions: pageBus.actions,
      goTo,
    });
    const followBrowser = () => (address.value = parseAddress(location.pathname));
    onMounted(() => addEventListener('popstate', followBrowser));
    onBeforeUnmount(() => removeEventListener('popstate', followBrowser));

    const loadBlock = async (): Promise<BlockOf<EntryOfList>> =>
      kind() === 'tasks' ? loadBlockOfUserTasks(nextPage.value) : loadBlockOfWorkflows(nextPage.value);
    const entryKind = (): EntryKind => kind() as EntryKind;
    const loadMore = async () => {
      const block = await loadBlock();
      entries.value = [...entries.value, ...block.entries];
      hasMore.value = block.hasMore;
      nextPage.value += 1;
    };
    // A search looks at every entry, so the blocks not yet loaded are loaded first.
    const searchFor = async (searched: string | null) => {
      while (searched && hasMore.value) await loadMore();
    };
    const startList = async () => {
      if (!isEntryKind(kind())) return;
      entries.value = [];
      nextPage.value = 0;
      await loadMore();
    };

    const clearAreas = () => {
      pageBus.clear();
      drawn.splice(0).forEach((element) => element.remove());
      note.value = '';
    };

    const drawPart = async () => {
      clearAreas();
      const { id } = address.value;
      if (id === undefined || !page.value || !isEntryKind(kind())) return;
      const isTask = kind() === 'tasks';
      const data = isTask ? await loadUserTask(id) : await loadWorkflow(id);
      const parts = isTask ? props.userTaskForm?.(data) : props.workflowPage?.(data);
      if (parts === undefined) {
        note.value = `The module ${props.workflowModuleId} has no ${isTask ? 'form' : 'page'} for this ${isTask ? 'user task' : 'case'}.`;
        return;
      }
      const areas = areasOf(parts);
      // The cockpit draws nothing of a page with a name of another module, and says so with this note.
      const prefix = prefixWithHyphenOf(props.workflowModuleId);
      const refused = Object.values(areas).find((name) => whyNameIsRefused(name, prefix, []) !== undefined);
      if (refused !== undefined) {
        note.value = `The module ${props.workflowModuleId} named the web component ${refused}, which the cockpit does not accept. A name of this module has to start with ${prefix}.`;
        return;
      }
      for (const [area, name] of Object.entries(areas)) {
        const component = props.components[name];
        if (component === undefined) {
          note.value = `No component was handed over for the web component "${name}".`;
          continue;
        }
        const context = { [isTask ? 'userTask' : 'workflow']: data, area, language: language.value, currentUser: currentUser.value, workflowModule: { id: props.workflowModuleId } };
        const host = createPartElement(name, component, { ...propertiesOfPart(isTask ? 'userTaskArea' : 'workflowArea', context), workflowModule: context.workflowModule }, actions);
        pageBus.join(area, host);
        page.value.querySelector(`[data-area="${area}"]`)?.append(host);
        drawn.push(host);
      }
    };

    // The parts of the module's header: asked again for every user, as the cockpit asks again for every login.
    const drawHeader = async () => {
      drawnInHeader.splice(0).forEach((element) => element.remove());
      const context = { language: language.value, currentUser: currentUser.value, workflowModule: { id: props.workflowModuleId } };
      for (const parts of (await props.header?.(currentUser.value)) ?? []) {
        for (const name of Object.values(areasOf(parts))) {
          const component = props.components[name];
          if (component === undefined) {
            note.value = `No component was handed over for the web component "${name}".`;
            continue;
          }
          const host = createPartElement(name, component, propertiesOfPart('other', context), actions);
          headerPlace.value?.append(host);
          drawnInHeader.push(host);
        }
      }
    };

    const refreshUser = async () => {
      users.value = (await loadUsers()).map(({ id }) => id);
      chosenUserId.value = (await loadChosenUserId()) ?? NO_USER;
      currentUser.value = await loadCurrentUser();
    };

    const refreshModules = async () => {
      moduleIds.value = (await loadWorkflowModules()).map(({ id }) => id).sort();
    };

    const chooseModule = (id: string) => {
      chosenModuleId.value = id;
      settings.set(settingOfModule, id);
    };

    const switchUser = async (userId: string) => {
      await chooseUser(userId);
      currentUser.value = await loadCurrentUser();
      chosenUserId.value = currentUser.value?.id ?? NO_USER;
      [...drawn, ...drawnInHeader].forEach((element) => Object.assign(element, { currentUser: currentUser.value }));
      await Promise.all([drawHeader(), refreshModules()]);
    };

    // A part which stays on the page while the developer chooses another language gets it.
    watch(language, (changed) => {
      settings.set(settingOfLanguage, changed);
      [...drawn, ...drawnInHeader].forEach((element) => Object.assign(element, { language: changed }));
    });

    watch(() => address.value.kind, startList, { immediate: true });
    watch(() => address.value.id, drawPart, { flush: 'post' });
    onMounted(async () => {
      const [savedLanguage, savedModule] = await Promise.all([settings.get(settingOfLanguage), settings.get(settingOfModule)]);
      if (typeof savedLanguage === 'string') language.value = savedLanguage;
      if (typeof savedModule === 'string') chosenModuleId.value = savedModule;
      await refreshUser();
      await Promise.all([drawPart(), drawHeader(), refreshModules()]);
    });

    const pageClass = () => (kind() === 'tasks' ? 'task-page' : 'case-page');
    const areaBox = (area: string) => h('div', { 'data-area': area, class: `area ${area}` });

    const header = () =>
      h(VAppBar, { flat: true, border: true }, () => [
        h('span', { class: 'dev-shell-title' }, `Dev shell of ${props.workflowModuleId}`),
        h('div', { class: 'dev-shell-header-controls' }, [
          ...pagesOfHeader.map(({ kind: shown, label, path }) =>
            h(VBtn, { href: path, variant: 'text', 'aria-current': kind() === shown ? 'page' : undefined, onClick: (event: Event) => { event.preventDefault(); goTo(path); } }, () => label)),
          isEntryKind(kind()) ? h(
            VAutocomplete,
            {
              class: 'dev-shell-entry',
              label: entryKind() === 'tasks' ? 'User task' : 'Case',
              items: entries.value.map((entry) => ({ value: entry.id, title: entry.title[language.value] ?? entry.title.en ?? entry.id })),
              modelValue: address.value.id ?? null,
              density: 'compact',
              hideDetails: true,
              clearable: true,
              'onUpdate:modelValue': (chosen: string | null) => goTo(addressOf(entryKind(), chosen ?? '')),
              'onUpdate:search': searchFor,
            },
            { 'append-item': () => (hasMore.value ? h(VBtn, { variant: 'text', block: true, onClick: loadMore }, () => 'More') : undefined) },
          ) : undefined,
        ]),
        h('div', { ref: headerPlace, class: 'dev-shell-header-parts' }),
        h('div', { style: { flex: 1 } }),
        h(VSelect, {
          class: 'dev-shell-user',
          label: 'User',
          items: [{ value: NO_USER, title: 'No user' }, ...users.value.map((id) => ({ value: id, title: id }))],
          modelValue: chosenUserId.value,
          density: 'compact',
          hideDetails: true,
          'onUpdate:modelValue': switchUser,
        }),
        h(VSelect, {
          class: 'dev-shell-language',
          label: 'Language',
          items: languagesOfCockpit,
          modelValue: language.value,
          density: 'compact',
          hideDetails: true,
          'onUpdate:modelValue': (chosen: string) => (language.value = chosen),
        }),
      ]);

    const pageOfPart = () =>
      h('div', { ref: page, class: pageClass(), 'data-testid': kind() === 'tasks' ? 'task-page' : 'case-page' }, [
        note.value ? h('p', { class: 'dev-shell-note', role: 'status' }, note.value) : undefined,
        areaBox('all'),
        areaBox('body'),
        h('div', { class: 'column' }, [areaBox('information'), areaBox('actions')]),
      ]);

    // The pages only the dev shell shows are drawn by the dev shell itself, in no shadow root.
    const pageOfDevShell = () => {
      const { kind: shown, id } = address.value;
      if (shown === 'start') {
        return h(StartPage, { workflowModuleId: chosenModuleId.value, moduleIds: moduleIds.value, language: language.value, devShellPages: props.devShellPages, goTo, onChooseModule: chooseModule });
      }
      if (shown === 'columns') {
        return h(ColumnsPage, { workflowModuleId: chosenModuleId.value, language: language.value, userTaskListColumns: props.userTaskListColumns, workflowListColumns: props.workflowListColumns });
      }
      const devShellPage = props.devShellPages.find((candidate) => candidate.id === id);
      return devShellPage === undefined
        ? h('p', { role: 'status' }, `There is no dev shell page "${id}".`)
        : h(devShellPage.component, { currentUser: currentUser.value, language: language.value });
    };

    return () =>
      h(VApp, null, () => [
        header(),
        h(VMain, null, () => (isEntryKind(kind()) ? pageOfPart() : h('div', { class: 'dev-shell-page' }, [pageOfDevShell()]))),
        h(DevShellOverlays),
      ]);
  },
});
