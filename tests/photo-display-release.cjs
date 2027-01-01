const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('index.html','utf8');
test('display URL sweep keeps still-mounted shared images and releases only detached URLs',()=>{
 const photoUrls=new Map([['one','blob:one'],['two','blob:two'],['three','blob:three']]),revoked=[],observed=[];
 let mounted=[{src:'blob:one'},{src:'blob:one'},{src:'blob:three'}],callback;
 const document={querySelectorAll:()=>mounted,getElementById:id=>({id})};
 const ctx=vm.createContext({document,photoUrls,URL:{revokeObjectURL:url=>revoked.push(url)},MutationObserver:class{constructor(fn){callback=fn}observe(node,options){observed.push([node.id,options.childList,options.subtree])}}});
 vm.runInContext(source.slice(source.indexOf('function releaseDetachedPokemonPhotoUrls('),source.indexOf("const PHOTO_DB='pokecommand-photos-v1'")),ctx);
 ctx.watchDetachedPokemonPhotoUrls();
 assert.deepEqual(observed,[['view',true,true],['modal',true,true]]);
 const image={nodeType:1,matches:()=>true},wrapper={nodeType:1,matches:()=>false,querySelector:()=>image};
 callback([{removedNodes:[{nodeType:3}]}]);assert.deepEqual(revoked,[]);
 callback([{removedNodes:[wrapper]}]);assert.deepEqual(revoked,['blob:two']);assert.equal(photoUrls.size,2);
 mounted=[{src:'blob:one'}];callback([{removedNodes:[image]}]);assert.deepEqual(revoked,['blob:two','blob:three']);
 mounted=[];callback([{removedNodes:[wrapper]}]);assert.deepEqual(revoked,['blob:two','blob:three','blob:one']);assert.equal(photoUrls.size,0);
 callback([{removedNodes:[image]}]);assert.equal(revoked.length,3);
 assert.match(source,/async function showPokemonPhotos\(\)\{\s*releaseDetachedPokemonPhotoUrls\(\);\s*const nodes=.*if\(!nodes.length\)return/);
 assert.match(source,/watchDetachedPokemonPhotoUrls\(\);\s*render\(\);if\(!Object.keys\(dexMap\).length\)/);
});
