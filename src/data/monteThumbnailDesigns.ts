import { DEFAULT_THUMBNAIL } from './presets';
import type { ThumbnailConfig } from '../types/studio';
/** Same lettering, framing and branding renderer as the saved Sushi thumbnail. */
export const MONTE_FILM_THUMB: ThumbnailConfig = {
  ...DEFAULT_THUMBNAIL,
  bgColor:'#5330a2', bgColor2:'#e96129',
  titleLine1:'JAK POWSTAŁO',titleLine2:'MONTE',titleLine3:'CASINO?',
  badgeText:'W JEDNĄ NOC!',titleSize:106,
  mainCharId:'krakow-lebron-habit',mainEmotion:'chad',mainArmPose:'point',mainX:.82,mainY:1.08,mainScale:1.48,mainFlipX:false,
  secondCharId:'krakow-andrzej',secondEmotion:'shock',secondX:.48,secondY:1.09,secondScale:1.02,secondFlipX:true,
  propId:'none',propX:.58,propY:.72,propScale:.78,propRotation:-12,
  sticker:'none',
};
export const MONTE_TRAILER_THUMB: ThumbnailConfig = {
  ...MONTE_FILM_THUMB,
  bgColor:'#234b91',bgColor2:'#b32940',
  titleLine1:'CO ON',titleLine2:'ZROBIŁ',titleLine3:'W KRAKOWIE?!',badgeText:'ZWIASTUN',
  mainCharId:'krakow-lebron',mainEmotion:'chad',mainArmPose:'point',mainScale:1.42,mainY:1.1,
  secondX:.47,secondY:1.09,secondScale:1.02,
  propScale:.68,propX:.58,propY:.74,
};
export const MONTE_TRAILER_VERTICAL_THUMB: ThumbnailConfig = {
  ...MONTE_TRAILER_THUMB,aspectRatio:'9:16',
  vLayout:{titleAlign:'center',titleSize:110,mainX:.68,mainY:.92,mainScale:1.42,secondX:.22,secondY:.91,secondScale:.91,propX:.40,propY:.70,propScale:.82},
};
