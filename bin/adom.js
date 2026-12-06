#!/usr/bin/env node
'use strict';

const { writeFile } = require('node:fs/promises');
const { extname } = require('node:path');
const programme = require('@caporal/core').default;
const { version } = require('../package.json');
const { FUSEAU_PAR_DEFAUT, verifierFuseau, validerAnnee } = require('../src/dates');
const { lireCalendriers } = require('../src/calendriers');
const { creerICalendar } = require('../src/icalendar');
const { trouverChevauchements } = require('../src/conflits');
const { formaterAgenda, formaterConflits, texteTerminal } = require('../src/affichage');

function optionsDates(commande) {
  return commande
    .option('-a, --annee <annee>', 'Année ISO des fichiers .pla, ou du filtre --semaine.')
    .option('-z, --fuseau <fuseau>', 'Fuseau IANA des plannings et de l’affichage.', { default: FUSEAU_PAR_DEFAUT });
}

async function charger(fichiers, options, validation = false) {
  const fuseau = verifierFuseau(options.fuseau);
  const annee = options.annee === undefined ? undefined : validerAnnee(options.annee);
  const calendriers = await lireCalendriers(fichiers, { annee, fuseau, validation });
  for (const { nomFichier, avertissements } of calendriers) {
    for (const message of avertissements) console.error(texteTerminal(nomFichier) + ' · ' + message);
  }
  return { calendriers, annee, fuseau };
}

programme.name('adom').version(version).description('Consulter et comparer des plannings PlanInfo et iCalendar.');

optionsDates(programme.command('verifier', 'Vérifier la structure de fichiers .pla ou .ics.'))
  .argument('<fichiers...>', 'Chemins des fichiers à vérifier.')
  .action(async ({ args, options }) => {
    const { calendriers } = await charger(args.fichiers, options, true);
    for (const calendrier of calendriers) {
      const nombre = calendrier.nombre ?? calendrier.creneaux.length;
      const unite = calendrier.nombre === undefined ? 'événement(s)' : 'intervention(s) par semaine type';
      console.log(texteTerminal(calendrier.nomFichier) + ' · valide · ' + nombre + ' ' + unite);
    }
  });

optionsDates(programme.command('afficher', 'Afficher ou superposer des plannings dans le terminal.'))
  .argument('<fichiers...>', 'Chemins des fichiers .pla ou .ics.')
  .option('--jour <date>', 'Limiter à une date AAAA-MM-JJ.')
  .option('--semaine <numero>', 'Limiter à une semaine ISO et sélectionner son année avec --annee.')
  .option('--domicile <recherche>', 'Filtrer par nom du bénéficiaire ou par adresse.')
  .option('--par-domicile', 'Regrouper les créneaux par domicile.')
  .option('--format <format>', 'Choisir grille ou liste.', { default: 'grille' })
  .option('--couleurs', 'Colorer les colonnes sur un terminal compatible.')
  .action(async ({ args, options }) => {
    if (options.semaine !== undefined && options.annee === undefined) {
      throw new Error('Indiquez --annee avec --semaine.');
    }
    const { calendriers, annee, fuseau } = await charger(args.fichiers, options);
    console.log(formaterAgenda(calendriers, {
      ...options, annee, fuseau, largeur: process.stdout.columns ?? 120
    }));
  });

optionsDates(programme.command('conflits', 'Lister les chevauchements entre fichiers distincts.'))
  .argument('<fichiers...>', 'Au moins deux fichiers .pla ou .ics.')
  .action(async ({ args, options }) => {
    const { calendriers, fuseau } = await charger(args.fichiers, options);
    if (calendriers.length < 2) throw new Error('Fournissez au moins deux fichiers distincts.');
    console.log(formaterConflits(trouverChevauchements(calendriers), fuseau));
  });

optionsDates(programme.command('exporter', 'Exporter un planning vers un nouveau fichier iCalendar.'))
  .argument('<fichier>', 'Fichier .pla ou .ics à lire.')
  .option('-o, --sortie <fichier>', 'Chemin du nouveau fichier .ics.', { required: true })
  .action(async ({ args, options }) => {
    if (!options.sortie || extname(options.sortie).toLowerCase() !== '.ics') {
      throw new Error('Indiquez un fichier .ics avec --sortie.');
    }
    const { calendriers } = await charger([args.fichier], options);
    try {
      await writeFile(options.sortie, creerICalendar(calendriers[0]), { flag: 'wx' });
    } catch (erreur) {
      if (erreur.code === 'EEXIST') throw new Error('Le fichier de sortie existe déjà : ' + options.sortie);
      throw erreur;
    }
    console.log('Calendrier exporté · ' + texteTerminal(options.sortie));
  });

programme.run();
