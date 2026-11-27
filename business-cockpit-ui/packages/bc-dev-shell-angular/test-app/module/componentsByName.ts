import { ApproveForm } from './approve-form';
import { AreaPart } from './area-part';
import { CasePage } from './case-page';
import { ReviewForm } from './review-form';
import type { PartComponent } from '@acme/bc-dev-shell-angular';
import { actionsPartName, approveFormName, bodyPartName, casePageName, informationPartName, reviewFormName } from '../../../bc-dev-shell-vue/test-app/module/names';

export const componentsByName: Record<string, PartComponent> = {
  [reviewFormName]: ReviewForm,
  [approveFormName]: ApproveForm,
  [casePageName]: CasePage,
  [bodyPartName]: AreaPart,
  [informationPartName]: AreaPart,
  [actionsPartName]: AreaPart,
};
