'use strict';

const { trouverChevauchements } = require('../src/conflits');

function calendrier(origine, type, ...creneaux) {
  return { origine, type, creneaux: creneaux.map(([debut, fin, champs]) => ({ debut, fin, ...champs })) };
}

describe('Chevauchements entre fichiers', () => {
  it('calcule l’intersection et écarte les créneaux contigus ou instantanés', () => {
    const a = calendrier('a', 'ICS', [8, 10], [11, 12]);
    const b = calendrier('b', 'ICS', [9, 11], [10, 10]);
    const resultat = trouverChevauchements([a, b]);
    expect(resultat.length).toBe(1);
    expect(resultat[0]).toEqual(jasmine.objectContaining({ debut: 9, fin: 10, memeIntervention: false }));
  });

  it('détecte toutes les paires venant de fichiers distincts', () => {
    const a = calendrier('a', 'ICS', [0, 10], [1, 6]);
    const b = calendrier('b', 'ICS', [2, 4]);
    const c = calendrier('c', 'ICS', [3, 5]);
    expect(trouverChevauchements([a, b, c]).length).toBe(5);
  });

  it('signale la même intervention dans les vues domicile et intervenant', () => {
    const champs = { beneficiaire: 'Mme Martin', intervenant: 'L. Faure', domicile: '12, rue des Lilas' };
    const a = calendrier('a', 'Dom', [8, 9, champs]);
    const b = calendrier('b', 'Int', [8, 9, { ...champs, beneficiaire: 'MME  MARTIN' }]);
    expect(trouverChevauchements([a, b])[0].memeIntervention).toBeTrue();
  });
});
