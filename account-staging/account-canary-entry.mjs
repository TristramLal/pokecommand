import incumbent,{AccountBetaCollection as IncumbentCollection} from './incumbent-runtime/account-staging/account-beta-entry.mjs';
import candidate from './account-beta-entry.mjs';
import {serveConfirmedDelete} from './confirmed-delete.mjs';
import {selectAccountRelease} from './select-account-release.mjs';
// Preserve the pinned runtime for all existing calls and retain the same binding and schema.
export class AccountBetaCollection extends IncumbentCollection {
 async fetch(request){
  return await serveConfirmedDelete(request,this.importer)??super.fetch(request);
 }
}
export default selectAccountRelease(incumbent,candidate);
