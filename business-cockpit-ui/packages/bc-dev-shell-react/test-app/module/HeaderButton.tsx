import type { BcElementProps } from '@acme/bc-module-kit';

export default function HeaderButton({ currentUser, showNotification }: { currentUser?: { id: string }; showNotification: BcElementProps['showNotification'] }) {
  return <button data-testid="header-button" onClick={() => showNotification({ level: 'info', text: 'Header button clicked' })}>Hello {currentUser?.id ?? 'nobody'}</button>;
}
