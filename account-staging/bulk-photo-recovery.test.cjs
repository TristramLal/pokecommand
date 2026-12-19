const {test}=require('node:test');
const assert=require('node:assert/strict');
const {plan}=require('./bulk-photo-recovery.js');
const record={id:'existing',name:'Eevee',cp:'452',atk:15,def:8,hp:4,form:'',flags:'Shiny',currentHP:'82',maxHP:'82'};
const frame=new Blob(['test frame']);
const row=(changes={})=>({p:{...record,...changes},frame});
const match=(rows,records=[record],hasImage=()=>false)=>plan(rows,records,hasImage).map(({record})=>record.id);
test('recover only a single complete matching frame without mutating the collection',()=>{
 const p=Object.freeze({...record}),rows=Object.freeze([row({name:' EEVEE ',cp:'0452',flags:'Favourite, shiny'})]);
 assert.deepEqual(match(rows,Object.freeze([p])),['existing']);
 assert.equal(plan(rows,[p],()=>false)[0].frame,frame);
 assert.deepEqual(p,record);
});
test('skip incorrect values, unsupported certainty, ambiguous selection and existing photos',()=>{
 for(const v of [{atk:''},{hp:16},{cp:0},{name:'Pikachu'},{flags:''},{currentHP:'48'},{maxHP:'99'},{form:'Normal'}])
  assert.deepEqual(match([row(v)]),[],JSON.stringify(v));
 assert.deepEqual(match([row(),row()]),[]);
 assert.deepEqual(match([row()],[record,{...record,id:'other'}]),[]);
 assert.deepEqual(match([row()],[record],id=>id===record.id),[]);
});
