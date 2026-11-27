import type { Component } from 'vue';
import ApproveForm from './ApproveForm.vue';
import CasePage from './CasePage.vue';
import ReviewForm from './ReviewForm.vue';
import { approveFormName, casePageName, reviewFormName } from './names';

export const componentsByName: Record<string, Component> = {
  [reviewFormName]: ReviewForm,
  [approveFormName]: ApproveForm,
  [casePageName]: CasePage,
};
