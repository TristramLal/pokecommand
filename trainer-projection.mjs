export function profileProjection(row){
 if(row===null)return null;
 if(!row||row.version!==1||typeof row.name!=='string'||row.name.length>48||
    /[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(row.name)||
    !(row.level===null||Number.isInteger(row.level)&&row.level>=1&&row.level<=80))
  throw TypeError('Invalid saved profile');
 return Object.freeze({name:row.name.trim(),level:row.level});
}
