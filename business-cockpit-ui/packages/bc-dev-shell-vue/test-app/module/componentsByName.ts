import type { Component } from 'vue';
import ApproveForm from './ApproveForm.vue';
import AreaPart from './AreaPart.vue';
import CasePage from './CasePage.vue';
import ConfirmDialog from './ConfirmDialog.vue';
import HeaderButton from './HeaderButton.vue';
import ReviewForm from './ReviewForm.vue';
import { actionsPartName, approveFormName, bodyPartName, casePageName, confirmDialogName, headerButtonName, informationPartName, reviewFormName } from './names';

export const componentsByName: Record<string, Component> = {
  [reviewFormName]: ReviewForm,
  [approveFormName]: ApproveForm,
  [casePageName]: CasePage,
  [confirmDialogName]: ConfirmDialog,
  [headerButtonName]: HeaderButton,
  [bodyPartName]: AreaPart,
  [informationPartName]: AreaPart,
  [actionsPartName]: AreaPart,
};
