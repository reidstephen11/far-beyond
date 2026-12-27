// How bright light meets the edge of the screen's range. Without this, sunlit sand and white paint
// were cut off at full white, which hid their texture and turned warm colours yellow.
import * as T from 'three';

// Everything below KNEE stays exactly as painted. Above it, brightness eases towards white instead.
const KNEE = 0.62;

/** Costs almost nothing: each surface does this as it is drawn, so there is no extra pass. */
export function filmLook(renderer) {
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(
    'vec3 CustomToneMapping( vec3 color ) { return color; }',
    `vec3 CustomToneMapping( vec3 color ) {
      float peak=max(color.r,max(color.g,color.b));
      if(peak<=${KNEE}) return color;
      float room=1.-${KNEE}, over=peak-${KNEE};
      float eased=${KNEE}+room*over/(over+room);
      color*=eased/peak;
      // Very bright light loses a little of its colour, as it does on film.
      return mix(color,vec3(eased),.32*smoothstep(1.,4.,peak));
    }`,
  );
  renderer.toneMapping = T.CustomToneMapping;
}
