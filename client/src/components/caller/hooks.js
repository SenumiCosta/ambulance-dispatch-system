import { useEffect, useState, useSyncExternalStore } from 'react';
import api from '../../services/api';
import socket from '../../services/socket';

/** True while the window matches a CSS media query, such as '(min-width: 960px)'. */
function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

// Same width as the 960px rules in caller.css
export const useWideLayout = () => useMediaQuery('(min-width: 960px)');

export function useDocumentTitle(title) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

/** True while the live connection to the server is up. */
export function useOnline() {
  return useSyncExternalStore(
    (onChange) => {
      socket.on('connect', onChange);
      socket.on('disconnect', onChange);
      return () => {
        socket.off('connect', onChange);
        socket.off('disconnect', onChange);
      };
    },
    () => socket.connected,
    () => false
  );
}

const hasPoint = (place) => Number.isFinite(place?.lat) && Number.isFinite(place?.lng);

/**
 * Hospitals to mark on the map, from Member 4's GET /api/hospitals.
 * Until that endpoint exists (or if it fails) the map simply shows no hospitals.
 */
export function useHospitals() {
  const [hospitals, setHospitals] = useState([]);

  useEffect(() => {
    let active = true;
    api
      .get('/api/hospitals')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : (data?.hospitals ?? data?.data ?? []);
        if (!active || !Array.isArray(list)) return;
        setHospitals(
          list
            .filter((hospital) => hasPoint(hospital?.location))
            .map(({ _id, name, location }) => ({ id: _id, name: String(name ?? ''), location }))
        );
      })
      .catch(() => {
        // No hospital list: nothing to show
      });
    return () => {
      active = false;
    };
  }, []);

  return hospitals;
}

// The last tracking code made on this device, so "Track your ambulance" can fill it in.
// It shows only the ambulance and status, never the caller's name or phone.
const KEY = 'caller-last-code';

export const rememberCode = (code) => {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // Storage can be blocked in private browsing
  }
};

/** "emg 4829a7", "4829A7" and "EMG-4829A7" all become "EMG-4829A7" */
export const cleanCode = (raw = '') => {
  const letters = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = letters.startsWith('EMG') ? letters.slice(3) : letters;
  return body ? `EMG-${body}` : '';
};

export const readLastCode = () => {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
};

const CLOSED = ['Completed', 'Cancelled'];

/**
 * The tracking code of a request made on this device that is still open.
 * `checked` turns true once the answer is known (straight away if there is no saved code).
 * Pass `enabled = false` to skip the check.
 */
export function useOpenRequest(enabled = true) {
  const [last] = useState(() => (enabled ? readLastCode() : ''));
  const [result, setResult] = useState(() => ({ code: '', checked: !last }));

  useEffect(() => {
    if (!last) return undefined;
    let active = true;
    api
      .get(`/api/incidents/track/${encodeURIComponent(last)}`)
      .then(({ data }) => {
        if (active) setResult({ code: CLOSED.includes(data.status) ? '' : last, checked: true });
      })
      .catch(() => {
        if (active) setResult({ code: '', checked: true });
      });
    return () => {
      active = false;
    };
  }, [last]);

  return result;
}
