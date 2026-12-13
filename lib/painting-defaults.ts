// Store only non-financial studio preferences from a successfully created painting.
export type PaintingDefaults = {dimensions:string;medium:string;framing:string};
export const PAINTING_DEFAULTS_KEY="wizard-os-painting-defaults";
export function paintingDefaults(value:unknown):PaintingDefaults{
 const data=value && typeof value==="object" ? value as Record<string,unknown> : {};
 const field=(name:string)=>typeof data[name]==="string"?String(data[name]).slice(0,200):"";
 return {dimensions:field("dimensions"),medium:field("medium"),framing:field("framing")};
}
