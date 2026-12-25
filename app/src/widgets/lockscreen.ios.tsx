// The Lock Screen on iPhone (SwiftUI through Expo UI): the day's intention as a widget, and the
// focus now as a Live Activity, pinned with no timer or counting down with one. Layouts run in
// the widget's own runtime, so everything they use is declared inside them.
import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font, foregroundStyle, italic, lineLimit, minimumScaleFactor, monospacedDigit, padding } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, createWidget, type LiveActivity, type LiveActivityEnvironment, type WidgetEnvironment } from 'expo-widgets';

import { EMPTY_INTENTION, type FocusActivityProps, type IntentionProps, type LockScreen } from './types';

const Intention = (props: IntentionProps, environment: WidgetEnvironment) => {
  'widget';
  const d = environment.date ?? new Date();
  const pad = (n: number) => (n < 10 ? '0' : '') + n;
  const todayKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const text = props.date === todayKey ? props.intention.trim() : '';
  // no intention yet: the day's quote (core/quotes.ts), then the prompt
  const q = text ? null : (Array.isArray(props.quotes) ? props.quotes : []).find((x) => x.date === todayKey);
  const prompt = props.date === todayKey ? 'Set today’s intention' : 'Open Ledger Native';
  if (environment.widgetFamily === 'accessoryInline') {
    return <Text modifiers={[lineLimit(1)]}>{text ? '“' + text + '”' : q && q.text.length <= 32 ? q.text : prompt}</Text>;
  }
  if (q) {
    return (
      <VStack alignment="leading" spacing={1} modifiers={[containerBackground('clear', 'widget')]}>
        <Text modifiers={[font({ size: 13, weight: 'medium', design: 'serif' }), italic(), lineLimit(2), minimumScaleFactor(0.8)]}>{'“' + q.text + '”'}</Text>
        <Text modifiers={[font({ size: 11 }), foregroundStyle({ type: 'hierarchical', style: 'secondary' }), lineLimit(1)]}>{'— ' + q.by}</Text>
        <Text modifiers={[font({ size: 11, weight: 'semibold' }), lineLimit(1)]}>{prompt}</Text>
      </VStack>
    );
  }
  return (
    <VStack alignment="leading" spacing={2} modifiers={[containerBackground('clear', 'widget')]}>
      <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>TODAY</Text>
      <Text modifiers={[font({ size: 15, weight: 'semibold' }), lineLimit(3)]}>{text || 'Set today’s intention'}</Text>
    </VStack>
  );
};

const Focus = (props: FocusActivityProps, environment: LiveActivityEnvironment) => {
  'widget';
  const gold = '#dcb878';
  const ends = props.endsAt ? new Date(props.endsAt) : null;
  const since = new Date(props.since);
  const far = new Date(props.since + 24 * 3600 * 1000);
  // a timer counts down to its end; a focus with none counts up from when it was set
  const clock = (size: number) => (ends
    ? <Text timerInterval={{ lower: new Date(Math.min(props.since, props.endsAt)), upper: ends }} countsDown
        modifiers={[font({ size, weight: 'semibold' }), monospacedDigit(), foregroundStyle(gold)]} />
    : <Text timerInterval={{ lower: since, upper: far }} countsDown={false}
        modifiers={[font({ size, weight: 'semibold' }), monospacedDigit(), foregroundStyle(gold)]} />);
  const label = ends ? 'FOCUS · TIME LEFT' : 'FOCUS · ON IT FOR';
  return {
    banner: (
      <VStack alignment="leading" spacing={4} modifiers={[padding({ all: 16 })]}>
        <HStack>
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(environment.isStale ? { type: 'hierarchical', style: 'secondary' } : gold)]}>{label}</Text>
          <Spacer />
          {clock(17)}
        </HStack>
        <Text modifiers={[font({ size: 17, weight: 'semibold' }), lineLimit(2)]}>{props.title}</Text>
      </VStack>
    ),
    compactLeading: <Text modifiers={[foregroundStyle(gold), font({ size: 13, weight: 'bold' })]}>◎</Text>,
    compactTrailing: clock(13),
    minimal: <Text modifiers={[foregroundStyle(gold), font({ size: 13, weight: 'bold' })]}>◎</Text>,
    expandedLeading: <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(gold)]}>FOCUS</Text>,
    expandedTrailing: clock(15),
    expandedBottom: <Text modifiers={[font({ size: 16, weight: 'semibold' }), lineLimit(2)]}>{props.title}</Text>,
  };
};

const intentionWidget = createWidget<IntentionProps>('Intention', Intention, EMPTY_INTENTION);
const focusActivity = createLiveActivity<FocusActivityProps>('Focus', Focus);

let current: LiveActivity<FocusActivityProps> | null = null;
let shown = '';

const lockScreen: LockScreen = {
  showIntention(p) {
    try {
      // now, then each midnight of the week its quotes cover, so each morning has its own
      const nights: Date[] = [];
      for (let i = 1; i < Math.max(2, (p.quotes || []).length); i++) {
        const d = new Date();
        d.setHours(24 * i, 0, 0, 0);
        nights.push(d);
      }
      intentionWidget.updateTimeline([{ date: new Date(), props: p }, ...nights.map((date) => ({ date, props: p }))]);
    } catch { /* no widget extension in this build */ }
  },
  showFocus(p) {
    const key = p ? JSON.stringify(p) : '';
    if (key === shown) return;
    shown = key;
    try {
      // one Live Activity: the one this app started, or one left from before it was closed
      if (!current) current = focusActivity.getInstances()[0] || null;
      if (!p) {
        focusActivity.getInstances().forEach((a) => { a.end('immediate').catch(() => {}); });
        current = null;
        return;
      }
      const stale = p.endsAt ? new Date(p.endsAt + 60 * 60000) : undefined;
      if (current) current.update(p, stale).catch(() => {});
      else current = focusActivity.start(p, 'ledgernative://focus', stale);
    } catch {
      current = null;   // Live Activities off, or not supported here
    }
  },
};
export default lockScreen;
