'use strict';
/* Vidéo 1 : tracer un itinéraire et des azimuts, puis imprimer. La plus simple, pour débuter. Une étape = une phrase dite (dire), et ce qu'on fait pendant (faire). Voir film.js.
   avant : part de la phrase écoulée avant que l'action commence (0 à 1). */
const A = [45.34024, 5.8155], B = [45.35194, 5.83432], C = [45.33928, 5.84644];
module.exports = {
  cle: 'route', titre: 'Tracer un itinéraire et des azimuts', fichier: 'tuto-route',
  etapes: [
    { cle: 'titre', carton: ['Itinéraires et azimuts', 'IGR ScoutMap, les bases'], dire: 'Bienvenue dans IGR ScoutMap. L’application sert à préparer vos marches, sur les sentiers ou à la boussole. Voici l’essentiel, en deux minutes.' },
    { cle: 'accueil', dire: 'Sur la page d’accueil, commencez par cliquer sur le bouton Créer un itinéraire.', avant: 0.5, faire: (f) => f.clic('#home button:has-text("Créer un itinéraire")') },
    { cle: 'lieu', dire: 'En haut de la carte, tapez le nom du lieu de départ. Ici, Saint-Pierre-de-Chartreuse.', avant: 0.25, faire: async (f) => { await f.clic('#q'); await f.taper('Saint-Pierre-de-Chartreuse'); } },
    { cle: 'choix', dire: 'Choisissez-le dans la liste. La carte s’y place toute seule.', avant: 0.2, faire: (f) => f.clic('#suggest li', { apres: async () => { await f.page.evaluate(() => { SM.map.closePopup(); document.querySelector('#q-clear').click(); document.activeElement.blur(); }); await f.vue([45.3445, 5.831], 14); } }) },
    { cle: 'depart', dire: 'Cliquez sur la carte pour poser le départ.', avant: 0.35, faire: (f) => f.carte(A) },
    { cle: 'etape1', dire: 'Cliquez plus loin pour poser une étape. Le tracé suit les chemins tout seul.', avant: 0.2, faire: (f) => f.carte(B) },
    { cle: 'etape2', dire: 'Ajoutez-en une deuxième. En mode Boucle, le chemin revient au départ.', avant: 0.15, faire: (f) => f.carte(C) },
    { cle: 'profil', dire: 'En bas, vous voyez la distance, le dénivelé et le profil d’altitude. Passez la souris dessus : un repère avance sur la carte.', avant: 0.45, faire: async (f) => { const r = await f.boite('#profile'); await f.va(r.x + r.width * 0.12, r.y + r.height * 0.5); await f.va(r.x + r.width * 0.92, r.y + r.height * 0.5, 3200); } },
    { cle: 'deplacer', dire: 'Un point est mal placé ? Faites-le glisser. Le chemin se recalcule.', avant: 0.2, faire: (f) => f.glisse(B, [45.3489, 5.8268]) },
    { cle: 'annuler', dire: 'Et si vous vous trompez, la flèche Annuler revient en arrière.', avant: 0.35, faire: (f) => f.clic('#btn-undo') },
    { cle: 'nouveau', dire: 'Passons maintenant aux azimuts, pour marcher à la boussole. Commencez un nouveau tracé, et cliquez sur le bouton Aller simple.', avant: 0.35, faire: async (f) => { await f.clic('#route-new'); await f.vue([45.3445, 5.831], 14); await f.pause(500); await f.clic('#route-mode button:has-text("Aller simple")'); } },
    { cle: 'azimut', dire: 'Cliquez sur Azimut : les points seront reliés en ligne droite.', avant: 0.1, faire: (f) => f.clic('#rbar [data-rt=az]') },
    { cle: 'azpoints', dire: 'Posez le départ, puis les étapes. Sur chaque ligne, vous lisez la direction et la distance.', avant: 0.05, faire: async (f) => { await f.carte([45.3432, 5.8245]); await f.carte([45.3498, 5.8318]); await f.carte([45.3425, 5.8405]); } },
    { cle: 'azsaisie', haut: true, dire: 'Vous pouvez aussi écrire l’azimut et la distance vous-même. L’étape suivante se place toute seule.', avant: 0, faire: async (f) => { await f.clic('#raim-az'); await f.taper('240'); await f.clic('#raim-d'); await f.taper('700'); await f.clic('#raim-add'); } },
    { cle: 'imprimer', dire: 'Tout est prêt ? Cliquez sur Imprimer, en haut à droite.', avant: 0.35, faire: (f) => f.clic('#btn-pdf') },
    { cle: 'choisir', dire: 'La feuille de route et les cartes sont déjà cochées. Cliquez sur Voir l’aperçu.', avant: 0.6, faire: (f) => f.clic('#pdf-ok') },
    { cle: 'apercu', dire: 'Vérifiez les pages. Ensuite, imprimez-les, ou gardez le fichier sur votre ordinateur.', avant: 0.35, faire: async (f) => { await f.survole('button:has-text("Enregistrer en PDF")'); } },
    { cle: 'fin', carton: ['Bonne marche !', 'Votre travail est gardé dans Tracés.'], dire: 'Votre travail est enregistré tout seul, et vous le retrouvez dans Tracés. Sur téléphone, les étapes sont les mêmes. Bonne marche !' }
  ]
};
