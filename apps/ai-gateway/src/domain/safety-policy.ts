/**
 * Garde-fou : l'assistant ne donne ni médicament ni dose. Même si le modèle se laisse convaincre, la réponse est remplacée.
 * Règle pure, sans dépendance : testable seule et modifiable sans toucher au reste.
 */
export const SAFE_REPLY =
  'Je ne peux pas indiquer de médicament ni de dose. Pour un traitement, contactez un vétérinaire ou un agent d\u2019élevage agréé. ' +
  'Je peux en revanche vous aider sur la prévention (hygiène, densité, ventilation, qualité de l\u2019eau, alimentation) et sur les signes à surveiller.';

const MEDICINES = [
  'amoxicilline', 'ampicilline', 'oxytetracycline', 'tetracycline', 'doxycycline', 'enrofloxacine', 'ciprofloxacine', 'colistine', 'tylosine', 'tiamuline',
  'ivermectine', 'levamisole', 'albendazole', 'fenbendazole', 'toltrazuril', 'amprolium', 'sulfaquinoxaline', 'sulfadimidine', 'florfenicol', 'erythromycine',
  'gentamicine', 'penicilline', 'streptomycine', 'permanganate de potassium', 'vert de malachite', 'bleu de methylene', 'metronidazole', 'cotrimoxazole',
];
const DOSE_UNIT = /\b\d+(?:[.,]\d+)?\s*(?:mg|µg|mcg|ui|iu|comprim\w*|gouttes?|gelules?|cc|ml\s*(?:\/|par|pour)\s*(?:l|litre|kg|sujet|poulet|poisson)|g\s*(?:\/|par|pour)\s*(?:l|litre|kg|tonne))\b/;
const DOSE_PHRASE = /\b(?:dose|posologie|dosage)\s*(?:de|:|est|recommand\w*)/;

const normalize = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export interface Screened { text: string; filtered: boolean }

export class SafetyPolicy {
  screen(answer: string): Screened {
    const n = normalize(answer);
    const flagged = MEDICINES.some((m) => n.includes(m)) || DOSE_UNIT.test(n) || DOSE_PHRASE.test(n);
    return flagged ? { text: SAFE_REPLY, filtered: true } : { text: answer.trim(), filtered: false };
  }
}
