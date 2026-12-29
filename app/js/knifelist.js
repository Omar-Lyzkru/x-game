// Which knives there are, in which finishes, and what they cost. Only words and numbers, so the world worker can read it too.
/* every knife: its name, what the plain one costs, and the finishes a shop can have. The plain one is called by its type, the others type_finish */
export const KNIFE = {
  switchblade: ['Switchblade', 40, 'night damascus crimson gold'],
  classic: ['Classic', 60, 'rust night tiger web'], bayonet: ['Bayonet', 140, 'nebula tiger marble damascus'], flip: ['Flip', 90, 'marble web fade'], gut: ['Gut', 70, 'web camo aurora'], huntsman: ['Huntsman', 120, 'tiger night quench'], falchion: ['Falchion', 110, 'quench nebula crimson'], bowie: ['Bowie', 130, 'damascus rust quench'], daggers: ['Push Daggers', 100, 'fade night gold'], talon: ['Talon', 220, 'nebula marble tiger web'], stiletto: ['Stiletto', 130, 'web fade gold'], ursus: ['Ursus', 90, 'aurora camo damascus'], navaja: ['Navaja', 50, 'damascus crimson gold'], skeleton: ['Skeleton', 180, 'fade nebula quench web'], paracord: ['Paracord', 80, 'camo night aurora'], survival: ['Survival', 85, 'night camo rust'], nomad: ['Nomad', 120, 'aurora quench blossom'], kukri: ['Kukri', 150, 'quench damascus toxic'],
  commando: ['Commando', 110, 'night void'], trench: ['Trench', 100, 'rust crimson'], kunai: ['Kunai', 60, 'night tiger blossom'], machete: ['Machete', 75, 'rust camo toxic'], tanto: ['Tanto', 160, 'blossom damascus void']
};
export const LOOKS = { rust: ['Rust', 0], camo: ['Camo', 60], night: ['Night', 90], crimson: ['Crimson', 300], toxic: ['Toxic', 320], damascus: ['Damascus', 380], web: ['Red Web', 520], quench: ['Heat Blue', 560], blossom: ['Blossom', 600], tiger: ['Tiger', 640], void: ['Void', 700], aurora: ['Aurora', 760], marble: ['Marble', 820], fade: ['Fade', 860], nebula: ['Nebula', 940], gold: ['Gold', 1080] };
/* more finishes for the first two knives, whose plain ones you already own */
export const MORE = { karambit: ['Karambit', 260, 'tiger nebula web marble', 1], butterfly: ['Butterfly', 260, 'fade marble web damascus', 1] };
const ids = Object.entries({ ...KNIFE, ...MORE }).flatMap(([k, [, , fs, own]]) => [...own ? [] : [k], ...fs.split(' ').map(f => k + '_' + f)]);
export const SALE = ids.map((_, i) => ids[i * 37 % ids.length]), PLAIN = Object.keys(KNIFE); // mixed up, so that neighbours differ
