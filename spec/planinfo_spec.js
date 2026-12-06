'use strict';

const { lirePlanInfo, daterPlanInfo } = require('../src/planinfo');

function planning(cellules = {}) {
  const jours = 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche';
  const lignes = Array.from({ length: 48 }, (_, index) =>
    (cellules[index] ?? 'vide') + ';vide;vide;vide;vide;vide;vide;'
  );
  return ['### Mme Martin -- 12, rue des Lilas, 99117 Tiloint', jours, ...lignes].join('\r\n');
}

describe('PlanInfo : syntaxe et conversion', () => {
  it('lit une plage et fusionne deux demi-heures adjacentes', () => {
    const texte = planning({ 16: 'Repas(Sodoxa)', 17: 'Repas (Sodoxa)', 19: 'Repas (Sodoxa)' });
    const modele = lirePlanInfo(texte, 'S1_2_Dom_Martin.pla');
    expect(modele.blocs.length).toBe(2);
    expect(modele.blocs[0]).toEqual({ nom: 'Repas', detail: 'Sodoxa', jour: 0, debut: 16, fin: 18 });
    expect(daterPlanInfo(modele, 2026).map(creneau => new Date(creneau.debut).toISOString())).toEqual([
      '2025-12-29T07:00:00.000Z', '2025-12-29T08:30:00.000Z',
      '2026-01-05T07:00:00.000Z', '2026-01-05T08:30:00.000Z'
    ]);
  });

  it('lit CRLF, LF, BOM et un repère de fin de ligne connu', () => {
    const lignes = planning().split('\r\n');
    lignes[17] += '8h';
    const modele = lirePlanInfo('\uFEFF' + lignes.join('\n') + '\n', 'S20_Int_Faure.pla');
    expect(modele.avertissements).toEqual(['Ligne 18 : repère horaire « 8h » ignoré.']);
    expect(modele.blocs).toEqual([]);
  });

  it('refuse un repère placé sur une ligne incohérente', () => {
    const lignes = planning().split('\r\n');
    lignes[17] += '7h';
    expect(() => lirePlanInfo(lignes.join('\r\n'), 'S20_Int_Faure.pla')).toThrowError(/Ligne 18/);
  });

  it('signale un en-tête, une cellule ou un nombre de lignes invalide', () => {
    expect(() => lirePlanInfo(planning().replace('###', '#'), 'S20_Dom_Martin.pla')).toThrowError(/Ligne 1/);
    expect(() => lirePlanInfo(planning({ 16: 'Repas' }), 'S20_Dom_Martin.pla')).toThrowError(/Ligne 19, colonne 1/);
    expect(() => lirePlanInfo(planning().split('\r\n').slice(0, -1).join('\r\n'), 'S20_Dom_Martin.pla')).toThrowError(/48 lignes/);
  });

  it('refuse les semaines inversées, une année manquante et une semaine 53 inexistante', () => {
    expect(() => lirePlanInfo(planning(), 'S20_19_Dom_Martin.pla')).toThrowError(/croissante/);
    const modele = lirePlanInfo(planning(), 'S53_Dom_Martin.pla');
    expect(() => daterPlanInfo(modele)).toThrowError(/--annee/);
    expect(() => daterPlanInfo(modele, 2025)).toThrowError(/n’existe pas/);
    expect(daterPlanInfo(modele, 2026)).toEqual([]);
  });

  it('date la dernière demi-heure du jour et retrouve le bénéficiaire côté intervenant', () => {
    const texte = planning({ 47: 'Mme Martin (12, rue des Lilas, 99117 Tiloint)' })
      .replace('Mme Martin -- 12, rue des Lilas, 99117 Tiloint', 'L. Faure -- Auxiliaire');
    const [creneau] = daterPlanInfo(lirePlanInfo(texte, 'S20_Int_Faure.pla'), 2026);
    expect(creneau.fin - creneau.debut).toBe(30 * 60 * 1000);
    expect(creneau).toEqual(jasmine.objectContaining({
      beneficiaire: 'Mme Martin', intervenant: 'L. Faure', domicile: '12, rue des Lilas, 99117 Tiloint'
    }));
  });
});
