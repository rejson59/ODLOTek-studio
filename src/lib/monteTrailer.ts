import type { Episode } from '../types/studio';
export const MONTE_EPISODE_ID = 'ep-krakow-monte-cassino';
export const MONTE_TRAILER_END = 'krakow-19-andrzej';
/** Non-destructive chronological excerpt, with original horizontal staging and pauses. */
export function prepareMonteTrailer(episode: Episode): Episode {
  if (episode.id !== MONTE_EPISODE_ID) throw new Error('Ten zwiastun jest przygotowany tylko dla Monte Casino.');
  const end = episode.scenes.findIndex(scene => scene.id === MONTE_TRAILER_END);
  if (end < 0) throw new Error('Nie znaleziono końca zwiastuna: A co z Andrzejem Cieślikiem?');
  return {...episode, aspectRatio:'16:9', scenes:episode.scenes.slice(0,end+1), includeIntro:false, includeOutro:false};
}
/** Complete 16:9 image contained inside portrait output, with moving cover-blur behind it. */
export function paintPortraitTrailer(ctx: CanvasRenderingContext2D, source: CanvasImageSource & {width:number;height:number}, _ending: boolean) {
  const w=ctx.canvas.width,h=ctx.canvas.height;
  ctx.save();
  ctx.fillStyle='#11141c';ctx.fillRect(0,0,w,h);
  const cover=Math.max(w/source.width,h/source.height)*1.08;
  ctx.filter=`blur(${Math.max(12,w*.025)}px)`;
  ctx.drawImage(source,(w-source.width*cover)/2,(h-source.height*cover)/2,source.width*cover,source.height*cover);
  ctx.filter='none';ctx.fillStyle='rgba(8,12,20,.25)';ctx.fillRect(0,0,w,h);
  const fit=Math.min(w/source.width,h/source.height);
  ctx.drawImage(source,(w-source.width*fit)/2,(h-source.height*fit)/2,source.width*fit,source.height*fit);
  ctx.restore();
}
