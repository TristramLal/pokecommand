// Fixture only: establishes the launch container, not identity or access.
export function returnGate({session, device, random, isInstalled}) {
 const pendingKey='pc:return-proof:pending', deviceKey='pc:return-proof:device';
 function begin() {
  let marker=device.getItem(deviceKey);
  if(!marker) { marker=random(); device.setItem(deviceKey,marker); }
  const ticket={state:random(),marker,installed:isInstalled()};
  session.setItem(pendingKey,JSON.stringify(ticket));
  return ticket.state;
 }
 function accept(result,state) {
  if(!['invited','cancelled'].includes(result)||typeof state!=='string'||!state) return 'ignored';
  let pending;
  try { pending=JSON.parse(session.getItem(pendingKey)||'null'); }
  catch { return 'ignored'; }
  if(!pending||pending.state!==state||pending.installed!==isInstalled()||
    !pending.marker||pending.marker!==device.getItem(deviceKey)) return 'ignored';
  session.removeItem(pendingKey);
  return result;
 }
 return {begin,accept};
}
