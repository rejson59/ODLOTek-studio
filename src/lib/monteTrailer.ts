import type { Episode } from '../types/studio';
export const MONTE_EPISODE_ID = 'ep-krakow-monte-cassino';
export const MONTE_TRAILER_END = 'krakow-19-andrzej';
/** Non-destructive chronological excerpt, with original horizontal staging and pauses. */
export function prepareMonteTrailer(episode: Episode): Episode {
  if (episode.id !== MONTE_EPISODE_ID) throw new Error('Ten zwiastun jest przygotowany tylko dla Monte Casino.');
  const end = episode.scenes.findIndex(scene => scene.id === MONTE_TRAILER_END);
  if (end < 0) throw new Error('Nie znaleziono końca zwiastuna: A co z Andrzejem Cieślikiem?');
  return {...episode, aspectRatio:'16:9', scenes:episode.scenes.slice(0,end+1), includeOutro:false};
}
/** Complete 16:9 image contained inside portrait output, with moving cover-blur behind it. */
export function paintPortraitTrailer(ctx: CanvasRenderingContext2D, source: CanvasImageSource & {width:number;height:number}, ending: boolean) {
  const w=ctx.canvas.width,h=ctx.canvas.height;
  ctx.save();
  ctx.fillStyle='#11141c';ctx.fillRect(0,0,w,h);
  const cover=Math.max(w/source.width,h/source.height)*1.08;
  ctx.filter=`blur(${Math.max(12,w*.025)}px)`;
  ctx.drawImage(source,(w-source.width*cover)/2,(h-source.height*cover)/2,source.width*cover,source.height*cover);
  ctx.filter='none';ctx.fillStyle='rgba(8,12,20,.25)';ctx.fillRect(0,0,w,h);
  const fit=Math.min(w/source.width,h/source.height);
  ctx.drawImage(source,(w-source.width*fit)/2,(h-source.height*fit)/2,source.width*fit,source.height*fit);
  if(ending) {
    ctx.fillStyle='rgba(9,13,22,.94)';ctx.fillRect(0,0,w,h);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#ffdf45';
    ctx.font=`900 ${w*.08}px sans-serif`;ctx.fillText('CO BYŁO DALEJ?',w/2,h*.34,w*.88);
    ctx.fillStyle='#ffffff';ctx.font=`bold ${w*.065}px sans-serif`;
    ctx.fillText('Pełny film na kanale',w/2,h*.47,w*.88);
    ctx.fillStyle='#ffdf45';ctx.font=`900 ${w*.13}px sans-serif`;ctx.fillText('ODLOTek',w/2,h*.56,w*.88);
    ctx.fillStyle='#cbd5e1';ctx.font=`bold ${w*.042}px sans-serif`;
    ctx.fillText('JAK POWSTAŁO',w/2,h*.69,w*.88);ctx.fillText('MONTE CASINO?',w/2,h*.73,w*.88);
  }
  ctx.restore();
}
