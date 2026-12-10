# Ajouter un thème de grand jeu

Un thème est une fiche. Les thèmes d'origine sont dans `js/themes.js` (généré) ; un thème supplémentaire se déclare sans toucher au reste :

```js
SM_registerTheme({
  id: 'fantasy', name: 'Fantasy', cat: 'Aventure', emoji: '🐉',
  desc: 'Dragons, donjons et forêts enchantées.',
  icon: 'lorc/dragon-head',           // icône de la carte (jeu game-icons.net, voir SM_ICONS)
  base: 'cassini', parch: true,       // fond de carte et effet parchemin
  font: 'palatino', color: '#3a2a5a', fill: '#6b4fa0',
  el: [{ i: 'lorc/dragon-head', l: 'Antre du dragon', c: 'Lieux' }],   // éléments posables
  cats: ['Lieux'], z: [], ln: []      // catégories, zones, lignes
});
```

`cat` classe le thème dans la galerie (catégories connues : Moyen Âge et Antiquité, Histoire de France, Guerres du XXe siècle, Aventure, Libre ; une nouvelle catégorie apparaît toute seule). La galerie est cherchable par nom, description et catégorie.
