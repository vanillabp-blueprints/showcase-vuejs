import { defineReactElement } from '../react-element.jsx';
import { names, PROCESS, TASK } from '../names.js';
import { AssessRiskActions, AssessRiskBody, AssessRiskInformation, AssessRiskPage } from '../components.jsx';

defineReactElement(names.userTask(PROCESS, TASK, 'form'), AssessRiskBody);
defineReactElement(names.userTask(PROCESS, TASK, 'information'), AssessRiskInformation);
defineReactElement(names.userTask(PROCESS, TASK, 'actions'), AssessRiskActions);
defineReactElement(names.userTask(PROCESS, TASK, 'page'), AssessRiskPage);
