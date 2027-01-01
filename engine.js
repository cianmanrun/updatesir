'use strict';
// The workbook runs only in this tab. Nothing here is an on-chain observation.
const HZ = (() => {
  const strategies = [
    ['patient zero','Where does a branch begin?','Each experiment starts at one root. A root has no parent and is counted once.','Set one initial host and a finite number of rounds. Keep independent campaigns separate.','Root count',1,100],
    ['shared interests','Which wallets keep finding the same tokens?','Look for repeat overlap across different tokens, not a single crowded launch.','Compare the number of shared mints with the number of distinct mints in either history. Ignore dust receipts.','Shared mints',3,45],
    ['early discovery','Who finds new launches early?','Check how often a wallet acts before a token has many distinct buyers.','Compare first purchase times across launches. Exclude creator allocations and coordinated bursts.','Early entries',4,32],
    ['long holds','Who stays after the first hour?','Distinguish a voluntary position from an unsolicited token left untouched.','Measure the fraction of independently acquired positions still held after a fixed window.','Retained positions',2,60],
    ['return visits','Who comes back after leaving?','Look for separate decisions on separate days. Splitting one order should not improve a score.','Count distinct active days per token. Collapse activity from the same session.','Active days',3,28],
    ['new territory','Which branch reaches a different group?','Prefer candidates outside the neighborhoods that already received a distribution.','Reduce the weight of overlapping address sets. Check whether new branches reach previously unseen participants.','New neighborhoods',5,24],
    ['direct invites','What happened after an invitation?','Keep accepted invitations separate from AI suggestions. A shared interest alone cannot prove a referral.','Require a unique invitation and explicit acceptance. Assign at most one direct parent per host.','Accepted invites',2,75],
    ['retention','Do hosts stay active in later rounds?','Trace the children of a branch past their first action. Count returning participants separately.','Use complete observation windows. Compare later participation with the original cohort size.','Returning hosts',3,55]
  ];
  function series(fan, rate, rounds) {
    const R=fan*rate/100;
    let size=1, total=0;
    return Array.from({length:rounds+1},(_,g)=>{
      const contacts=size*fan;
      total+=size;
      const row={g,size,total,contacts,next:size*R};
      size*=R;
      return row;
    });
  }
  // A reproducible branching illustration for the browser. IDs are local labels.
  function tree(fan, rate, rounds, seed=27) {
    const nodes=[{id:0,g:0,parent:null,children:[]}];
    let state=seed;
    for(let i=0;i<nodes.length;i++){
      const node=nodes[i];
      if(node.g>=rounds) continue;
      for(let j=0;j<fan;j++){
        state=(Math.imul(state,1664525)+1013904223)>>>0;
        if(state/4294967296>=rate/100)continue;
        if(nodes.length>=1500)return nodes;
        node.children.push(nodes.length);
        nodes.push({id:nodes.length,g:node.g+1,parent:i,children:[]});
      }
    }
    return nodes;
  }
  function lineage(nodes,id){
    const path=[];
    for(let n=nodes[id];n;n=nodes[n.parent])path.unshift(n.id);
    return path;
  }
  function budget(sol,cost,share){
    if(!Number.isFinite(sol)||!Number.isFinite(cost)||!Number.isFinite(share)||sol<0||cost<=0||share<0||share>100)return null;
    const available=sol*share/100;
    return {available,other:sol-available,count:Math.floor(available/cost+1e-10)};
  }
  return {strategies,series,tree,lineage,budget};
})();
if(typeof module!=='undefined')module.exports=HZ;
