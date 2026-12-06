'use strict';

function normaliser(texte) {
  return texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

function comparerEntrees(a, b) {
  return a.creneau.debut - b.creneau.debut || a.creneau.fin - b.creneau.fin;
}

function reunifier(calendriers) {
  return calendriers.flatMap(calendrier =>
    calendrier.creneaux.map(creneau => ({ calendrier, creneau }))
  ).sort(comparerEntrees);
}

function memeIntervention(a, b) {
  const paireDomInt = new Set([a.calendrier.type, b.calendrier.type]);
  return paireDomInt.has('Dom') && paireDomInt.has('Int') &&
    a.creneau.debut === b.creneau.debut && a.creneau.fin === b.creneau.fin &&
    ['domicile', 'beneficiaire', 'intervenant'].every(cle =>
      normaliser(a.creneau[cle]) === normaliser(b.creneau[cle])
    );
}

function trouverChevauchements(calendriers) {
  const chevauchements = [];
  let actifs = [];
  for (const courant of reunifier(calendriers)) {
    const { debut, fin } = courant.creneau;
    if (fin <= debut) continue;
    actifs = actifs.filter(entree => entree.creneau.fin > debut);
    for (const precedent of actifs) {
      if (precedent.calendrier.origine === courant.calendrier.origine) continue;
      chevauchements.push({
        debut,
        fin: Math.min(precedent.creneau.fin, fin),
        a: precedent,
        b: courant,
        memeIntervention: memeIntervention(precedent, courant)
      });
    }
    actifs.push(courant);
  }
  return chevauchements;
}

module.exports = { normaliser, reunifier, trouverChevauchements };
