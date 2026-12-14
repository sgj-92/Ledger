// Records a sheet reads only while it is open: the pick lists and an Action's private
// updates. Owner data, so only ever used behind the owner gate (the sheets are).
import { useEffect, useState } from 'react';
import * as fb from './firebase';
import { ActionUpdate } from '../core/sheet';

export function useList<T>(name: fb.ListName): (T & { id: string })[] {
  const [list, setList] = useState<(T & { id: string })[]>([]);
  useEffect(() => fb.watchList<T>(name, setList, () => setList([])), [name]);
  return list;
}

// null until the first answer, so the timeline can show it's loading
export function useActionUpdates(uid: string, actionId: string): ActionUpdate[] | null {
  const [list, setList] = useState<ActionUpdate[] | null>(null);
  useEffect(() => {
    if (!uid) return;
    return fb.watchActionUpdates(uid, actionId, setList, () => setList([]));
  }, [uid, actionId]);
  return list;
}
