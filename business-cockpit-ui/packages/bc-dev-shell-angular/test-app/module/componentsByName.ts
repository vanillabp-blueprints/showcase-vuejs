import { ApproveForm } from './approve-form';
import { AreaPart } from './area-part';
import { CasePage } from './case-page';
import { ConfirmDialog } from './confirm-dialog';
import { HeaderButton } from './header-button';
import { ReviewForm } from './review-form';
import type { PartComponent } from '@acme/bc-dev-shell-angular';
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
