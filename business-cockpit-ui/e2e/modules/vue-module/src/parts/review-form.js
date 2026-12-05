import { defineVueElement } from '../vue-element.js';
import { names, PROCESS, REVIEW_TASK } from '../names.js';
import ReviewForm from './ReviewForm.vue';

for (const part of ['body', 'information', 'actions']) {
  defineVueElement(names.userTask(PROCESS, REVIEW_TASK, part), ReviewForm);
}
