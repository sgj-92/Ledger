// Web, tests and anything without a Lock Screen: nothing to show.
import type { LockScreen } from './types';

const lockScreen: LockScreen = { showIntention() {}, showFocus() {} };
export default lockScreen;
