const adjectives = [
  'Anonymous', 'Silent', 'Hidden', 'Shadow', 'Ghost', 'Phantom', 
  'Secret', 'Covert', 'Stealth', 'Mystic', 'Veiled', 'Masked',
  'Clever', 'Quick', 'Silver', 'Golden', 'Dark', 'Light'
];

const nouns = [
  'Fox', 'Wolf', 'Hawk', 'Owl', 'Tiger', 'Lion', 'Bear', 
  'Eagle', 'Falcon', 'Panther', 'Leopard', 'Raven', 'Crow',
  'Dragon', 'Phoenix', 'Griffin', 'Sphinx', 'Ninja'
];

export function generateAnonymousName() {
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  return `${adj} ${noun}`;
}
