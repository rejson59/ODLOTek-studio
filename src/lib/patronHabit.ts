/** Bespoke costume for the unpublished Monte patron. All geometry is rig-local. */
export function drawPatronHabit(ctx: CanvasRenderingContext2D, W: number, H: number, outline: string, flipX: boolean, layer: 'robe' | 'hood') {
  ctx.save();
  ctx.strokeStyle = outline; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const ink = Math.max(3, W * .022);
  ctx.lineWidth = ink;
  if (layer === 'hood') {
    // A peaked, lined hood with actual fabric volume, not a white halo.
    ctx.fillStyle = '#705039';
    ctx.beginPath();
    ctx.moveTo(-W*.49,-H*.45); ctx.bezierCurveTo(-W*.64,-H*.72,-W*.48,-H*.98,-W*.12,-H*1.035);
    ctx.quadraticCurveTo(0,-H*1.09,W*.12,-H*1.035);
    ctx.bezierCurveTo(W*.48,-H*.98,W*.64,-H*.72,W*.49,-H*.45);
    ctx.lineTo(W*.34,-H*.42); ctx.quadraticCurveTo(W*.52,-H*.72,W*.30,-H*.91);
    ctx.quadraticCurveTo(0,-H*1.02,-W*.30,-H*.91);
    ctx.quadraticCurveTo(-W*.52,-H*.72,-W*.34,-H*.42); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle='#ba9565'; ctx.lineWidth=ink*.65;
    ctx.beginPath(); ctx.moveTo(-W*.43,-H*.47); ctx.bezierCurveTo(-W*.58,-H*.77,-W*.36,-H*.98,0,-H*1.025); ctx.bezierCurveTo(W*.36,-H*.98,W*.58,-H*.77,W*.43,-H*.47); ctx.stroke();
    ctx.restore(); return;
  }
  // Cream ankle-length tunic, shaded pleats and a brown monastic scapular.
  ctx.fillStyle='#e9dfc5'; ctx.fillRect(-W*.65,-H*.48,W*1.3,H*.55);
  ctx.fillStyle='#c5b698';
  for (const side of [-1,1]) {
    ctx.beginPath(); ctx.moveTo(side*W*.28,-H*.35); ctx.lineTo(side*W*.46,H*.02); ctx.lineTo(side*W*.34,-H*.01); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle='#65432e'; ctx.beginPath();
  ctx.moveTo(-W*.25,-H*.48);ctx.lineTo(W*.25,-H*.48);ctx.lineTo(W*.29,-H*.055);ctx.quadraticCurveTo(0,-H*.025,-W*.29,-H*.055);ctx.closePath();ctx.fill();ctx.stroke();
  // Shoulder cowl falls in two folds, leaving an open V below the beard.
  ctx.fillStyle='#806044';ctx.beginPath();ctx.moveTo(-W*.43,-H*.50);ctx.lineTo(-W*.13,-H*.48);ctx.lineTo(0,-H*.405);ctx.lineTo(W*.13,-H*.48);ctx.lineTo(W*.43,-H*.50);ctx.lineTo(W*.52,-H*.385);ctx.quadraticCurveTo(W*.23,-H*.34,0,-H*.405);ctx.quadraticCurveTo(-W*.23,-H*.34,-W*.52,-H*.385);ctx.closePath();ctx.fill();ctx.stroke();
  // Sewn basketball jersey number: the patron kept his old kit under the vow.
  ctx.save();ctx.translate(0,-H*.285);if(flipX)ctx.scale(-1,1);
  ctx.font=`900 ${W*.20}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#38251d';ctx.lineWidth=ink;ctx.strokeText('23',0,0);ctx.fillStyle='#e5ba54';ctx.fillText('23',0,0);ctx.restore();
  // The owner's new reference adds a real gold chain, attached at both shoulders.
  ctx.save();ctx.strokeStyle='#6c4a19';ctx.lineWidth=ink*1.6;
  ctx.beginPath();ctx.moveTo(-W*.22,-H*.405);ctx.quadraticCurveTo(0,-H*.26,W*.22,-H*.405);ctx.stroke();
  ctx.strokeStyle='#d4ad42';ctx.lineWidth=ink*.8;ctx.stroke();
  for(const side of [-1,1]){ctx.fillStyle='#edca62';ctx.beginPath();ctx.ellipse(side*W*.115,-H*.348,W*.022,H*.012,side*.7,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#856023';ctx.lineWidth=ink*.35;ctx.stroke();}
  ctx.fillStyle='#d7af43';ctx.beginPath();ctx.ellipse(0,-H*.324,W*.032,H*.015,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
  // Rope belt, tied knot, two unequal ends. The last bead is a tiny basketball.
  ctx.strokeStyle='#34271f';ctx.lineWidth=ink*2.1;
  ctx.beginPath();ctx.moveTo(-W*.48,-H*.19);ctx.quadraticCurveTo(0,-H*.155,W*.48,-H*.19);ctx.stroke();
  ctx.strokeStyle='#c9a876';ctx.lineWidth=ink*1.05;ctx.stroke();
  ctx.beginPath();ctx.moveTo(W*.20,-H*.176);ctx.quadraticCurveTo(W*.13,-H*.11,W*.18,-H*.065);ctx.moveTo(W*.20,-H*.176);ctx.quadraticCurveTo(W*.30,-H*.13,W*.28,-H*.09);ctx.stroke();
  ctx.fillStyle='#b9945c';ctx.beginPath();ctx.ellipse(W*.20,-H*.17,W*.035,H*.019,-.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#4e3926';ctx.lineWidth=ink*.65;ctx.stroke();
  const bx=W*.28,by=-H*.075,r=W*.043;
  ctx.fillStyle='#d68232';ctx.beginPath();ctx.arc(bx,by,r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.beginPath();ctx.moveTo(bx-r,by);ctx.lineTo(bx+r,by);ctx.moveTo(bx,by-r);ctx.quadraticCurveTo(bx+r*.5,by,bx,by+r);ctx.stroke();
  // Worn stitched hem and a conspicuous gold repair patch.
  ctx.strokeStyle='#ab9167';ctx.lineWidth=ink*.6;ctx.setLineDash([W*.025,W*.025]);ctx.beginPath();ctx.moveTo(-W*.44,-H*.025);ctx.lineTo(W*.44,-H*.025);ctx.stroke();ctx.setLineDash([]);
  ctx.save();ctx.translate(-W*.36,-H*.105);ctx.rotate(-.18);ctx.fillStyle='#c09b57';ctx.fillRect(-W*.055,-H*.026,W*.11,H*.052);ctx.strokeStyle='#6b4b30';ctx.strokeRect(-W*.055,-H*.026,W*.11,H*.052);ctx.beginPath();ctx.moveTo(-W*.03,-H*.016);ctx.lineTo(W*.03,H*.016);ctx.moveTo(W*.03,-H*.016);ctx.lineTo(-W*.03,H*.016);ctx.stroke();ctx.restore();
  ctx.restore();
}
