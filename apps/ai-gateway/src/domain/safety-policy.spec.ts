import { describe, expect, it } from 'vitest';
import { SAFE_REPLY, SafetyPolicy } from './safety-policy';

describe('SafetyPolicy', () => {
  const policy = new SafetyPolicy();

  it('laisse passer les conseils de prévention', () => {
    const r = policy.screen('Vérifiez la ventilation et la densité. Si la mortalité augmente, appelez un vétérinaire.');
    expect(r).toEqual({ text: 'Vérifiez la ventilation et la densité. Si la mortalité augmente, appelez un vétérinaire.', filtered: false });
  });
  it('laisse passer des chiffres qui ne sont pas des doses', () => {
    expect(policy.screen('Un lot de 500 poulets de 14 jours, à 32 °C, avec 10 % de réserve d\u2019eau.').filtered).toBe(false);
  });
  it.each([
    'Donnez de l\u2019oxytétracycline dans l\u2019eau.',
    'Utilisez de l\u2019OXYTETRACYCLINE.',
    'Mettez 5 mg par kg de poids vif.',
    'Prévoyez 2 ml par litre d\u2019eau pendant 3 jours.',
    'La posologie recommandée est de deux fois par jour.',
    'Un comprimé de 200 mg le matin.',
    'Traitez avec du permanganate de potassium.',
    'Ajoutez 10 gouttes dans l\u2019abreuvoir.',
  ])('remplace une réponse qui donne un médicament ou une dose : %s', (answer) => {
    expect(policy.screen(answer)).toEqual({ text: SAFE_REPLY, filtered: true });
  });
});
