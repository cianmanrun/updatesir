'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const hz=require('./engine.js');
test('replay, lineage and round boundaries',()=>{
 const nodes=hz.tree(3,55,8,27);
 assert.deepEqual(nodes,hz.tree(3,55,8,27));
 assert.notDeepEqual(nodes,hz.tree(3,55,8,28));
 for(const n of nodes){
  assert.equal(nodes[n.id],n);
  assert.ok(n.g<=8);
  assert.equal(hz.lineage(nodes,n.id).length,n.g+1);
  if(n.id)assert.ok(nodes[n.parent].children.includes(n.id));
 }
});
test('extinction, perfect branching and safety cap',()=>{
 assert.equal(hz.tree(3,0,8).length,1);
 assert.equal(hz.tree(2,100,8).length,511);
 assert.equal(hz.tree(5,100,8).length,1500);
});
test('expectations and cost calculator',()=>{
 assert.equal(hz.series(3,55,8)[1].size,1.65);
 assert.equal(hz.series(2,50,8)[8].total,9);
 assert.equal(hz.budget(1,.001,80).count,800);
 assert.equal(hz.budget(1,0,80),null);
 assert.equal(hz.budget(-2,.001,100),null);
});
test('document anchors and local assets',()=>{
 const markup=fs.readFileSync('index.html','utf8');
 const js=fs.readFileSync('app.js','utf8');
 const docs=vm.runInNewContext(fs.readFileSync('guide.js','utf8')+'\nguide');
 for(const [,file] of markup.matchAll(/(?:src|href)="([^"?]+)/g))if(!file.startsWith('#'))assert.ok(fs.existsSync(file),file);
 for(const [,group,slug] of js.matchAll(/link\('(docs|terms|privacy)\/([\w-]+)'/g))assert.ok(docs[group].some(x=>x[0]===slug),slug);
 assert.equal(hz.strategies.length,8);
 assert.ok(markup.includes('X: <b>TBA')&&markup.includes('CA: <b>TBA'));
});
