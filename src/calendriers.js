'use strict';

const { readFile, realpath } = require('node:fs/promises');
const { basename, extname } = require('node:path');
const { lirePlanInfo, daterPlanInfo } = require('./planinfo');
const { lireICalendar } = require('./icalendar');

async function lireCalendriers(fichiers, { annee, fuseau, validation = false }) {
  const calendriers = [];
  const chemins = new Set();

  for (const fichier of fichiers) {
    try {
      const origine = await realpath(fichier);
      if (chemins.has(origine)) continue;
      chemins.add(origine);
      const texte = new TextDecoder('utf-8', { fatal: true }).decode(await readFile(origine));
      const nomFichier = basename(fichier);
      switch (extname(fichier).toLowerCase()) {
        case '.pla': {
          const planning = lirePlanInfo(texte, fichier);
          const sansAnnee = validation && annee === undefined;
          calendriers.push({
            origine, nomFichier, nom: planning.nom, type: planning.type,
            creneaux: sansAnnee ? [] : daterPlanInfo(planning, annee, fuseau),
            nombre: sansAnnee ? planning.blocs.length : undefined,
            avertissements: planning.avertissements
          });
          break;
        }
        case '.ics': {
          const calendrier = lireICalendar(texte, fuseau);
          calendriers.push({
            origine, nomFichier, nom: calendrier.nom || nomFichier, type: 'ICS',
            creneaux: calendrier.creneaux, avertissements: []
          });
          break;
        }
        default:
          throw new Error('Extension attendue : .pla ou .ics.');
      }
    } catch (erreur) {
      throw new Error(fichier + ' : ' + erreur.message, { cause: erreur });
    }
  }
  return calendriers;
}

module.exports = { lireCalendriers };
