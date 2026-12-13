import type {MuseId} from "./museum";
export const MUSE_LENSES: Record<MuseId,{lens:string;invitation:string;exhibit:"dreaming"|"retrospective"|"cabinet"|"observatory";cell:number}> = {
 novy:{lens:"Invention",invitation:"Find the connection nobody has drawn yet.",exhibit:"observatory",cell:0},
 aurelia:{lens:"Beauty",invitation:"Let color make the ordinary extraordinary.",exhibit:"dreaming",cell:1},
 lyra:{lens:"Rhythm",invitation:"Find a beginning, a pause, and a beautiful ending.",exhibit:"dreaming",cell:2},
 cleo:{lens:"Memory",invitation:"Look back at the work that brought you here.",exhibit:"retrospective",cell:3},
 callista:{lens:"Intention",invitation:"Choose the thing worth your attention.",exhibit:"retrospective",cell:4},
 melina:{lens:"Care",invitation:"Notice what needs protecting, including your energy.",exhibit:"cabinet",cell:5},
 seraphine:{lens:"Meaning",invitation:"Ask what the image says before a word is spoken.",exhibit:"cabinet",cell:6},
 tessa:{lens:"Balance",invitation:"Give the composition room to breathe.",exhibit:"observatory",cell:7},
 thalia:{lens:"Possibility",invitation:"Break one rule and see what grows in its place.",exhibit:"dreaming",cell:8},
};
export const EXHIBITS = [
 {id:"dreaming",title:"Dreaming Gallery",description:"Paintings that do not yet exist"},
 {id:"retrospective",title:"Artist Retrospective",description:"Your own work, rediscovered"},
 {id:"cabinet",title:"Cabinet of Curiosities",description:"Collect what inspires you"},
 {id:"observatory",title:"Observatory",description:"An experiment in color and form"},
] as const;
export const PALETTES = [
 {name:"Midnight orchard",colors:["#192840","#53547C","#9391B3","#C5A768","#F2EADB"]},
 {name:"Garden after rain",colors:["#203829","#52755B","#BCC58E","#D6AC89","#F9E8CA"]},
 {name:"Silent tide",colors:["#142B40","#426C83","#8DB6BC","#D6D8CE","#ECE8D2"]},
 {name:"Ember",colors:["#4B222A","#9A4333","#CF8853","#E5BC70","#F4E5C8"]},
 {name:"Celestial thread",colors:["#27223D","#58496F","#9882A2","#D9BCC7","#F1E1D3"]},
 {name:"Wild mirror",colors:["#234B49","#568E76","#B5BA71","#D58F70","#F8E2CA"]},
] as const;
export const DREAMS=[
 ["The Garden of Sleeping Suns","A celestial orchard where brilliant fruit hangs beneath a moonlit sky.","Use an ascending diagonal of gold to guide the eye through deep violet branches.",0],
 ["The Weight of Heaven","A lone figure carrying the weight of a luminous constellation.","Keep the figure small against an immense, balanced celestial arc.",4],
 ["The Last Autumn","A valley caught between the final autumn leaf and the first snowfall.","Treat the waterfall as a vertical bridge between warm and cool colors.",3],
 ["The River That Remembers","A river reflects the landscape as it was a century before.","Paint the reflection with a different season and let the bank dissolve.",2],
 ["The Fox and the Northern Light","A fox follows a ribbon of aurora through a sleeping forest.","Place one bright accent low in the composition; let the sky breathe.",0],
 ["The Lantern Keeper","A solitary gardener tends a flame that becomes a forest of stars.","Build the image around a small focal light and broad dark shapes.",3],
 ["Islands of Silence","Floating islands rest on an impossibly still sea.","Create an asymmetric horizon with calm, stacked color fields.",2],
 ["A Chorus of Petals","Flowers become notes rising from an unseen instrument.","Use rhythmic repetition with one interruption in the pattern.",5],
 ["The Orchard Beneath the Sea","A submerged orchard blooms beneath a translucent surface.","Paint upward light against the weighted blues below.",2],
 ["The Door of Winter","A stone arch stands open onto an entirely different season.","Make the threshold the brightest shape without outlining everything.",1],
 ["The Moon's Apprentice","A young adult figure studies a moon reflected in a small bowl.","Use restrained color and negative space around the hands.",4],
 ["The Unfinished Constellation","A star map becomes a living garden at its unfinished edge.","Contrast geometric order with loose organic forms.",0],
 ["The Glass Heron","A heron rises from a lake that reflects no sky.","Use a single crisp silhouette amid atmospheric soft edges.",2],
 ["The Fire That Grows","Flames transform into branches and golden leaves.","Build the composition as a slow vertical spiral, not a symmetrical flame.",3],
 ["A Kingdom in a Teacup","An entire mountain range appears in the steam of a cup.","Use an intimate still life as the foundation for an expansive landscape.",5],
 ["The Quiet Between Stars","A small planet drifts in a vast field of blue and amber.","Let nearly empty space carry the emotional weight.",4],
 ["The Gate of Ferns","A garden path disappears into a doorway of living fern leaves.","Use opposing curves and dappled light, guided by one vibrant accent.",1],
 ["The Painted Tide","An ocean carries torn ribbons of color onto a white shore.","Treat the water as a flowing color field rather than a detailed wave study.",5],
] as const;
export function dreamSelection(day:number,offset=0){const first=((day*3+offset*3)%DREAMS.length+DREAMS.length)%DREAMS.length;return [0,1,2].map(i=>DREAMS[(first+i)%DREAMS.length]);}
