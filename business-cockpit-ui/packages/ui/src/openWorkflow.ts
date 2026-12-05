import { ref } from 'vue';
import type { Workflow } from './generated/official-gui-api';

// The case the page shows; the actions in the application header work on it.
export const openWorkflow = ref<Workflow>();
