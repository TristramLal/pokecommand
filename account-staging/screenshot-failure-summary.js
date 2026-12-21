// Batch positions match the accepted screenshots used by the review cards.
function bulkScreenshotFailureSummary(failed,results){
 const limit=8;
 const positions=failed.slice(0,limit).join(', ');
 const remainder=failed.length>limit?' (+'+(failed.length-limit)+' more)':'';
 const label='No result for screenshot'+(failed.length===1?' ':'s ')+positions+remainder+'. ';
 const next=results===0?'Try clearer screenshots.':'Review '+results+(results===1?' result.':' results.');
 return label+next+' No Pokémon were imported.';
}
