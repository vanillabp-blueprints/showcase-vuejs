import ApproveForm from './ApproveForm';
import AreaPart from './AreaPart';
import CasePage from './CasePage';
import ConfirmDialog from './ConfirmDialog';
import HeaderButton from './HeaderButton';
import ReviewForm from './ReviewForm';
import type { PartComponent } from '@acme/bc-dev-shell-react';
import { actionsPartName, approveFormName, bodyPartName, casePageName, confirmDialogName, headerButtonName, informationPartName, reviewFormName } from '../../../bc-dev-shell-vue/test-app/module/names';

export const componentsByName: Record<string, PartComponent> = {
  [reviewFormName]: ReviewForm,
  [approveFormName]: ApproveForm,
  [casePageName]: CasePage,
  [confirmDialogName]: ConfirmDialog,
  [headerButtonName]: HeaderButton,
  [bodyPartName]: AreaPart,
  [informationPartName]: AreaPart,
  [actionsPartName]: AreaPart,
};
