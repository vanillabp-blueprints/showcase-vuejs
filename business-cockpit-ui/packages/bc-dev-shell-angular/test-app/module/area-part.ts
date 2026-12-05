import { Component, input, signal, type OnDestroy, type OnInit } from '@angular/core';
import type { BcElementProps } from '@acme/bc-module-kit';

@Component({
  selector: 'area-part',
  template: `
    <div>
      <p data-testid="area-part">Area {{ area() }}</p>
      <button data-testid="send" (click)="sendTo()('information', 'ping from body')">Send</button>
      <button data-testid="send-nowhere" (click)="sendNowhere()">Send nowhere</button>
      <p data-testid="received">{{ received() }}</p>
      <p data-testid="send-failure">{{ failure() }}</p>
    </div>
  `,
})
export class AreaPart implements OnInit, OnDestroy {
  readonly area = input.required<string>();
  readonly sendTo = input.required<BcElementProps['sendTo']>();
  readonly receiveMessage = input.required<BcElementProps['receiveMessage']>();
  protected readonly received = signal('');
  protected readonly failure = signal('');
  private subscription?: { unsubscribe: () => void };

  protected sendNowhere(): void {
    this.sendTo()('all', 'lost').catch((error: Error) => this.failure.set(error.message));
  }

  // The part subscribes once its inputs are set, which is after the constructor.
  ngOnInit(): void {
    this.subscription = this.receiveMessage()((message) => this.received.set(String(message)));
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }
}
