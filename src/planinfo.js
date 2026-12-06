'use strict';

const { basename } = require('node:path');
const { DateTime } = require('luxon');
const { FUSEAU_PAR_DEFAUT, lundiIso, validerAnnee } = require('./dates');

const JOURS = 'lundi;mardi;mercredi;jeudi;vendredi;samedi;dimanche';
const DEMI_HEURES = 48;

function lireNom(fichier) {
  const morceaux = /^S(\d{1,2})(?:_(\d{1,2}))?_(Dom|Int)_(.+)\.pla$/i.exec(basename(fichier));
  if (!morceaux) throw new Error('Nom .pla invalide. Exemple : S20_Dom_Dupont.pla.');
  const [, premiere, derniere = premiere, type] = morceaux;
  const debut = Number(premiere);
  const fin = Number(derniere);
  if (debut < 1 || fin > 53 || debut > fin) {
    throw new Error('La plage de semaines doit être croissante et comprise entre 1 et 53.');
  }
  return { debut, fin, type: type.toLowerCase() === 'dom' ? 'Dom' : 'Int' };
}

function lireCellule(cellule, ligne, jour) {
  const valeur = cellule.trim();
  if (valeur === 'vide') return null;
  const match = /^([^();]+?)\s*\(([^();]+)\)$/u.exec(valeur);
  if (!match || !match[1].trim() || !match[2].trim()) {
    throw new Error('Ligne ' + ligne + ', colonne ' + jour + ' : « vide » ou « Nom (détail) » attendu.');
  }
  return { nom: match[1].trim(), detail: match[2].trim() };
}

function lirePlanInfo(texte, fichier) {
  const periode = lireNom(fichier);
  const lignes = texte.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/);
  if (lignes.at(-1) === '') lignes.pop();

  const titre = /^###\s+(.+?)\s*--\s*(.+)$/u.exec(lignes[0] ?? '');
  if (!titre || !titre[1].trim() || !titre[2].trim()) {
    throw new Error('Ligne 1 : en-tête « ### Nom -- Adresse ou métier » attendu.');
  }
  if (lignes[1]?.trim() !== JOURS) {
    throw new Error('Ligne 2 : les sept jours de lundi à dimanche sont attendus.');
  }
  if (lignes.length !== DEMI_HEURES + 2) {
    throw new Error('La grille doit contenir 48 lignes de demi-heures après les deux en-têtes.');
  }

  const avertissements = [];
  const grille = lignes.slice(2).map((ligne, rang) => {
    const cellules = ligne.split(';');
    const numero = rang + 3;
    const repere = cellules[7]?.trim();
    // Certains exports ajoutent un repère d’heure à droite de la grille.
    if (cellules.length === 8 && (rang + 1) % 2 === 0 && repere === (rang + 1) / 2 + 'h') {
      avertissements.push('Ligne ' + numero + ' : repère horaire « ' + repere + ' » ignoré.');
    } else if (cellules.length !== 7 && !(cellules.length === 8 && repere === '')) {
      throw new Error('Ligne ' + numero + ' : sept cellules séparées par « ; » sont attendues.');
    }
    return cellules.slice(0, 7).map((cellule, jour) => lireCellule(cellule, numero, jour + 1));
  });

  // Parcourir chaque jour avant de fusionner ses demi-heures consécutives.
  const blocs = [];
  for (let jour = 0; jour < 7; jour++) {
    let bloc = null;
    grille.forEach((ligne, rang) => {
      const cellule = ligne[jour];
      if (!cellule) {
        bloc = null;
      } else if (bloc?.nom === cellule.nom && bloc.detail === cellule.detail) {
        bloc.fin = rang + 1;
      } else {
        bloc = { ...cellule, jour, debut: rang, fin: rang + 1 };
        blocs.push(bloc);
      }
    });
  }

  return { ...periode, nom: titre[1].trim(), detail: titre[2].trim(), blocs, avertissements };
}

function heureLocale(jour, rang) {
  if (rang === DEMI_HEURES) return jour.plus({ days: 1 }).startOf('day').toMillis();
  const heure = Math.floor(rang / 2);
  const minute = (rang % 2) * 30;
  const date = DateTime.fromObject(
    { year: jour.year, month: jour.month, day: jour.day, hour: heure, minute },
    { zone: jour.zone }
  );
  if (date.hour !== heure || date.minute !== minute) {
    throw new Error('Heure locale inexistante le ' + jour.toISODate() + ' à ' + heure + 'h' + String(minute).padStart(2, '0') + '.');
  }
  return Math.min(...date.getPossibleOffsets().map(instant => instant.toMillis()));
}

function daterPlanInfo(planning, annee, fuseau = FUSEAU_PAR_DEFAUT) {
  const anneeIso = validerAnnee(annee);
  const creneaux = [];
  for (let semaine = planning.debut; semaine <= planning.fin; semaine++) {
    const lundi = lundiIso(anneeIso, semaine, fuseau);
    for (const bloc of planning.blocs) {
      const jour = lundi.plus({ days: bloc.jour });
      const domicile = planning.type === 'Dom';
      creneaux.push({
        debut: heureLocale(jour, bloc.debut),
        fin: heureLocale(jour, bloc.fin),
        libelle: bloc.nom + ' (' + bloc.detail + ')',
        beneficiaire: domicile ? planning.nom : bloc.nom,
        domicile: domicile ? planning.detail : bloc.detail,
        intervenant: domicile ? bloc.detail : planning.nom
      });
    }
  }
  return creneaux;
}

module.exports = { lirePlanInfo, daterPlanInfo };
