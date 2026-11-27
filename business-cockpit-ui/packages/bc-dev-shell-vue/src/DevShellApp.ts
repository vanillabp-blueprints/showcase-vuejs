import { defineComponent, h, onBeforeUnmount, onMounted, ref, watch, type Component, type PropType } from 'vue';
import type { BcPageParts, UserTaskFormFunction, WorkflowPageFunction } from '@acme/bc-module-kit';
import { AREA_ALL } from '@acme/bc-module-kit';
import { connectToSimulator, loadBlockOfUserTasks, loadBlockOfWorkflows, loadUserTask, loadWorkflow, type BlockOf } from './devShellClients.js';
import { createPartElement } from './hostElements.js';
import { addressOf, kindsOfAddress, parseAddress, type EntryKind } from './shellAddress.js';

type EntryOfList = { id: string; title: { [language: string]: string } };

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
    language: { type: String, default: 'en' },
  },
  setup(props) {
    connectToSimulator(props.simulatorAddress);
    const address = ref(parseAddress(location.pathname));
    const entries = ref<EntryOfList[]>([]);
    const hasMore = ref(false);
    const nextPage = ref(0);
    const note = ref('');
    const stage = ref<HTMLElement>();
    const kind = (): EntryKind => address.value.kind;

    const goTo = (path: string) => {
      history.pushState({}, '', path);
      address.value = parseAddress(path);
    };
    const followBrowser = () => (address.value = parseAddress(location.pathname));
    onMounted(() => addEventListener('popstate', followBrowser));
    onBeforeUnmount(() => removeEventListener('popstate', followBrowser));

    const loadBlock = async (): Promise<BlockOf<EntryOfList>> =>
      kind() === 'tasks' ? loadBlockOfUserTasks(nextPage.value) : loadBlockOfWorkflows(nextPage.value);
    const loadMore = async () => {
      const block = await loadBlock();
      entries.value = [...entries.value, ...block.entries];
      hasMore.value = block.hasMore;
      nextPage.value += 1;
    };
    const startList = async () => {
      entries.value = [];
      nextPage.value = 0;
      await loadMore();
    };

    const drawPart = async () => {
      stage.value?.replaceChildren();
      note.value = '';
      const { id } = address.value;
      if (id === undefined || !stage.value) return;
      const isTask = kind() === 'tasks';
      const data = isTask ? await loadUserTask(id) : await loadWorkflow(id);
      const parts = isTask ? props.userTaskForm?.(data) : props.workflowPage?.(data);
      if (parts === undefined) {
        note.value = `The module ${props.workflowModuleId} has no ${isTask ? 'form' : 'page'} for this ${isTask ? 'user task' : 'case'}.`;
        return;
      }
      for (const [area, name] of Object.entries(areasOf(parts))) {
        const component = props.components[name];
        if (component === undefined) {
          note.value = `No component was handed over for the web component "${name}".`;
          continue;
        }
        const host = createPartElement(name, component, {
          [isTask ? 'userTask' : 'workflow']: data,
          area,
          language: props.language,
          workflowModule: { id: props.workflowModuleId },
        });
        const box = document.createElement('div');
        box.dataset.area = area;
        box.append(host);
        stage.value.append(box);
      }
    };

    watch(() => address.value.kind, startList, { immediate: true });
    watch(() => address.value.id, drawPart, { flush: 'post' });
    onMounted(drawPart);

    return () =>
      h('div', { class: 'dev-shell' }, [
        h('header', { class: 'dev-shell-header' }, [
          ...kindsOfAddress.map(({ kind: shown, label, path }) =>
            h('a', { href: path, 'aria-current': kind() === shown ? 'page' : undefined, onClick: (event: Event) => { event.preventDefault(); goTo(path); } }, label)),
          h(
            'select',
            { 'aria-label': kind() === 'tasks' ? 'User task' : 'Case', value: address.value.id ?? '', onChange: (event: Event) => goTo(addressOf(kind(), (event.target as HTMLSelectElement).value)) },
            [
              h('option', { value: '' }, '-'),
              ...entries.value.map((entry) => h('option', { value: entry.id }, entry.title[props.language] ?? entry.id)),
            ],
          ),
          hasMore.value ? h('button', { type: 'button', onClick: loadMore }, 'More') : undefined,
        ]),
        note.value ? h('p', { class: 'dev-shell-note', role: 'status' }, note.value) : undefined,
        h('main', { ref: stage, class: 'dev-shell-stage' }),
      ]);
  },
});
