'use strict';

const { DateTime } = require('luxon');
const { styleText } = require('node:util');
const { lireJour, lundiIso } = require('./dates');
const { normaliser, reunifier } = require('./conflits');

const COULEURS = ['cyan', 'green', 'magenta', 'yellow', 'blue', 'red'];

function texteTerminal(texte) {
  return texte.replace(/[\p{C}\s]+/gu, ' ').trim();
}

function dateLocale(instant, fuseau) {
  return DateTime.fromMillis(instant, { zone: fuseau, locale: 'fr' });
}

function plage(debut, fin, fuseau) {
  const depart = dateLocale(debut, fuseau).toFormat('dd/LL/yyyy HH:mm');
  const arrivee = dateLocale(fin, fuseau).toFormat('dd/LL/yyyy HH:mm');
  if (debut === fin) return depart;
  return depart + ' – ' + (depart.slice(0, 10) === arrivee.slice(0, 10) ? arrivee.slice(11) : arrivee);
}

function decrire({ calendrier, creneau }) {
  return texteTerminal(calendrier.nomFichier) + ' · ' + texteTerminal(creneau.libelle);
}

function formaterConflits(chevauchements, fuseau) {
  if (!chevauchements.length) return 'Aucun chevauchement entre les plannings.';
  return chevauchements.map(({ debut, fin, a, b, memeIntervention }) => {
    const nature = memeIntervention ? 'Même intervention dans deux plannings' : 'Chevauchement à examiner';
    return plage(debut, fin, fuseau) + ' · ' + nature + '\n  ' + decrire(a) + '\n  ' + decrire(b);
  }).join('\n\n');
}

function horaireJour(instant, jour, fuseau) {
  if (instant === jour.plus({ days: 1 }).toMillis()) return '24:00';
  return dateLocale(instant, fuseau).toFormat('HH:mm');
}

function couper(texte, largeur) {
  const lignes = [];
  let reste = texte;
  while (reste.length > largeur) {
    const espace = reste.lastIndexOf(' ', largeur);
    const fin = espace > 0 ? espace : largeur;
    lignes.push(reste.slice(0, fin));
    reste = reste.slice(fin).trimStart();
  }
  lignes.push(reste);
  return lignes;
}

function afficherGrille(entrees, jour, etiquettes, { largeur, fuseau, couleurs }) {
  const delimiteur = ' | ';
  const largeurHeures = 15;
  const colonnes = [...new Set(entrees.map(entree => entree.calendrier))];
  const largeurUtilisee = Math.floor((largeur - largeurHeures - colonnes.length * delimiteur.length) / colonnes.length);
  if (largeurUtilisee < 12) return null;
  const largeurColonne = Math.min(42, largeurUtilisee);
  const lignes = [];

  function ajouterLigne(horaire, cellules) {
    const contenus = cellules.map(contenu => couper(contenu, largeurColonne));
    const hauteur = Math.max(...contenus.map(colonne => colonne.length));
    for (let ligne = 0; ligne < hauteur; ligne++) {
      const valeurs = contenus.map((colonne, i) => {
        const valeur = (colonne[ligne] || '').padEnd(largeurColonne);
        const etiquette = etiquettes.get(colonnes[i]);
        return couleurs && colonne[ligne] ? styleText(etiquette.couleur, valeur) : valeur;
      });
      lignes.push([(ligne === 0 ? horaire : '').padEnd(largeurHeures), ...valeurs].join(delimiteur).trimEnd());
    }
  }

  ajouterLigne('Horaire', colonnes.map(calendrier => etiquettes.get(calendrier).nom));
  const bornes = [...new Set(entrees.flatMap(({ debut, fin }) => [debut, fin]))].sort((a, b) => a - b);
  for (const [index, debut] of bornes.entries()) {
    const instantanes = entrees.filter(entree => entree.debut === debut && entree.fin === debut);
    if (instantanes.length) {
      ajouterLigne(horaireJour(debut, jour, fuseau), colonnes.map(calendrier =>
        instantanes.filter(e => e.calendrier === calendrier).map(e => texteTerminal(e.creneau.libelle)).join(' / ')
      ));
    }
    const fin = bornes[index + 1];
    if (fin === undefined) break;
    const actifs = entrees.filter(entree => entree.debut < fin && entree.fin > debut && entree.fin > entree.debut);
    if (actifs.length) {
      ajouterLigne(horaireJour(debut, jour, fuseau) + ' – ' + horaireJour(fin, jour, fuseau), colonnes.map(calendrier =>
        actifs.filter(e => e.calendrier === calendrier).map(e => texteTerminal(e.creneau.libelle)).join(' / ')
      ));
    }
  }
  return lignes.join('\n');
}

