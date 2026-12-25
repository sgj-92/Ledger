// The Home Screen on iPhone (SwiftUI through Expo UI, as lockscreen.ios.tsx): Today, Flow and
// Focus. Layouts run in the widget's own runtime, so everything they use is declared inside
// them. A circle is a button: its press, in the layout, adds the row's key to `toggled` (or
// takes it out), so it shows done at once; Ledger Native saves it when it next opens
// (core/widgetModel.ts: widgetChanges).
import { Button, HStack, Image, Link, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  buttonStyle, containerBackground, font, foregroundStyle, frame, italic, lineLimit, minimumScaleFactor, monospacedDigit, strikethrough, tint, widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { addUserInteractionListener, createWidget, type WidgetEnvironment } from 'expo-widgets';

import {
  EMPTY_DAY, EMPTY_FOCUS, type DayWidgetProps, type FocusWidgetProps, type HomeWidgets, type WidgetEntry, type WidgetRow,
} from './types';

const Today = (props: DayWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const gold = '#dcb878';
  const bg = environment.colorScheme === 'dark' ? '#16120e' : '#fbf8f3';
  const soft = { type: 'hierarchical', style: 'secondary' } as const;
  const d = environment.date ?? new Date();
  const pad = (n: number) => (n < 10 ? '0' : '') + n;
  const todayKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fill = [frame({ maxWidth: 9999, maxHeight: 9999, alignment: 'topLeading' }), containerBackground(bg, 'widget')];
  if (!props.date || props.date !== todayKey) {
    // waiting for the app: the day's quote, then the prompt to open it (core/quotes.ts)
    const q = (Array.isArray(props.quotes) ? props.quotes : []).find((x) => x.date === todayKey);
    const fam = environment.widgetFamily;
    if (q) {
      const size = fam === 'systemLarge' ? 22 : fam === 'systemSmall' ? 15 : 17;
      return (
        <VStack alignment="leading" spacing={fam === 'systemLarge' ? 8 : 4} modifiers={[...fill, widgetURL('ledgernative://')]}>
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(gold)]}>TODAY</Text>
          <Text modifiers={[font({ size, weight: 'medium', design: 'serif' }), italic(), lineLimit(fam === 'systemLarge' ? 7 : fam === 'systemSmall' ? 5 : 3), minimumScaleFactor(0.8)]}>{'“' + q.text + '”'}</Text>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(soft), lineLimit(1)]}>{'— ' + q.by}</Text>
          <Spacer />
          <Text modifiers={[font({ size: fam === 'systemSmall' ? 12 : 13, weight: 'semibold' }), foregroundStyle(gold), lineLimit(1), minimumScaleFactor(0.85)]}>
            {!props.date || fam === 'systemSmall' ? 'Open Ledger Native' : 'Open Ledger Native to start today'}
          </Text>
        </VStack>
      );
    }
    return (
      <VStack alignment="leading" spacing={4} modifiers={[...fill, widgetURL('ledgernative://')]}>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(gold)]}>TODAY</Text>
        <Text modifiers={[font({ size: 15, weight: 'semibold' }), lineLimit(3)]}>{props.date ? 'Open Ledger Native for today' : 'Open Ledger Native'}</Text>
      </VStack>
    );
  }
  const toggled = Array.isArray(props.toggled) ? props.toggled : [];
  const isDone = (r: WidgetRow) => r.done !== toggled.includes(r.k);
  const counted = props.rows.filter((r) => r.kind !== 'e');
  const total = counted.length;
  const done = counted.filter(isDone).length;
  // still to do as written: something ticked here stays in view, struck through, until the app saves it
  const todo = counted.filter((r) => !r.done);
  const family = environment.widgetFamily;
  const head = 'TODAY · ' + props.label.toUpperCase();
  const count = total ? done + ' of ' + total + ' done' : 'Nothing planned';

  if (family === 'systemSmall') {
    const next = todo.filter((r) => !isDone(r))[0];
    return (
      <VStack alignment="leading" spacing={4} modifiers={[...fill, widgetURL('ledgernative://')]}>
        <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(gold), lineLimit(1)]}>{props.label.toUpperCase()}</Text>
        <Text modifiers={[font({ size: 26, weight: 'bold' }), monospacedDigit(), lineLimit(1)]}>{total ? done + '/' + total : '—'}</Text>
        <Text modifiers={[font({ size: 12 }), foregroundStyle(soft), lineLimit(1)]}>{total ? (done === total ? 'All done' : 'done') : 'Nothing planned'}</Text>
        {total ? <ProgressView value={done / total} modifiers={[tint(gold)]} /> : <Spacer />}
        <Spacer />
        {next ? <Text modifiers={[font({ size: 13, weight: 'medium' }), lineLimit(2)]}>{(next.time ? next.time + ' ' : '') + next.title}</Text>
          : props.prime ? <Text modifiers={[font({ size: 13, weight: 'medium' }), lineLimit(2)]}>{props.prime}</Text> : <Spacer />}
      </VStack>
    );
  }

  const max = family === 'systemLarge' ? 8 : 3;
  const lines = (props.prime ? max - 1 : max);
  const shown = todo.slice(0, Math.max(0, lines));
  const more = todo.length - shown.length;
  const circle = (r: WidgetRow) => {
    const icon = <Image systemName={isDone(r) ? 'checkmark.circle.fill' : 'circle'} size={20} color={gold} />;
    // training opens its log in the app, as its circle does on Today
    if (r.kind === 't') return <Link destination={r.url}>{icon}</Link>;
    return (
      <Button target={r.k} modifiers={[buttonStyle('plain')]}
        onPress={() => ({ toggled: toggled.includes(r.k) ? toggled.filter((x) => x !== r.k) : [...toggled, r.k] })}>
        {icon}
      </Button>
    );
  };
  return (
    <VStack alignment="leading" spacing={family === 'systemLarge' ? 8 : 5} modifiers={[...fill, widgetURL('ledgernative://')]}>
      <HStack spacing={6}>
        <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(gold), lineLimit(1)]}>{head}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(soft), monospacedDigit(), lineLimit(1)]}>{count}</Text>
      </HStack>
      {total ? <ProgressView value={done / total} modifiers={[tint(gold)]} /> : null}
      {props.prime ? (
        <Link destination="ledgernative://prime">
          <HStack spacing={8}>
            <Text modifiers={[font({ size: 14, weight: 'medium' }), foregroundStyle(gold), lineLimit(1)]}>{props.prime}</Text>
            <Spacer />
          </HStack>
        </Link>
      ) : null}
      {shown.map((r) => (
        <HStack key={r.k} spacing={8}>
          <Link destination={r.url}>
            <HStack spacing={6}>
              {r.time ? <Text modifiers={[font({ size: 12 }), monospacedDigit(), foregroundStyle(soft)]}>{r.time}</Text> : null}
              <Text modifiers={[font({ size: 14, weight: 'medium' }), lineLimit(1), strikethrough({ isActive: isDone(r), pattern: 'solid' }),
                ...(isDone(r) ? [foregroundStyle(soft)] : [])]}>{(r.star ? '★ ' : '') + r.title}</Text>
            </HStack>
          </Link>
          <Spacer />
          {circle(r)}
        </HStack>
      ))}
      {!todo.length && total ? <Text modifiers={[font({ size: 14, weight: 'medium' }), foregroundStyle(soft)]}>All done for today</Text> : null}
      {more > 0 ? <Text modifiers={[font({ size: 12 }), foregroundStyle(soft)]}>{'+' + more + ' more'}</Text> : null}
      <Spacer />
    </VStack>
  );
};

