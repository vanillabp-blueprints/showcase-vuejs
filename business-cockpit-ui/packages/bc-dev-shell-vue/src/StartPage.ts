import { defineComponent, h, type PropType } from 'vue';
import { VSelect } from 'vuetify/components';
import { addressOfDevShellPage, titleOfPage, whyNoModulesAreShown } from '@acme/bc-module-host';
import type { DevShellPage } from './devShellPages.js';

const FIRST_LANGUAGE = 'en';

const linkTo = (path: string, text: string, goTo: (path: string) => void) =>
  h('a', { href: path, onClick: (event: Event) => { event.preventDefault(); goTo(path); } }, text);

/**
 * The start page: the way to each part and each extension point, to the columns and to the pages of
 * the module, and the workflow modules the chosen user sees.
 */
export const StartPage = defineComponent({
  name: 'StartPage',
  props: {
    workflowModuleId: { type: String, required: true },
    isUserChosen: { type: Boolean, required: true },
    /** The ids of the workflow modules the chosen user sees. */
    moduleIds: { type: Array as PropType<string[]>, required: true },
    language: { type: String, required: true },
    devShellPages: { type: Array as PropType<DevShellPage[]>, required: true },
    goTo: { type: Function as PropType<(path: string) => void>, required: true },
    onChooseModule: { type: Function as PropType<(id: string) => void>, required: true },
  },
  setup(props) {
    const modules = () => {
      const whyNoModules = whyNoModulesAreShown(props.isUserChosen, props.moduleIds);
      if (whyNoModules) return [h('p', { role: 'status' }, whyNoModules)];
      return [
        h(VSelect, {
          label: 'Workflow module',
          items: props.moduleIds,
          modelValue: props.workflowModuleId,
          density: 'compact',
          hideDetails: true,
          style: { maxWidth: '20rem' },
          'onUpdate:modelValue': props.onChooseModule,
        }),
        h('ul', { class: 'dev-shell-modules' }, props.moduleIds.map((id) => h('li', id))),
      ];
    };

    return () =>
      h('div', { class: 'dev-shell-start' }, [
        h('h2', 'Parts of the module'),
        h('ul', [
          h('li', linkTo('/tasks', 'User tasks', props.goTo)),
          h('li', linkTo('/workflows', 'Cases', props.goTo)),
        ]),
        h('h2', 'Extension points'),
        h('ul', [
          // The header of the module is drawn in the header of every page.
          h('li', linkTo('/tasks', 'Header', props.goTo)),
          h('li', linkTo('/columns', 'Columns of the lists', props.goTo)),
        ]),
        props.devShellPages.length > 0 ? h('h2', 'Pages of the dev shell') : undefined,
        h('ul', props.devShellPages.map((page) => h('li', linkTo(addressOfDevShellPage(page.id), titleOfPage(page, props.language, FIRST_LANGUAGE), props.goTo)))),
        h('h2', 'Workflow modules'),
        ...modules(),
      ]);
  },
});
