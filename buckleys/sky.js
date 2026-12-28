import * as T from 'three';
export { haze } from '../flinders/sky.js';

/** Towards the sun: mid-afternoon, over the left shoulder, so every step and rut on the face casts a shadow. */
export const sunward = new T.Vector3(-0.88, 0.6, 0.14).normalize();
