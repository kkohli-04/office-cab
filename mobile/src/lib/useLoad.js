import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/* GET one thing for a screen. */
export function useLoad(path) {
  const [data, setData] = useState(null); const [error, setError] = useState(null);
  const load = useCallback(() => { setError(null); return api('GET', path).then(setData, setError); }, [path]);
  useEffect(() => { load(); }, [load]);
  return { data, error, load, setData };
}