const Flow = (props: DayWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const gold = '#dcb878';
  const bg = environment.colorScheme === 'dark' ? '#16120e' : '#fbf8f3';
  const soft = { type: 'hierarchical', style: 'secondary' } as const;
  const d = environment.date ?? new Date();
  const pad = (n: number) => (n < 10 ? '0' : '') + n;
  const todayKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fill = [frame({ maxWidth: 9999, maxHeight: 9999, alignment: 'topLeading' }), containerBackground(bg, 'widget')];
  if (!props.date || props.date !== todayKey) {
    // waiting for the app: the day's quote, then the prompt to open it (core/quotes.ts)
    const q = (Array.isArray(props.quotes) ? props.quotes : []).find((x) => x.date === todayKey);
    const fam = environment.widgetFamily;
    if (q) {
      const size = fam === 'systemLarge' ? 22 : fam === 'systemSmall' ? 15 : 17;
      return (
        <VStack alignment="leading" spacing={fam === 'systemLarge' ? 8 : 4} modifiers={[...fill, widgetURL('ledgernative://?mode=flow')]}>
          <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(gold)]}>FLOW</Text>
          <Text modifiers={[font({ size, weight: 'medium', design: 'serif' }), italic(), lineLimit(fam === 'systemLarge' ? 7 : fam === 'systemSmall' ? 5 : 3), minimumScaleFactor(0.8)]}>{'“' + q.text + '”'}</Text>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(soft), lineLimit(1)]}>{'— ' + q.by}</Text>
          <Spacer />
          <Text modifiers={[font({ size: fam === 'systemSmall' ? 12 : 13, weight: 'semibold' }), foregroundStyle(gold), lineLimit(1), minimumScaleFactor(0.85)]}>
            {!props.date || fam === 'systemSmall' ? 'Open Ledger Native' : 'Open Ledger Native to start today'}
          </Text>
        </VStack>
      );
    }
    return (
      <VStack alignment="leading" spacing={4} modifiers={[...fill, widgetURL('ledgernative://?mode=flow')]}>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(gold)]}>FLOW</Text>
        <Text modifiers={[font({ size: 15, weight: 'semibold' }), lineLimit(2)]}>{props.date ? 'Open Ledger Native for today' : 'Open Ledger Native'}</Text>
      </VStack>
    );
  }
  const toggled = Array.isArray(props.toggled) ? props.toggled : [];
  const isDone = (r: WidgetRow) => r.done !== toggled.includes(r.k);
  const rows = props.rows;
  const nowMin = d.getHours() * 60 + d.getMinutes();
  const startOf = (r: WidgetRow) => (r.time ? Number(r.time.slice(0, 2)) * 60 + Number(r.time.slice(3, 5)) : -1);
  // now sits after what's behind you, never past a timed thing still to come (as buildFlow)
  let limit = rows.length;
  for (let i = 0; i < rows.length; i++) if (startOf(rows[i]) > nowMin) { limit = i; break; }
  let behind = -1;
  for (let i = 0; i < limit; i++) if ((rows[i].time && startOf(rows[i]) <= nowMin) || isDone(rows[i])) behind = i;
  const nowAt = behind + 1;
  const large = environment.widgetFamily === 'systemLarge';
  const n = large ? 9 : 4;
  const from = Math.max(0, Math.min(nowAt - (large ? 2 : 1), rows.length - n));
  const shown = rows.slice(from, from + n);
  const done = rows.filter((r) => r.kind !== 'e' && isDone(r)).length;
  const total = rows.filter((r) => r.kind !== 'e').length;
  const nowLine = (
    <HStack key="now" spacing={6}>
      <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(gold), monospacedDigit(), frame({ width: 40, alignment: 'leading' })]}>
        {pad(d.getHours()) + ':' + pad(d.getMinutes())}
      </Text>
      <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(gold)]}>NOW</Text>
      <Spacer />
    </HStack>
  );
  const row = (r: WidgetRow) => {
    const done = isDone(r);
    const icon = <Image systemName={done ? 'checkmark.circle.fill' : 'circle'} size={19} color={r.kind === 'e' ? undefined : gold} />;
    return (
      <HStack key={r.k} spacing={6}>
        <Link destination={r.url}>
          <HStack spacing={6}>
            <Text modifiers={[font({ size: 12 }), monospacedDigit(), foregroundStyle(soft), frame({ width: 40, alignment: 'leading' })]}>{r.time || ''}</Text>
            <Text modifiers={[font({ size: 14, weight: r.kind === 'e' ? 'regular' : 'medium' }), lineLimit(1), strikethrough({ isActive: done, pattern: 'solid' }),
              ...(done || r.kind === 'e' ? [foregroundStyle(soft)] : [])]}>{(r.star ? '★ ' : '') + r.title}</Text>
          </HStack>
        </Link>
        <Spacer />
        {r.kind === 't' ? <Link destination={r.url}>{icon}</Link> : (
          <Button target={r.k} modifiers={[buttonStyle('plain')]}
            onPress={() => ({ toggled: toggled.includes(r.k) ? toggled.filter((x) => x !== r.k) : [...toggled, r.k] })}>
            {icon}
          </Button>
        )}
      </HStack>
    );
  };
  const body = shown.flatMap((r, i) => (from + i === nowAt ? [nowLine, row(r)] : [row(r)]));
  if (nowAt === from + shown.length && shown.length < n) body.push(nowLine);
  return (
    <VStack alignment="leading" spacing={large ? 7 : 4} modifiers={[...fill, widgetURL('ledgernative://?mode=flow')]}>
      <HStack spacing={6}>
        <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(gold), lineLimit(1)]}>{'FLOW · ' + props.label.toUpperCase()}</Text>
        <Spacer />
        {total ? <Text modifiers={[font({ size: 11, weight: 'medium' }), foregroundStyle(soft), monospacedDigit()]}>{done + ' of ' + total + ' done'}</Text> : null}
      </HStack>
      {rows.length ? body : <Text modifiers={[font({ size: 14 }), foregroundStyle(soft)]}>Nothing on today’s Flow</Text>}
      <Spacer />
    </VStack>
  );
};

