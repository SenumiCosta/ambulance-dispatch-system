import { useEffect, useState } from 'react';
import socket from './socket';

// True while the Socket.io connection to the server is open
export default function useSocketStatus() {
  const [connected, setConnected] = useState(() => socket.connected);

  useEffect(() => {
    const on = () => setConnected(true);
    const off = () => setConnected(false);
    socket.on('connect', on);
    socket.on('disconnect', off);
    return () => {
      socket.off('connect', on);
      socket.off('disconnect', off);
    };
  }, []);

  return connected;
}
