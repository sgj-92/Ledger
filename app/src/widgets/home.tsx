// Web, tests and anything without Home Screen widgets: nothing to show, no ticks to read.
import type { HomeWidgets } from './types';

const homeWidgets: HomeWidgets = {
  showDay() {},
  showFocus() {},
  readDay: async () => [],
  onPress: () => () => {},
};
export default homeWidgets;
