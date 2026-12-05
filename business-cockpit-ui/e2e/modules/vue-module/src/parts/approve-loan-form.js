import { defineVueElement } from '../vue-element.js';
import { names, PROCESS, TASK } from '../names.js';
import ApproveLoanForm from './ApproveLoanForm.vue';

defineVueElement(names.userTask(PROCESS, TASK, 'page'), ApproveLoanForm);