const Focus = (props: FocusWidgetProps, environment: WidgetEnvironment) => {
  'widget';
  const gold = '#dcb878';
  const bg = environment.colorScheme === 'dark' ? '#16120e' : '#fbf8f3';
  const soft = { type: 'hierarchical', style: 'secondary' } as const;
  const now = (environment.date ?? new Date()).getTime();
  const fill = [frame({ maxWidth: 9999, maxHeight: 9999, alignment: 'topLeading' }), containerBackground(bg, 'widget'), widgetURL('ledgernative://focus')];
  const big = environment.widgetFamily === 'systemMedium';
  if (!props.on || !props.title) {
    return (
      <VStack alignment="leading" spacing={4} modifiers={fill}>
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle(gold)]}>FOCUS</Text>
        <Text modifiers={[font({ size: 16, weight: 'semibold' }), lineLimit(2)]}>{props.on ? 'No focus set' : 'Open Ledger Native'}</Text>
        <Spacer />
        {props.on ? <Text modifiers={[font({ size: 12 }), foregroundStyle(soft)]}>Tap to choose one</Text> : null}
      </VStack>
    );
  }
  const ends = props.endsAt ? new Date(props.endsAt) : null;
  const up = !!ends && now >= props.endsAt;
  const label = ends ? (up ? 'TIME’S UP' : 'TIME LEFT') : 'ON IT FOR';
  const clock = ends
    ? (up ? <Text modifiers={[font({ size: big ? 30 : 26, weight: 'semibold' }), foregroundStyle(gold)]}>0:00</Text>
      : <Text timerInterval={{ lower: new Date(Math.min(props.since, props.endsAt)), upper: ends }} countsDown
          modifiers={[font({ size: big ? 30 : 26, weight: 'semibold' }), monospacedDigit(), foregroundStyle(gold)]} />)
    : <Text timerInterval={{ lower: new Date(props.since), upper: new Date(props.since + 24 * 3600 * 1000) }} countsDown={false}
        modifiers={[font({ size: big ? 30 : 26, weight: 'semibold' }), monospacedDigit(), foregroundStyle(gold)]} />;
  return (
    <VStack alignment="leading" spacing={4} modifiers={fill}>
      <Text modifiers={[font({ size: 11, weight: 'semibold' }), foregroundStyle(gold)]}>{'FOCUS · ' + label}</Text>
      <Text modifiers={[font({ size: big ? 18 : 15, weight: 'semibold' }), lineLimit(big ? 2 : 3)]}>{props.title}</Text>
      <Spacer />
      {clock}
    </VStack>
  );
};

