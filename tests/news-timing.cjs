const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
for(const file of ['index.html','beta/index.html']){
 const src=fs.readFileSync(path.join(__dirname,'..',file),'utf8');
 const state={newsEventSearch:{value:'Pikachu',focus(){}},newsEventGroup:{value:'raids'},newsEventWindow:{value:'active'}};
 const context=vm.createContext({document:{getElementById:id=>state[id]},renderLiveEvents(){}});
 vm.runInContext(src.slice(src.indexOf('const newsEventGroups='),src.indexOf(' function huntFeedFields(')),context);
 const event={start:100,end:150};
 assert.equal(context.newsMatchesWindow(event,99,'upcoming'),true);
 assert.equal(context.newsMatchesWindow(event,100,'upcoming'),false);
 assert.equal(context.newsMatchesWindow(event,100,'active'),true);
 assert.equal(context.newsMatchesWindow(event,149,'active'),true);
 assert.equal(context.newsMatchesWindow(event,150,'active'),false);
 assert.equal(context.newsMatchesWindow(event,99,'all'),true);
 context.setNewsEventWindow('unknown');
 assert.equal(vm.runInContext('newsEventWindow',context),'all');
 context.setNewsEventWindow('active');context.resetNewsEventSearch();
 assert.equal(state.newsEventWindow.value,'all');
 assert.match(src,/tab='News';newsEventGroup='all';newsEventWindow='all';newsEventQuery=rows/);
 assert.match(src,/window=dashboard\?'all':newsEventWindow/);
}
console.log('PASS: News timing boundaries, reset, and unaffected Today/weekend entry');
