'use strict';

const { lireICalendar, creerICalendar } = require('../src/icalendar');

function fichier(...proprietes) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//FR', 'BEGIN:VEVENT',
    'UID:test@adom.local', 'DTSTAMP:20260101T000000Z', ...proprietes, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

describe('iCalendar : import et export', () => {
  it('lit une date UTC, une durée et les textes échappés', () => {
    const texte = fichier('DTSTART:20260504T060000Z', 'DURATION:PT45M', 'SUMMARY:Soins\\, visite',
      'LOCATION:12\\, rue des Lilas');
    const [creneau] = lireICalendar(texte).creneaux;
    expect(creneau).toEqual(jasmine.objectContaining({
      debut: Date.UTC(2026, 4, 4, 6), fin: Date.UTC(2026, 4, 4, 6, 45),
      libelle: 'Soins, visite', domicile: '12, rue des Lilas'
    }));
  });

  it('convertit un TZID IANA et traite une journée entière à travers le passage à l’heure d’été', () => {
    const [creneau] = lireICalendar(fichier('DTSTART;TZID=Europe/Paris:20260504T080000', 'DURATION:PT30M')).creneaux;
    expect(creneau.debut).toBe(Date.UTC(2026, 4, 4, 6));
    const [journee] = lireICalendar(fichier('DTSTART;VALUE=DATE:20260329')).creneaux;
    expect(journee.fin - journee.debut).toBe(23 * 60 * 60 * 1000);
    expect(journee.journee).toEqual({ debut: '2026-03-29', fin: '2026-03-30' });
  });

  it('convertit un fuseau personnalisé défini par VTIMEZONE', () => {
    const zone = ['BEGIN:VTIMEZONE', 'TZID:Mon-Fuseau', 'BEGIN:STANDARD', 'DTSTART:20200101T000000',
      'TZOFFSETFROM:+0330', 'TZOFFSETTO:+0330', 'END:STANDARD', 'END:VTIMEZONE'].join('\r\n');
    const texte = fichier('DTSTART;TZID=Mon-Fuseau:20260504T080000', 'DURATION:PT30M')
      .replace('BEGIN:VEVENT', zone + '\r\nBEGIN:VEVENT');
    expect(lireICalendar(texte).creneaux[0].debut).toBe(Date.UTC(2026, 4, 4, 4, 30));
  });

  it('rejette RRULE, les dates invalides et DTEND simultané à DURATION', () => {
    const debut = 'DTSTART:20260504T060000Z';
    expect(() => lireICalendar(fichier(debut, 'RRULE:FREQ=DAILY'))).toThrowError(/Récurrence/);
    expect(() => lireICalendar(fichier('DTSTART:20260231T080000Z'))).toThrowError(/Date iCalendar invalide/);
    expect(() => lireICalendar(fichier(debut, 'DURATION:PT1H', 'DTEND:20260504T070000Z'))).toThrowError(/mutuellement exclusifs/);
  });

  it('sérialise des UID et dates UTC, puis relit fidèlement les textes longs et les dates entières', () => {
    const nom = 'Un été à Tiloint, à domicile'.repeat(7);
    const premier = lireICalendar(fichier('DTSTART:20260504T060000Z', 'DTEND:20260504T063000Z')).creneaux[0];
    const deuxieme = lireICalendar(fichier('DTSTART;VALUE=DATE:20260506')).creneaux[0];
    premier.libelle = nom;
    const sortie = creerICalendar({ nom: 'Planning', creneaux: [premier, deuxieme] }, new Date('2026-01-01Z'));
    expect(sortie).toContain('DTSTART:20260504T060000Z');
    expect(sortie).toContain('DTSTART;VALUE=DATE:20260506');
    expect(sortie).toMatch(/UID:[a-f0-9-]+@adom\.local\r\n/);
    expect(sortie).toContain('DTSTAMP:20260101T000000Z');
    expect(sortie.split('\r\n').every(ligne => Buffer.byteLength(ligne, 'utf8') <= 75)).toBeTrue();
    expect(lireICalendar(sortie).creneaux).toEqual([premier, deuxieme]);
  });
});
