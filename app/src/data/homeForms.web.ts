// DESIGN PREVIEW ONLY. Metro uses this file instead of homeForms.ts for the web preview: the
// same exports, against home.web.ts's made-up Home. Edits change its records in place; steps
// are made through its own create(). A brand-new template or ongoing task can't be added to
// home.web.ts's lists from here, so it is kept below and logged, not shown. Never in the app.
import * as hw from './home';
import type { HomeReq, Ongoing, Template } from '../core/home';

let tmpl: Template[] = [], og: Ongoing[] = [], reqs: HomeReq[] = [];
hw.watchRecurring('', '', true, (l) => { tmpl = l; });
hw.watchOngoing('', '', true, (l) => { og = l; });
hw.watchRequests('', '', true, (l) => { reqs = l; });
const emit = () => hw.markRead('__preview__', '', '');   // a no-op write that tells every listener
const made: Record<string, unknown>[] = [];
let n = 0;
const id = (p: string) => p + Date.now().toString(36) + (n++);

export const newTemplateId = () => id('t');
export const newOngoingId = () => id('o');
export const newRequestId = () => hw.newId();
export async function createTemplate(tid: string, rec: Record<string, unknown>): Promise<boolean> {
  made.push({ id: tid, ...rec });
  console.log('preview: new recurring responsibility', tid);
  return true;
}
export async function updateTemplate(tid: string, patch: Record<string, unknown>): Promise<boolean> {
  const t = tmpl.find((x) => x.id === tid);
  if (t) Object.assign(t, patch);
  emit();
  return true;
}
export async function createOngoing(oid: string, rec: Record<string, unknown>, fromReqId: string | null, reqPatch: Record<string, unknown> | null): Promise<boolean> {
  made.push({ id: oid, ...rec });
  console.log('preview: new ongoing task', oid);
  const r = fromReqId ? reqs.find((x) => x.id === fromReqId) : null;
  if (r && reqPatch) Object.assign(r, reqPatch);
  emit();
  return true;
}
export async function updateOngoing(oid: string, me: string, patch: Record<string, unknown>): Promise<boolean> {
  const o = og.find((x) => x.id === oid);
  if (o) Object.assign(o, patch, { updatedAt: new Date().toISOString(), updatedByUid: me });
  emit();
  return true;
}
export async function addSteps(oid: string, me: string, steps: { id: string; rec: Record<string, unknown>; meta: Record<string, unknown> }[], ogPatch: Record<string, unknown>): Promise<boolean> {
  for (const s of steps) await hw.create(s.id, s.rec, me, s.meta, []);
  const o = og.find((x) => x.id === oid);
  if (o) Object.assign(o, ogPatch);
  emit();
  return true;
}
export const newBatchId = () => id('b');
export async function announce(): Promise<void> {}
