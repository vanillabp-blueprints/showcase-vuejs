import { Component, input } from '@angular/core';

@Component({
  selector: 'area-part',
  template: `<p data-testid="area-part">Area {{ area() }}</p>`,
})
export class AreaPart {
  readonly area = input.required<string>();
}
