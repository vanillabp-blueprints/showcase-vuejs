import { defineAngularElement } from '../angular-element';
import { WelcomeForm } from '../components/welcome-form';
import { names, PROCESS, TASK } from '../names';

for (const part of ['page', 'form', 'information', 'actions']) {
  defineAngularElement(names.userTask(PROCESS, TASK, part), WelcomeForm, ['area', 'userTask', 'showNotification']);
}
