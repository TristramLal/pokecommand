// For local Workers emulation only; not linked to actual staging or a live vault.
export function durableDriver(storage){
 const bind=args=>args.map(x=>x instanceof Uint8Array
   ? x.buffer.slice(x.byteOffset,x.byteOffset+x.byteLength) : x);
 const sql=storage.sql;
 return {
  init:query=>sql.exec(query),
  query:(query,...args)=>sql.exec(query,...bind(args)).next().value,
  execute(query,...args){return {changes:sql.exec(query,...bind(args)).rowsWritten}},
  rows:(query,...args)=>sql.exec(query,...bind(args)),
  transaction:fn=>storage.transactionSync(fn)
 };
}
