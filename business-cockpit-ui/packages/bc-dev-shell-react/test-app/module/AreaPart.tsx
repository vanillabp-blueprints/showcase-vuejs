import { useEffect, useState } from 'react';
import type { BcElementProps } from '@acme/bc-module-kit';

export default function AreaPart({ area, sendTo, receiveMessage }: { area: string; sendTo: BcElementProps['sendTo']; receiveMessage: BcElementProps['receiveMessage'] }) {
  const [received, setReceived] = useState('');
  const [failure, setFailure] = useState('');
  useEffect(() => {
    const subscription = receiveMessage((message) => setReceived(String(message)));
    return () => subscription.unsubscribe();
  }, [receiveMessage]);
  return (
    <div>
      <p data-testid="area-part">Area {area}</p>
      <button data-testid="send" onClick={() => sendTo('information', 'ping from body')}>Send</button>
      <button data-testid="send-nowhere" onClick={() => sendTo('all', 'lost').catch((error: Error) => setFailure(error.message))}>Send nowhere</button>
      <p data-testid="received">{received}</p>
      <p data-testid="send-failure">{failure}</p>
    </div>
  );
}
