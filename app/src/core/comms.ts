// Finishing an Action that belongs to a conversation or a matter (index.html
// afterLinkedCompletion, logConv, logMatter, setConvState, convStateLine). Pure: these build
// the fields to write; the record's other fields are never touched.
import { addDays } from './dates';
import { Conversation, LogEntry, Matter } from './sheet';

export const COMMS_LOG_MAX = 80;
export const ATTENTION_LABEL: Record<string, string> = {
  needs_me: 'Needs me', waiting_on_person: 'Waiting on them', waiting_on_third_party: 'Waiting on third party',
  follow_up_later: 'Follow up', no_action: 'No action', closed: 'Closed',
};

export function withLog(rec: { log?: LogEntry[] }, kind: string, text: string, nowIso: string): LogEntry[] {
  return [...(rec.log || []), { at: nowIso, kind, text }].slice(-COMMS_LOG_MAX);
}

export function participantNames(v: Conversation): string[] {
  return (v.participants || []).map((p) => String((p && p.name) || '')).filter(Boolean);
}

function friendlyDay(dateStr: string, today: string): string {
  if (dateStr === today) return 'today';
  const diff = Math.round((new Date(dateStr + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) / 86400000);
  if (diff === 1) return 'tomorrow';
  if (diff === -1) return 'yesterday';
  const d = new Date(dateStr + 'T00:00:00');
  if (diff > 1 && diff < 7) return ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()];
  return d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
}

export function convStateLine(v: Conversation, today: string): string {
  const st = v.attentionState || 'needs_me';
  if (st === 'waiting_on_person') return 'Waiting on ' + (v.waitingOn || participantNames(v).join(' + ') || 'them');
  if (st === 'waiting_on_third_party') return 'Waiting on ' + (v.waitingOn || 'a third party');
  if (st === 'follow_up_later') return v.nextFollowUpAt ? 'Follow up ' + friendlyDay(v.nextFollowUpAt, today) : 'Follow up';
  return ATTENTION_LABEL[st] || 'Needs me';
}

// the Action done, on the conversation's movement
export function convDonePatch(v: Conversation, title: string, nowIso: string): Record<string, unknown> {
  return { log: withLog(v, 'done', title, nowIso), lastActivityAt: nowIso, updatedAt: nowIso };
}
export function matterLogPatch(m: Matter, kind: string, text: string, nowIso: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return { log: withLog(m, kind, text, nowIso), ...extra, updatedAt: nowIso };
}

// what happens next with the conversation; followUp YYYY-MM-DD, or null to leave it
export function convStatePatch(v: Conversation, next: string, waitingOn: string | null, followUp: string | null, nowIso: string, today: string): Record<string, unknown> {
  const patch: Record<string, unknown> = { attentionState: next };
  if (waitingOn != null) patch.waitingOn = waitingOn;
  if (next === 'waiting_on_person' && waitingOn == null && !v.waitingOn) patch.waitingOn = participantNames(v).join(' + ');
  if (followUp) patch.nextFollowUpAt = followUp;
  patch.log = withLog(v, 'state', convStateLine({ ...v, ...patch } as Conversation, today), nowIso);
  patch.updatedAt = nowIso;
  return patch;
}

// the follow-up shortcuts the sheet offers beside the date picker
export function followUpChoices(today: string): { label: string; date: string }[] {
  return [{ label: 'Tomorrow', date: addDays(today, 1) }, { label: 'In 3 days', date: addDays(today, 3) }, { label: 'Next week', date: addDays(today, 7) }];
}
