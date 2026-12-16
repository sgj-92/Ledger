// One choice from a list, in iOS's own action sheet. Resolves to the chosen index, or -1.
import { ActionSheetIOS, Alert } from 'react-native';
import { SCHEME } from './theme';

export function choose(title: string, options: string[], selected = -1): Promise<number> {
  return new Promise((resolve) => {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: [...options.map((o, i) => (i === selected ? o + '  ✓' : o)), 'Cancel'], cancelButtonIndex: options.length, userInterfaceStyle: SCHEME },
      (i) => resolve(i >= options.length ? -1 : i),
    );
  });
}

// A short line of text in iOS's own prompt (a new client's name). Resolves to it trimmed, or ''.
export function askText(title: string, message: string, ok = 'Add'): Promise<string> {
  return new Promise((resolve) => {
    Alert.prompt(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve('') },
      { text: ok, onPress: (v?: string) => resolve(String(v || '').trim()) },
    ], 'plain-text', '', 'default', { userInterfaceStyle: SCHEME } as never);
  });
}
