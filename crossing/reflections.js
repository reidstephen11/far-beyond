import { cabinLight } from './fj40Light.js';
import { VehicleMaterial as M } from '../src/render/vehicleGeometry.ts';

/** How strongly each vehicle's paint, brightwork and glass reflect the scene around it. */
export function reflections(model, id, reflection) {
  if (id === 'shortie') {
    model.useReflections(reflection);
    cabinLight(model);
  }
  const canopyUte = id === 'triton' || id === 'rodeo' || id === 'ranger';
  const wagon =
    id === 'sooty80' ||
    id === 'gq' ||
    id === 'rangie' ||
    id === 'bronco' ||
    id === 'bigbronco' ||
    id === 'f150' ||
    id === 'prado' ||
    id === 'xlt';
  if (canopyUte || wagon || id === 'jeep' || id === 'willys') {
    Object.assign(model.bodyMaterial, { envMap: reflection, envMapIntensity: 0.32 });
    Object.assign(model.body.material[M.Metal], { envMap: reflection, envMapIntensity: 0.7 });
    Object.assign(model.body.material[M.Mirror], { envMap: reflection, envMapIntensity: 0.8 });
    Object.assign(model.body.material[M.Glass], { envMap: reflection, envMapIntensity: 0.65 });
  }
  if (id === 'perentie') {
    // Flat enamel only picks up a faint sheen. The glass and mirrors reflect like the others.
    Object.assign(model.bodyMaterial, { envMap: reflection, envMapIntensity: 0.18 });
    Object.assign(model.body.material[M.Metal], { envMap: reflection, envMapIntensity: 0.6 });
    Object.assign(model.body.material[M.Mirror], { envMap: reflection, envMapIntensity: 0.8 });
    Object.assign(model.body.material[M.Glass], { envMap: reflection, envMapIntensity: 0.75 });
  }
  if (
    id === 'sooty80' ||
    id === 'rangie' ||
    id === 'bronco' ||
    id === 'bigbronco' ||
    id === 'f150' ||
    id === 'prado' ||
    id === 'xlt'
  ) {
    Object.assign(model.bodyMaterial, { envMapIntensity: 0.52 });
    Object.assign(model.body.material[M.Glass], { opacity: 0.79, envMapIntensity: 1.1, metalness: 0.28 });
  }
  if (id === 'gq' || id === 'jeep') {
    Object.assign(model.bodyMaterial, { envMapIntensity: 0.76 });
    Object.assign(model.body.material[M.Glass], { opacity: 0.8, envMapIntensity: 1.45, metalness: 0.38 });
  }
  // Real chrome on the grille, mirrors, sports bar and bumper.
  if (id === 'xlt')
    Object.assign(model.body.material[M.Metal], { envMapIntensity: 1.25, roughness: 0.13, metalness: 0.96 });
  // Satin paint only picks up a soft sheen.
  if (id === 'sooty80') model.bodyMaterial.envMapIntensity = 0.36;
  // Dark privacy glass all round.
  if (id === 'prado') model.body.material[M.Glass].opacity = 0.9;
  if (id === 'rodeo' || id === 'ranger') model.body.material[M.Glass].opacity = 0.8;
}
