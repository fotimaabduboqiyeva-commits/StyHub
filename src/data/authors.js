// Demo creator personas. Avatars are generated locally from initials + gradient.
export const AUTHORS = [
  { id: 'amara', name: 'Amara Voss', handle: 'amaravoss', bio: 'Stylist collecting outfits that feel like a good mood.', colors: ['#8a5a44', '#4a2f27'] },
  { id: 'theo', name: 'Theo Lindqvist', handle: 'theolind', bio: 'Interiors, daylight and furniture that ages well.', colors: ['#6f7a63', '#3c4535'] },
  { id: 'mira', name: 'Mira Solene', handle: 'mirasolene', bio: 'Skincare notes and soft makeup looks.', colors: ['#a3586a', '#5c2f3d'] },
  { id: 'jun', name: 'Jun Takeda', handle: 'juntakeda', bio: 'Painter and part-time potter. Colour first.', colors: ['#4f5d8c', '#2a3153'] },
  { id: 'noor', name: 'Noor Haddad', handle: 'noorgoes', bio: 'Slow travel, early mornings, long walks.', colors: ['#2f7280', '#163f49'] },
  { id: 'clara', name: 'Clara Benedetti', handle: 'clarabakes', bio: 'Home baker. Believes dessert is a design discipline.', colors: ['#b0663b', '#66361c'] },
  { id: 'kai', name: 'Kai Moreno', handle: 'kaimoreno', bio: 'Desk setups, tidy cables and curious machines.', colors: ['#566170', '#2b313a'] },
  { id: 'elias', name: 'Elias Brandt', handle: 'eliasframes', bio: 'Photographer chasing fog, film and patient light.', colors: ['#6b5b4b', '#332a22'] },
  { id: 'sofia', name: 'Sofia Marin', handle: 'sofiamarin', bio: 'Everyday rituals: flowers, books and friends.', colors: ['#8c6a8f', '#4b364e'] },
  { id: 'priya', name: 'Priya Raman', handle: 'priyaraman', bio: 'Small objects with big personality.', colors: ['#96702a', '#573f12'] },
]

const AUTHOR_MAP = new Map(AUTHORS.map((a) => [a.id, a]))
export const authorById = (id) => AUTHOR_MAP.get(id) || null