function afficherListe(entrees, jour, etiquettes, fuseau) {
  return entrees.map(({ calendrier, creneau, debut, fin }) => {
    const depart = horaireJour(debut, jour, fuseau);
    const horaire = debut === fin ? depart : depart + ' – ' + horaireJour(fin, jour, fuseau);
    return horaire + '  ' + etiquettes.get(calendrier).nom + '\n    ' + texteTerminal(creneau.libelle);
  }).join('\n');
}

function cleDomicile({ creneau }) {
  return normaliser(creneau.domicile || creneau.beneficiaire || '');
}

function formaterAgenda(calendriers, options) {
  const { annee, fuseau, jour, semaine, domicile, parDomicile, format } = options;
  if (jour && semaine !== undefined) throw new Error('Choisissez --jour ou --semaine.');
  if (format && !['grille', 'liste'].includes(format)) throw new Error('Formats disponibles : grille, liste.');
  const selection = jour ? lireJour(jour, fuseau) :
    semaine !== undefined ? lundiIso(Number(annee), Number(semaine), fuseau) : null;
  const limite = selection?.plus({ days: jour ? 1 : 7 }).toMillis() ?? Infinity;
  const plancher = selection?.toMillis() ?? -Infinity;
  const groupes = new Map();
  const etiquettes = new Map(calendriers.map((calendrier, index) => [calendrier, {
    nom: '[' + (index + 1) + '] ' + texteTerminal(calendrier.nomFichier),
    couleur: COULEURS[index % COULEURS.length]
  }]));

  for (const entree of reunifier(calendriers)) {
    const { creneau } = entree;
    const cible = [creneau.beneficiaire, creneau.domicile].filter(Boolean).join(' ');
    if (domicile && !normaliser(cible).includes(normaliser(domicile))) continue;
    const debut = Math.max(creneau.debut, plancher);
    const fin = Math.min(creneau.fin, limite);
    if (fin < debut || (fin === debut && (creneau.fin > creneau.debut || debut >= limite))) continue;
    const cle = parDomicile ? cleDomicile(entree) : '';
    if (!groupes.has(cle)) {
      groupes.set(cle, { titre: creneau.domicile || creneau.beneficiaire || 'Domicile non renseigné', jours: new Map() });
    }

    const { jours } = groupes.get(cle);
    let date = dateLocale(debut, fuseau).startOf('day');
    do {
      const lendemain = date.plus({ days: 1 });
      const cleJour = date.toISODate();
      if (!jours.has(cleJour)) jours.set(cleJour, { date, entrees: [] });
      jours.get(cleJour).entrees.push({
        ...entree, debut: Math.max(debut, date.toMillis()), fin: Math.min(fin, lendemain.toMillis())
      });
      date = lendemain;
    } while (date.toMillis() < fin);
  }

  if (!groupes.size) return 'Aucun créneau pour cette sélection.';
  const sections = [];
  for (const groupe of groupes.values()) {
    if (parDomicile) sections.push('Domicile · ' + texteTerminal(groupe.titre));
    for (const { date, entrees } of [...groupe.jours.values()].sort((a, b) => a.date.toMillis() - b.date.toMillis())) {
      const grille = format !== 'liste' && afficherGrille(entrees, date, etiquettes, options);
      sections.push(date.toFormat('cccc dd/LL/yyyy') + '\n' + (grille || afficherListe(entrees, date, etiquettes, fuseau)));
    }
  }
  return sections.join('\n\n');
}

module.exports = { formaterAgenda, formaterConflits, texteTerminal };
