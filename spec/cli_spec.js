'use strict';

const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { spawnSync } = require('node:child_process');

const RACINE = join(__dirname, '..');
const DOMICILE = 'exemples/S20_Dom_Martin.pla';
const EXTERNE = 'exemples/externe.ics';

function lancer(...args) {
  const resultat = spawnSync(process.execPath, ['bin/adom.js', ...args], { cwd: RACINE, encoding: 'utf8' });
  if (resultat.error) throw resultat.error;
  return { code: resultat.status, texte: resultat.stdout + resultat.stderr };
}

describe('CLI Caporal', () => {
  it('montre l’aide et vérifie un .pla sans année', () => {
    const aide = lancer('--help');
    expect(aide.code).toBe(0);
    expect(aide.texte).toContain('exporter');
    const verification = lancer('verifier', DOMICILE);
    expect(verification.code).toBe(0);
    expect(verification.texte).toContain('1 intervention(s) par semaine type');
  });

  it('affiche deux calendriers sur le même intervalle et filtre par domicile', () => {
    const resultat = lancer('afficher', DOMICILE, EXTERNE,
      '--annee', '2026', '--jour', '2026-05-11', '--par-domicile', '--domicile', 'lilas');
    expect(resultat.code).toBe(0);
    expect(resultat.texte).toContain('Domicile · 12, rue des Lilas');
    expect(resultat.texte).toMatch(/08:20 – 08:50\s*\|.*Aide à domicile.*\|.*Visite de suivi/);
  });

  it('détecte un conflit entre .pla et .ics et exige deux fichiers distincts', () => {
    const resultat = lancer('conflits', DOMICILE, EXTERNE, '--annee', '2026');
    expect(resultat.code).toBe(0);
    expect(resultat.texte).toContain('08:20 – 08:50');
    expect(lancer('conflits', DOMICILE, DOMICILE, '--annee', '2026').code).toBe(1);
  });

  it('exporte un fichier réimportable et empêche son écrasement', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'adom-test-'));
    const chemin = join(dossier, 'planning.ics');
    try {
      expect(lancer('exporter', DOMICILE, '--annee', '2026', '-o', chemin).code).toBe(0);
      expect(readFileSync(chemin, 'utf8')).toContain('DTSTART:20260511T060000Z');
      expect(lancer('verifier', chemin).code).toBe(0);
      expect(lancer('exporter', DOMICILE, '--annee', '2026', '-o', chemin).code).toBe(1);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('renvoie une erreur exploitable si une date est invalide ou un fichier manque', () => {
    expect(lancer('afficher', EXTERNE, '--jour', '2026-05-40').code).toBe(1);
    expect(lancer('verifier', 'absent.pla').code).toBe(1);
    expect(lancer('afficher', DOMICILE).texte).toContain('--annee');
  });
});