const todayWidget = createWidget<DayWidgetProps>('LedgerToday', Today, EMPTY_DAY);
const flowWidget = createWidget<DayWidgetProps>('LedgerFlow', Flow, EMPTY_DAY);
const focusWidget = createWidget<FocusWidgetProps>('LedgerFocus', Focus, EMPTY_FOCUS);

const homeWidgets: HomeWidgets = {
  showDay(p, dates) {
    try {
      const entries = dates.map((date) => ({ date, props: p }));
      todayWidget.updateTimeline(entries);
      flowWidget.updateTimeline(entries);
    } catch { /* no widget extension in this build */ }
  },
  showFocus(p, dates) {
    try { focusWidget.updateTimeline(dates.map((date) => ({ date, props: p }))); } catch { /* as above */ }
  },
  async readDay() {
    const read = async (w: typeof todayWidget): Promise<WidgetEntry<DayWidgetProps>[]> => {
      try { return await w.getTimeline(); } catch { return []; }
    };
    return [await read(todayWidget), await read(flowWidget)];
  },
  onPress(cb) {
    try {
      const sub = addUserInteractionListener((e) => { if (e.source === 'LedgerToday' || e.source === 'LedgerFlow') cb(); });
      return () => sub.remove();
    } catch {
      return () => {};
    }
  },
};
export default homeWidgets;
