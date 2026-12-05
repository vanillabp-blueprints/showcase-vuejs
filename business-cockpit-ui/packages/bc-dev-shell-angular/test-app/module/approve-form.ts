import { Component, input } from '@angular/core';

@Component({
  selector: 'approve-form',
  template: `<section><h2 data-testid="form-heading">Approve: {{ userTask().title['en'] }}</h2></section>`,
})
export class ApproveForm {
  readonly userTask = input.required<{ title: Record<string, string> }>();
}
