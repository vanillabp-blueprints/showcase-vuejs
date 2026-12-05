import { defineVueElement } from '../vue-element.js';
import { names, PROCESS } from '../names.js';
import LoanPage from './LoanPage.vue';

for (const part of ['page', 'body', 'information', 'actions']) {
  defineVueElement(names.workflow(PROCESS, part), LoanPage);
}
