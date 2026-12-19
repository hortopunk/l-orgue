#!/usr/bin/env node
// tri par champ : les valeurs vides (null, absentes, '')
// vont toujours en fin de liste, quel que soit le sens (audit du, constat A4 de
//. Avant : le comparateur rendait 0 entre une chaîne et null,
// et la liste restait dans le désordre.
// Usage : node tests/test_audit_a4_tri_vides.js   (code de sortie 1 si un cas échoue)
'use strict';

const { chargerApplication, cas, verifier, bilan } = require('./_outillage_audit.js');

const { app } = chargerApplication();
const trier = (valeurs, desc) => app._trierParChamp(valeurs.map((v, i) => (v === undefined ? { i } : { v, i })), 'v', desc).map((x) => x.v);
const dit = (l) => JSON.stringify(l.map((v) => (v === undefined ? '(absent)' : v)));
function attendre(obtenu, attendu) { verifier(dit(obtenu) === dit(attendu), `attendu ${dit(attendu)}, obtenu ${dit(obtenu)}`); }

(async () => {
  await cas('A4 · [Boisé, null, Animal] croissant → Animal, Boisé, null', () => attendre(trier(['Boisé', null, 'Animal'], false), ['Animal', 'Boisé', null]));
  await cas('A4 · [Boisé, null, Animal] décroissant → Boisé, Animal, null', () => attendre(trier(['Boisé', null, 'Animal'], true), ['Boisé', 'Animal', null]));
  await cas('A4 · null, champ absent, chaîne vide et espaces : tous à la fin, dans les deux sens', () => {
    const liste = [null, 'Épicé', '', 'Boisé', undefined, '  ', 'Animal'];
    attendre(trier(liste, false).slice(0, 3), ['Animal', 'Boisé', 'Épicé']);
    attendre(trier(liste, true).slice(0, 3), ['Épicé', 'Boisé', 'Animal']);
  });
  await cas('A4 · nombres avec des vides : 0 n\'est pas vide', () => {
    attendre(trier([3, null, 0, 12, undefined], false), [0, 3, 12, null, undefined]);
    attendre(trier([3, null, 0, 12, undefined], true), [12, 3, 0, null, undefined]);
  });
  await cas('A4 · dates ISO avec des vides', () => {
    attendre(trier(['2026-03-01', null, '2025-12-31'], true), ['2026-03-01', '2025-12-31', null]);
  });
  await cas('A4 · comparateur cohérent quel que soit l\'ordre de départ (50 mélanges)', () => {
    const base = ['Animal', 'Boisé', 'Épicé', 'Floral', null, null, '', undefined];
    for (let n = 0; n < 50; n++) {
      const melange = base.map((v, i) => ({ v, k: Math.sin(n * 31 + i * 7) })).sort((a, b) => a.k - b.k).map((x) => x.v);
      attendre(trier(melange, false).slice(0, 4), ['Animal', 'Boisé', 'Épicé', 'Floral']);
      attendre(trier(melange, true).slice(0, 4), ['Floral', 'Épicé', 'Boisé', 'Animal']);
    }
  });
  await cas('Sans valeur vide : inchangé (accents rangés à leur place, nombres)', () => {
    attendre(trier(['Zeste', 'Épicé', 'boisé', 'Ambré'], false), ['Ambré', 'boisé', 'Épicé', 'Zeste']);
    attendre(trier([2, 10, 1], false), [1, 2, 10]);
  });
  bilan();
})();
