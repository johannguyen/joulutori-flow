import { failoverBackend } from '../shared/backendChoice';
import { useEffect, useRef, useState } from 'react';
import { connectMapStream, mapSocketUrl } from './mapStream';
import type { MapStreamState } from './mapStream';
import type { SimulatorCommand } from './protocol';

export function useMapStream() {
  const [state, setState] = useState<MapStreamState>({ status: 'connecting', snapshot: null });
  const stream = useRef<ReturnType<typeof connectMapStream> | null>(null);

  useEffect(() => {
    const connection = connectMapStream(() => mapSocketUrl(window.location.href), setState, {
      onConnectionFailure: failoverBackend,
    });
    stream.current = connection;
    return () => {
      stream.current = null;
      connection.close();
    };
  }, []);

  function sendCommand(command: SimulatorCommand) {
    stream.current?.sendCommand(command);
  }

  return { state, sendCommand };
}
