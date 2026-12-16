import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const result=await build({entryPoints:['src/lib/monteCassino.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {krakowBelfryPose}=await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
test('hejnalista shares the gallery centre, upper surface and rotation throughout collapse',()=>{
 for(const [w,h] of [[960,540],[405,720],[1920,1080]])for(const t of [0,.1,.26,.35,.5,.65,.76,1]){
  const p=krakowBelfryPose(w,h,t),s=Math.sin(p.rotation),c=Math.cos(p.rotation);
  const dx=p.x-p.pivotX,dy=p.y-p.pivotY;
  assert(Math.abs(c*dx+s*dy)<1e-8,'feet centred on gallery in its local coordinates');
  assert(Math.abs(-s*dx+c*dy-p.drop+h*.3+Math.min(w,h)*.02)<1e-8,'feet on upper surface');
  if(t<=.26){assert.equal(p.rotation,0);assert.equal(p.x,w*(h>w?.78:.9));}
 }
});


test('broken tower clears the side of the frame instead of sinking through the paving',()=>{
 for(const [w,h] of [[960,540],[405,720],[1920,1080]]){
  for(let i=0;i<=100;i++){
   const p=krakowBelfryPose(w,h,i/100),c=Math.cos(p.rotation),s=Math.sin(p.rotation);
   for(const lx of [-w*.075*.72,w*.075*.72])for(const ly of [-h*.3-Math.min(w,h)*.02,0]){
    const x=p.pivotX+c*lx-s*(ly+p.drop),y=p.pivotY+s*lx+c*(ly+p.drop);
    if(x>=0&&x<=w)assert(y<h*.82,'visible tower must stay above paving');
   }
  }
  const end=krakowBelfryPose(w,h,.76);
  assert(end.x>w+Math.min(w,h)*.12,'actor completely outside right edge by end of fall');
  assert.equal(end.baseX,w*(h>w?.78:.9),'intact stump stays in place');
 }
});
