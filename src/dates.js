'use strict';

const { DateTime, IANAZone } = require('luxon');

const FUSEAU_PAR_DEFAUT = 'Europe/Paris';

function verifierFuseau(fuseau) {
  if (fuseau !== 'UTC' && !IANAZone.isValidZone(fuseau)) {
    throw new Error('Fuseau horaire inconnu : ' + fuseau + '. Exemple : Europe/Paris.');
  }
  return fuseau;
}

function validerAnnee(annee) {
  if (!/^[1-9]\d{3}$/.test(String(annee))) {
    throw new Error('Pour dater un fichier .pla, indiquez une année ISO avec --annee (ex. 2026).');
  }
  return Number(annee);
}

function lundiIso(annee, semaine, fuseau) {
  const jour = DateTime.fromObject({ weekYear: annee, weekNumber: semaine, weekday: 1 }, { zone: fuseau });
  if (!jour.isValid) throw new Error('La semaine ISO ' + semaine + ' n’existe pas en ' + annee + '.');
  return jour;
}

function lireJour(texte, fuseau) {
  const date = DateTime.fromISO(texte, { zone: fuseau });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texte) || !date.isValid) {
    throw new Error('Date invalide : ' + texte + '. Format attendu : AAAA-MM-JJ.');
  }
  return date;
}

module.exports = { FUSEAU_PAR_DEFAUT, verifierFuseau, validerAnnee, lundiIso, lireJour };
