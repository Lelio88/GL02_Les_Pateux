'use strict';

const { randomUUID } = require('node:crypto');
const ICAL = require('ical.js');
const { DateTime, IANAZone } = require('luxon');
const { FUSEAU_PAR_DEFAUT } = require('./dates');

const REPETITION = ['rrule', 'rdate', 'exdate', 'exrule', 'recurrence-id'];

function lireDate(propriete, calendrier, fuseau) {
  const [, , type, texte] = propriete.toJSON();
  if (type !== 'date' && type !== 'date-time') throw new Error('Date iCalendar invalide.');
  const journee = type === 'date';
  const date = DateTime.fromISO(texte, { zone: 'UTC' });
  if (!date.isValid) throw new Error('Date iCalendar invalide : ' + texte + '.');
  const tzid = propriete.getParameter('tzid');
  const definition = tzid && calendrier.getTimeZoneByID(tzid);
  if (tzid && !definition && tzid !== 'UTC' && !IANAZone.isValidZone(tzid)) {
    throw new Error('Fuseau iCalendar inconnu : ' + tzid + '.');
  }

  function versInstant(dateLocale) {
    if (definition) {
      const temps = ICAL.Time.fromJSDate(dateLocale.toJSDate(), true);
      return dateLocale.toMillis() - definition.utcOffset(temps) * 1000;
    }
    const zone = texte.endsWith('Z') ? 'UTC' : tzid || fuseau;
    const instant = dateLocale.setZone(zone, { keepLocalTime: true });
    return Math.min(...instant.getPossibleOffsets().map(choix => choix.toMillis()));
  }

  return { date, journee, versInstant, instant: versInstant(date) };
}

function lireFin(element, debut, calendrier, fuseau) {
  const fin = element.getFirstProperty('dtend');
  const duree = element.getFirstPropertyValue('duration');
  if (fin && duree) throw new Error('DTEND et DURATION sont mutuellement exclusifs.');
  if (fin) {
    const dateFin = lireDate(fin, calendrier, fuseau);
    if (dateFin.journee !== debut.journee) throw new Error('DTSTART et DTEND doivent avoir le même type.');
    if (dateFin.instant <= debut.instant) throw new Error('DTEND doit être postérieur à DTSTART.');
    return dateFin;
  }
  if (duree) {
    if (duree.isNegative || duree.toSeconds() <= 0 ||
        (debut.journee && (duree.hours || duree.minutes || duree.seconds))) {
      throw new Error('DURATION doit être positive et exprimée en jours ou semaines pour une journée entière.');
    }
    const date = debut.date.plus({ days: duree.weeks * 7 + duree.days });
    const secondes = duree.hours * 3600 + duree.minutes * 60 + duree.seconds;
    return { date, instant: debut.versInstant(date) + secondes * 1000 };
  }
  const date = debut.journee ? debut.date.plus({ days: 1 }) : debut.date;
  return { date, instant: debut.versInstant(date) };
}

function lireICalendar(texte, fuseau = FUSEAU_PAR_DEFAUT) {
  const calendrier = new ICAL.Component(ICAL.parse(texte.replace(/^\uFEFF/, '')));
  if (calendrier.name !== 'vcalendar' || calendrier.getFirstPropertyValue('version') !== '2.0') {
    throw new Error('Un calendrier VCALENDAR de version 2.0 est attendu.');
  }

  const creneaux = [];
  for (const [index, element] of calendrier.getAllSubcomponents('vevent').entries()) {
    try {
      if (element.getFirstPropertyValue('status')?.toUpperCase() === 'CANCELLED') continue;
      if (REPETITION.some(nom => element.hasProperty(nom))) {
        throw new Error('Récurrence non prise en charge : fournissez les occurrences comme événements individuels.');
      }
      const proprieteDebut = element.getFirstProperty('dtstart');
      if (!proprieteDebut) throw new Error('DTSTART est obligatoire.');
      const debut = lireDate(proprieteDebut, calendrier, fuseau);
      const fin = lireFin(element, debut, calendrier, fuseau);

      creneaux.push({
        debut: debut.instant,
        fin: fin.instant,
        libelle: element.getFirstPropertyValue('summary') || '(Sans titre)',
        domicile: element.getFirstPropertyValue('location') || '',
        journee: debut.journee ? { debut: debut.date.toISODate(), fin: fin.date.toISODate() } : undefined
      });
    } catch (erreur) {
      throw new Error('VEVENT ' + (index + 1) + ' : ' + erreur.message, { cause: erreur });
    }
  }
  return { nom: calendrier.getFirstPropertyValue('x-wr-calname'), creneaux };
}

// Le blanc en tête d'une ligne de continuation compte dans les 75 octets.
function replierLigne(ligne) {
  if (Buffer.byteLength(ligne, 'utf8') <= 75) return ligne;
  const fragments = [];
  let fragment = '';
  let taille = 0;
  for (const caractere of ligne) {
    const octets = Buffer.byteLength(caractere, 'utf8');
    if (taille + octets > 75) {
      fragments.push(fragment);
      fragment = ' ';
      taille = 1;
    }
    fragment += caractere;
    taille += octets;
  }
  fragments.push(fragment);
  return fragments.join('\r\n');
}

function creerICalendar(calendrier, maintenant = new Date()) {
  if (calendrier.creneaux.length === 0) throw new Error('Aucun événement à exporter.');
  const sortie = new ICAL.Component('vcalendar');
  sortie.addPropertyWithValue('version', '2.0');
  sortie.addPropertyWithValue('prodid', '-//Adom//Planning CLI//FR');
  sortie.addPropertyWithValue('x-wr-calname', calendrier.nom);

  for (const creneau of calendrier.creneaux) {
    const element = new ICAL.Component('vevent');
    element.addPropertyWithValue('uid', randomUUID() + '@adom.local');
    element.addPropertyWithValue('dtstamp', ICAL.Time.fromJSDate(maintenant, true));
    if (creneau.journee) {
      element.addPropertyWithValue('dtstart', ICAL.Time.fromDateString(creneau.journee.debut));
      element.addPropertyWithValue('dtend', ICAL.Time.fromDateString(creneau.journee.fin));
    } else {
      element.addPropertyWithValue('dtstart', ICAL.Time.fromJSDate(new Date(creneau.debut), true));
      if (creneau.fin > creneau.debut) {
        element.addPropertyWithValue('dtend', ICAL.Time.fromJSDate(new Date(creneau.fin), true));
      }
    }
    element.addPropertyWithValue('summary', creneau.libelle);
    if (creneau.domicile) element.addPropertyWithValue('location', creneau.domicile);
    sortie.addSubcomponent(element);
  }

  const lignes = sortie.toString().replace(/\r\n[ \t]/g, '').split('\r\n');
  return lignes.map(replierLigne).join('\r\n') + '\r\n';
}

module.exports = { lireICalendar, creerICalendar };
