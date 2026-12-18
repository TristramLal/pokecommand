import incumbent from './incumbent-runtime/account-staging/account-beta-entry.mjs';
import candidate from './account-beta-entry.mjs';
import {selectAccountRelease} from './select-account-release.mjs';
// The original collection class and namespace are unchanged; all persisted data stays in place.
export {AccountBetaCollection} from './incumbent-runtime/account-staging/account-beta-entry.mjs';
export default selectAccountRelease(incumbent,candidate);
