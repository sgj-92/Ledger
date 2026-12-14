// One choice from a list, in iOS's own action sheet. Resolves to the chosen index, or -1.
import { ActionSheetIOS } from 'react-native';

export function choose(title: string, options: string[], selected = -1): Promise<number> {
  return new Promise((resolve) => {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: [...options.map((o, i) => (i === selected ? o + '  ✓' : o)), 'Cancel'], cancelButtonIndex: options.length, userInterfaceStyle: 'dark' },
      (i) => resolve(i >= options.length ? -1 : i),
    );
  });
}
