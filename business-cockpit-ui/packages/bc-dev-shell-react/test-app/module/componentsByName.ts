import ApproveForm from './ApproveForm';
import AreaPart from './AreaPart';
import CasePage from './CasePage';
import ReviewForm from './ReviewForm';
import type { PartComponent } from '@acme/bc-dev-shell-react';
import { actionsPartName, approveFormName, bodyPartName, casePageName, informationPartName, reviewFormName } from '../../../bc-dev-shell-vue/test-app/module/names';

export const componentsByName: Record<string, PartComponent> = {
  [reviewFormName]: ReviewForm,
  [approveFormName]: ApproveForm,
  [casePageName]: CasePage,
  [bodyPartName]: AreaPart,
  [informationPartName]: AreaPart,
  [actionsPartName]: AreaPart,
};
